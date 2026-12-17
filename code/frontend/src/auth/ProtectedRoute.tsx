// Route guards. Both wait for the page-load /me call, since deciding before it answers would
// send a signed-in user to /login on every refresh.

import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { useAuth } from './AuthContext';

const Checking = () => <p className="page-status">Loading…</p>;

// Signed-out visitors go to /login, which sends them back to `state.from` afterwards
export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Checking />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

// Signed-in users skip the login and signup forms
export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return <Checking />;
  if (user) return <Navigate to="/decks" replace />;
  return children;
}
