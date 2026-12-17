// The one place that calls fetch(). Paths are relative to /api, which the Worker (and Vite's dev
// server) forwards to the backend, so the session cookie stays first-party. Failures become an
// ApiError, and callers switch on `code`, never on the message.

const BASE = '/api';

// Render answers with its own 502/503/504 page while the backend restarts after a deploy or a
// cold start. The Worker answers a plain 503 while a sleeping backend starts.
const WAKING_STATUSES = new Set([502, 503, 504]);
const WAKE_TIMEOUT_MS = 180_000; // a cold start can take a couple of minutes
const RETRY_DELAY_MS = 3_000;

const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// A failure as the UI shows it. An ApiError carries all three fields, any other Error only a message.
export interface Failure {
  message: string;
  code?: string;
  field?: string;
}

export const toFailure = (error: unknown): Failure =>
  error instanceof Error && error.message ? error : { message: FALLBACK_MESSAGE };

export class ApiError extends Error {
  override name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

async function send(path: string, { method = 'GET', body }: RequestOptions) {
  // The browser sets a FormData's Content-Type itself, because it includes the boundary
  const isForm = body instanceof FormData;
  const isJson = body !== undefined && !isForm;
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include', // the session cookie is HttpOnly, so the browser must be told to send it
      headers: isJson ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? body : isJson ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch() only rejects when no answer arrived at all; every HTTP status resolves
    throw new ApiError(0, 'network_error', "Can't reach the server. Check your connection and try again.");
  }

  // 204 has no body, and a non-JSON body is a proxy's page rather than our API's answer
  const text = response.status === 204 ? '' : await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  return { response, payload };
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let { response, payload } = await send(path, options);

  // Only a non-JSON answer is Render's page for a sleeping backend. A JSON 5xx came from the API,
  // so the request was handled and retrying a POST could repeat it.
  while (WAKING_STATUSES.has(response.status) && payload === null && Date.now() < deadline) {
    await sleep(RETRY_DELAY_MS);
    ({ response, payload } = await send(path, options));
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; field?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'error',
      error?.message ?? FALLBACK_MESSAGE,
      error?.field,
    );
  }
  return payload as T;
}

export const get = <T>(path: string) => request<T>(path);
export const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body });
