import { vi } from 'vitest';

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export const apiError = (status: number, code: string, message: string) =>
  json({ error: { code, message } }, status);

// One fetch the client made, with the plain-object headers and string or form bodies it sends
export interface FetchCall {
  url: string;
  method?: string;
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
  body?: string | FormData;
}

/** Replaces fetch with `respond`, and returns the list each call is recorded in. */
export function mockFetch(respond: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push({ url, ...(init as Partial<FetchCall> | undefined) });
    return Promise.resolve(respond(url, init));
  });
  return calls;
}

export const sentJson = (call: FetchCall): unknown =>
  typeof call.body === 'string' ? JSON.parse(call.body) : undefined;

// An API object with only the methods the code under test calls
export const fakeApi = <Api extends object>(methods: Partial<Api>): Api => methods as Api;
