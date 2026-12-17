// Who's signed in. GET /api/auth/me on page load is what keeps a refresh signed in: the session
// is the HttpOnly cookie, so nothing about the user is kept in storage.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import * as authApi from '../api/auth';
import { toFailure } from '../api/client';
import type { User } from '../api/types';

interface Auth {
  user: User | null;
  loading: boolean; // true until /me answers, so routes don't redirect a signed-in user on refresh
  login: typeof authApi.login;
  register: typeof authApi.register;
  logout: () => Promise<void>;
  expireSession: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((signedIn) => {
        if (!cancelled) setUser(signedIn);
      })
      .catch((err: unknown) => {
        // a 401 is the ordinary "nobody is signed in" answer
        if (toFailure(err).code !== 'unauthorized') console.error("Couldn't check the session:", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Login and register sign in and answer with the User; both throw ApiError for the form to show
  const login = useCallback(async (credentials: authApi.Credentials) => {
    const signedIn = await authApi.login(credentials);
    setUser(signedIn);
    return signedIn;
  }, []);

  const register = useCallback(async (details: authApi.Registration) => {
    const signedIn = await authApi.register(details);
    setUser(signedIn);
    return signedIn;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null); // signed out locally even if the request failed
    }
  }, []);

  // A 401 already means the session is gone, so no request is needed
  const expireSession = useCallback(() => setUser(null), []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, expireSession }),
    [user, loading, login, register, logout, expireSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null) throw new Error('useAuth() must be used inside <AuthProvider>.');
  return context;
}
