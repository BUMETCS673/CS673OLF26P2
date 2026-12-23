import { ApiError, request as send, type RequestOptions } from './client';

// What the API factories call: a full /api path in, parsed JSON out
export type Request = <T>(path: string, options?: RequestOptions) => Promise<T>;

// The factories build full /api paths, and client.ts adds the /api prefix itself
export const requestApi: Request = <T>(path: string, options?: RequestOptions) =>
  send<T>(path.slice('/api'.length), options);

export function withSessionExpiry(request: Request, onUnauthorized: () => void): Request {
  return async <T>(path: string, options?: RequestOptions) => {
    try {
      return await request<T>(path, options);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onUnauthorized();
      throw error;
    }
  };
}

// createApi is one of the factories, such as createDecksApi
export const createAuthenticatedApi = <Api>(createApi: (request: Request) => Api, onUnauthorized: () => void) =>
  createApi(withSessionExpiry(requestApi, onUnauthorized));

// Ids arrive as numbers from the API and as strings from route params
export type Id = string | number;

export const pathId = (value: Id) => encodeURIComponent(value);
