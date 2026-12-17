// @vitest-environment jsdom
//
// AuthProvider (WS3, Iteration 1): the session the whole app reads through useAuth().
// The auth API is replaced with mocks, so these tests never touch fetch.
//
// AI Utilization: ~100% of this file's code
// AI Tools Used: Claude Code (Claude Opus 5.5)
// AI-Assisted Activities:
//   Unit test creation
// Human role: direction and review by Duc Anh Nguyen.

import { afterEach, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { AuthProvider } from '../src/auth/AuthContext';
import { useAuth } from '../src/auth/useAuth';
import * as authApi from '../src/api/auth';
import type { User } from '../src/api/types';

vi.mock('../src/api/auth', () => ({
  me: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const DEMO: User = { id: 1, email: 'demo@cadence.local', display_name: 'Demo User', created_at: '2026-10-01T12:00:00Z' };
const apiError = (code: string, message = 'Something went wrong') => Object.assign(new Error(message), { code });

/** Renders the provider, and hands back the latest value useAuth() returned. */
function mountProvider() {
  const latest = {} as ReturnType<typeof useAuth>; // Probe fills it in on its first render
  function Probe() {
    Object.assign(latest, useAuth());
    return <p>{latest.loading ? 'checking' : latest.user ? `signed in as ${latest.user.email}` : 'signed out'}</p>;
  }
  render(<AuthProvider><Probe /></AuthProvider>);
  return latest;
}

test('on load it asks /me, and a signed-in session becomes the user', async () => {
  vi.mocked(authApi.me).mockResolvedValue(DEMO);
  mountProvider();

  expect(screen.getByText('checking')).toBeTruthy();
  expect(await screen.findByText('signed in as demo@cadence.local')).toBeTruthy();
});

test('a 401 from /me is just "signed out", not an error', async () => {
  vi.mocked(authApi.me).mockRejectedValue(apiError('unauthorized'));
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  mountProvider();

  expect(await screen.findByText('signed out')).toBeTruthy();
  expect(consoleError).not.toHaveBeenCalled();
});

test('any other /me failure is logged, and the app carries on signed out', async () => {
  vi.mocked(authApi.me).mockRejectedValue(apiError('network_error'));
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  mountProvider();

  expect(await screen.findByText('signed out')).toBeTruthy();
  expect(consoleError).toHaveBeenCalledTimes(1);
});

test('login signs in and returns the user; a failed login throws and stays signed out', async () => {
  vi.mocked(authApi.me).mockRejectedValue(apiError('unauthorized'));
  const auth = mountProvider();
  await screen.findByText('signed out');

  vi.mocked(authApi.login).mockRejectedValueOnce(apiError('invalid_credentials', 'Wrong email or password.'));
  await act(() => expect(auth.login({ email: DEMO.email, password: 'nope' })).rejects.toThrow('Wrong email or password.'));
  expect(screen.getByText('signed out')).toBeTruthy();

  vi.mocked(authApi.login).mockResolvedValueOnce(DEMO);
  let returned: unknown;
  await act(async () => { returned = await auth.login({ email: DEMO.email, password: 'demo1234' }); });

  expect(returned).toEqual(DEMO);
  expect(authApi.login).toHaveBeenLastCalledWith({ email: DEMO.email, password: 'demo1234' });
  expect(screen.getByText('signed in as demo@cadence.local')).toBeTruthy();
});

test('register signs you in as well', async () => {
  vi.mocked(authApi.me).mockRejectedValue(apiError('unauthorized'));
  vi.mocked(authApi.register).mockResolvedValue(DEMO);
  const auth = mountProvider();
  await screen.findByText('signed out');

  await act(() => auth.register({ email: DEMO.email, password: 'demo1234', displayName: 'Demo User' }));

  expect(screen.getByText('signed in as demo@cadence.local')).toBeTruthy();
});

test('logout signs out, and still does when the request fails', async () => {
  vi.mocked(authApi.me).mockResolvedValue(DEMO);
  const auth = mountProvider();
  await screen.findByText('signed in as demo@cadence.local');

  vi.mocked(authApi.logout).mockRejectedValueOnce(apiError('network_error'));
  await act(() => expect(auth.logout()).rejects.toThrow());

  expect(screen.getByText('signed out')).toBeTruthy();
});

test('expireSession signs out at once, with no request', async () => {
  vi.mocked(authApi.me).mockResolvedValue(DEMO);
  const auth = mountProvider();
  await screen.findByText('signed in as demo@cadence.local');

  act(() => { auth.expireSession(); });

  expect(screen.getByText('signed out')).toBeTruthy();
  expect(authApi.logout).not.toHaveBeenCalled();
});
