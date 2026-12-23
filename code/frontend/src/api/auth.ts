import { get, post } from './client';
import type { User } from './types';

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  displayName?: string;
}

// Register and login both set the session cookie and answer with the User.
// A blank display name is left out, which the backend treats the same as missing.
export const register = ({ email, password, displayName }: Registration) =>
  post<User>('/auth/register', { email, password, display_name: displayName?.trim() || undefined });

export const login = (credentials: Credentials) => post<User>('/auth/login', credentials);

export const logout = () => post<null>('/auth/logout');

// 401 with code "unauthorized" when signed out
export const me = () => get<User>('/auth/me');
