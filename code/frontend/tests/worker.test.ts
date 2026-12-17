import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import worker, { type Context, type Env } from '../worker/index';

const BACKEND = 'https://backend.example';
const SITE = 'https://app.example';

// Stands in for Cloudflare's static files and records what reached them
function makeEnv() {
  const assets: string[] = [];
  const env: Env = {
    API_ORIGIN: BACKEND,
    ASSETS: { fetch: async (request) => { assets.push(new URL(request.url).pathname); return new Response('index'); } },
  };
  return { assets, env };
}

// Sends one request through the Worker, with a context that discards waitUntil work by default
const send = (request: Request, env: Env, ctx = makeCtx().ctx) => worker.fetch(request, env, ctx);

// Replaces the global fetch, keeping each forwarded request and its options
function stubBackend(response = () => new Response('{"ok":true}')) {
  const sent: { request: Request; options?: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (request: Request, options?: RequestInit) => { sent.push({ request, options }); return response(); });
  return sent;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('an API call goes to the backend with the same path, query, method, cookie and body', async () => {
  const sent = stubBackend();
  const { env } = makeEnv();
  await send(new Request(`${SITE}/api/materials?page=2`, {
    method: 'POST', headers: { Cookie: 'session=abc' }, body: 'hello',
  }), env);

  const [{ request, options }] = sent;
  assert.equal(request.url, `${BACKEND}/api/materials?page=2`);
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.get('Cookie'), 'session=abc');
  assert.equal(await request.text(), 'hello');
  assert.equal(request.headers.get('Host'), null);
  assert.equal(request.headers.get('X-Forwarded-Proto'), 'https');
  assert.deepEqual(options, { redirect: 'manual' });
});

test('the OAuth endpoints and discovery files are forwarded too', async () => {
  const sent = stubBackend();
  const { env } = makeEnv();
  for (const path of ['/authorize?client_id=x', '/token', '/register', '/revoke',
    '/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource/api/mcp']) {
    await send(new Request(SITE + path), env);
  }
  assert.equal(sent.length, 6);
});

test('paths the globs catch that aren\'t backend paths get the static files', async () => {
  const sent = stubBackend();
  const { env, assets } = makeEnv();
  for (const path of ['/tokens', '/register-now', '/.well-known/oauth-', '/api']) {
    const response = await send(new Request(SITE + path), env);
    assert.equal(await response.text(), 'index');
  }
  assert.equal(sent.length, 0);
  assert.deepEqual(assets, ['/tokens', '/register-now', '/.well-known/oauth-', '/api']);
});

test("the caller's address comes from Cloudflare, not from a header they sent", async () => {
  const sent = stubBackend();
  const { env } = makeEnv();
  await send(new Request(`${SITE}/api/decks`, {
    headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Forwarded-For': '6.6.6.6' },
  }), env);
  await send(new Request(`${SITE}/api/decks`, { headers: { 'X-Forwarded-For': '6.6.6.6' } }), env);

  assert.equal(sent[0].request.headers.get('X-Forwarded-For'), '203.0.113.7');
  assert.equal(sent[1].request.headers.get('X-Forwarded-For'), null);
});

test('a redirect to the backend is pointed back at this site', async () => {
  stubBackend(() => new Response(null, {
    status: 307, headers: { Location: `${BACKEND}/api/decks/?page=2`, 'X-Request-Id': 'r1' },
  }));
  const { env } = makeEnv();
  const response = await send(new Request(`${SITE}/api/decks?page=2`), env);

  assert.equal(response.status, 307);
  assert.equal(response.headers.get('Location'), `${SITE}/api/decks/?page=2`);
  assert.equal(response.headers.get('X-Request-Id'), 'r1');
});

test('a redirect elsewhere, like OAuth sending the browser to a client, is left alone', async () => {
  const location = 'http://localhost:33418/callback?code=xyz';
  stubBackend(() => new Response(null, { status: 302, headers: { Location: location } }));
  const { env } = makeEnv();
  const response = await send(new Request(`${SITE}/authorize?client_id=x`), env);

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('Location'), location);
});

