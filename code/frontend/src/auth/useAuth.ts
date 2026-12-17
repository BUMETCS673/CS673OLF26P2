import { createContext, useContext } from 'react';

import type * as authApi from '../api/auth';
import type { User } from '../api/types';

export interface Auth {
  user: User | null;
  loading: boolean; // true until /me answers, so routes don't redirect a signed-in user on refresh
  login: typeof authApi.login;
  register: typeof authApi.register;
  logout: () => Promise<void>;
  expireSession: () => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null) throw new Error('useAuth() must be used inside <AuthProvider>.');
  return context;
}
