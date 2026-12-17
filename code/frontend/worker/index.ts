// Cloudflare serves the built files in dist/ itself. This Worker only runs for the paths
// that run_worker_first in wrangler.jsonc lists, and forwards the API and OAuth ones to the
// backend. The browser only ever sees this site, so there's no CORS to set up and the session
// cookie is sent on every API call (decision D4).
//
// A sleeping backend answers with a 429. The Worker returns a 503 and publishes a health
// check to QStash, whose call starts the backend.

// The backend's paths: the API, plus the MCP server's OAuth endpoints and discovery files,
// which the SDK serves at fixed root paths
const PROXIED = /^\/(api\/|(authorize|token|register|revoke)$|\.well-known\/oauth-[a-z-]+(\/.*)?$)/;

const QSTASH_URL = 'https://qstash-us-east-1.upstash.io'; // the region the token belongs to
const WAKE_COOLDOWN_MS = 2 * 60_000;

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  API_ORIGIN: string;
  QSTASH_TOKEN?: string;
}

export interface Context {
  waitUntil: (promise: Promise<unknown>) => void;
}

// Per isolate since the Cache API does nothing on workers.dev
let wakeStartedAt = 0;

async function startWake(env: Env) {
  let status: number | string;
  try {
    // QStash sends the GET and retries it if the backend doesn't answer
    const response = await fetch(`${QSTASH_URL}/v2/publish/${env.API_ORIGIN}/api/health`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.QSTASH_TOKEN}`, 'Upstash-Method': 'GET' },
    });
    if (response.ok) {
      return;
    }
    status = response.status;
  } catch (error) {
    status = error instanceof Error ? error.name : 'error';
  }
  wakeStartedAt = 0; // the next request tries again
  console.error(`wake publish failed with ${String(status)}`);
}

export default {
  async fetch(request: Request, env: Env, ctx: Context) {
    const url = new URL(request.url);

    // Step 1: send anything that isn't a proxied path back to the static files
    // the run_worker_first globs are looser than PROXIED, so /tokens still reaches the React app
    if (!PROXIED.test(url.pathname)) {
      return env.ASSETS.fetch(request);
    }

    // Step 2: copy the request onto the backend's address
    const target = new URL(url.pathname + url.search, env.API_ORIGIN);
    const forwarded = new Request(target, request); // same method, headers and streamed body
    forwarded.headers.delete('Host'); // the URL sets it, and Render picks the service by Host
    // Cloudflare's own header, replacing whatever the caller sent, since the backend's rate
    // limit trusts the first X-Forwarded-For entry
    const caller = request.headers.get('CF-Connecting-IP');
    if (caller) {
      forwarded.headers.set('X-Forwarded-For', caller);
    } else {
      forwarded.headers.delete('X-Forwarded-For');
    }
    forwarded.headers.set('X-Forwarded-Proto', url.protocol.slice(0, -1));

    // Step 3: send it and give redirects back to the browser rather than following them here
    // OAuth's authorize step has to send the browser itself on to the client's redirect URI
    const response = await fetch(forwarded, { redirect: 'manual' });

    // Step 4: publish a wake when Render says the backend is asleep
    // a plain text 503 is what the frontend retries
    if (response.status === 429 && response.headers.get('x-render-routing')?.startsWith('hibernate')) {
      if (env.QSTASH_TOKEN && Date.now() - wakeStartedAt > WAKE_COOLDOWN_MS) {
        wakeStartedAt = Date.now();
        ctx.waitUntil(startWake(env)); // runs after the response is sent
      }
      return new Response('Backend is waking up', {
        status: 503,
        headers: { 'Content-Type': 'text/plain', 'Retry-After': '5' },
      });
    }

    // Step 5: point redirects aimed at the backend back at this site
    const location = response.headers.get('Location');
    if (location?.startsWith(target.origin)) {
      const rewritten = new Response(response.body, response); // same status, headers and stream
      rewritten.headers.set('Location', url.origin + location.slice(target.origin.length));
      return rewritten;
    }
    return response; // passed straight through, so job events stream as they arrive
  },
};