test("the backend's response is returned as is, so a stream isn't buffered", async () => {
  const backendResponse = new Response('data: {"status":"running"}\n\n', {
    headers: { 'Content-Type': 'text/event-stream' },
  });
  stubBackend(() => backendResponse);
  const { env } = makeEnv();
  const response = await send(new Request(`${SITE}/api/jobs/4/events`), env);

  assert.equal(response, backendResponse);
});

// A sleeping backend's answer, with QStash's publish endpoint stubbed alongside it
function stubSleepingBackend(dispatchStatus = 201) {
  const dispatches: { url: string; headers: Headers }[] = [];
  vi.stubGlobal('fetch', async (request: Request | string, options?: RequestInit) => {
    const url = request instanceof Request ? request.url : request;
    if (url.startsWith('https://qstash-us-east-1.upstash.io/')) {
      dispatches.push({ url, headers: new Headers(options?.headers) });
      return new Response(null, { status: dispatchStatus });
    }
    return new Response('rate limited', { status: 429, headers: { 'x-render-routing': 'hibernate-rate-limited' } });
  });
  return dispatches;
}

// Collects what the Worker hands to waitUntil so a test can wait for it
function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx: Context = { waitUntil: (promise) => { pending.push(promise); } };
  return { pending, ctx };
}

// The cooldown lives in the module, so each test starts far from the last one's clock
let clock = Date.UTC(2026, 0, 1);
function nextClock() {
  clock += 60 * 60_000;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(clock);
}

function wakeEnv() {
  const { env } = makeEnv();
  return { ...env, QSTASH_TOKEN: 'token' };
}

test('a sleeping backend publishes a wake and the browser gets a plain text 503', async () => {
  nextClock();
  const dispatches = stubSleepingBackend();
  const { ctx, pending } = makeCtx();
  const response = await send(new Request(`${SITE}/api/health`), wakeEnv(), ctx);
  await Promise.all(pending);

  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Content-Type'), 'text/plain');
  assert.equal(dispatches.length, 1);
  assert.equal(dispatches[0].url, `https://qstash-us-east-1.upstash.io/v2/publish/${BACKEND}/api/health`);
  assert.equal(dispatches[0].headers.get('Authorization'), 'Bearer token');
  assert.equal(dispatches[0].headers.get('Upstash-Method'), 'GET');
});

test('requests during the cooldown do not start another wake', async () => {
  nextClock();
  const dispatches = stubSleepingBackend();
  const { ctx, pending } = makeCtx();
  for (let i = 0; i < 3; i += 1) {
    await send(new Request(`${SITE}/api/health`), wakeEnv(), ctx);
  }
  await Promise.all(pending);
  assert.equal(dispatches.length, 1);

  vi.setSystemTime(clock + 3 * 60_000); // past the cooldown
  await send(new Request(`${SITE}/api/health`), wakeEnv(), ctx);
  await Promise.all(pending);
  assert.equal(dispatches.length, 2);
});

test('a failed publish lets the next request try again', async () => {
  nextClock();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const dispatches = stubSleepingBackend(401);
  const { ctx, pending } = makeCtx();
  await send(new Request(`${SITE}/api/health`), wakeEnv(), ctx);
  await Promise.all(pending);
  await send(new Request(`${SITE}/api/health`), wakeEnv(), ctx);
  await Promise.all(pending);

  assert.equal(dispatches.length, 2);
});

test('without a QStash token the browser still gets the 503 and nothing is published', async () => {
  nextClock();
  const dispatches = stubSleepingBackend();
  const { env } = makeEnv();
  const { ctx } = makeCtx();
  const response = await send(new Request(`${SITE}/api/health`), env, ctx);

  assert.equal(response.status, 503);
  assert.equal(dispatches.length, 0);
});

test('a 429 from the backend itself is passed through', async () => {
  nextClock();
  const sent = stubBackend(() => new Response('{"error":{}}', { status: 429 }));
  const { ctx } = makeCtx();
  const response = await send(new Request(`${SITE}/api/auth/login`), wakeEnv(), ctx);

  assert.equal(response.status, 429);
  assert.equal(sent.length, 1); // the backend call only, no dispatch
});
