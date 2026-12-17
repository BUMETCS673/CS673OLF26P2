import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

// The signed-in header. Renders nothing when nobody is signed in, so the login and signup pages stay clean.
export default function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  if (!user) return null;

  async function handleLogout() {
    setLeaving(true);
    try {
      await logout();
      void navigate('/login', { replace: true });
    } finally {
      setLeaving(false);
    }
  }

  return (
    <header className="app-header">
      <Link className="wordmark" to="/decks">
        Cadence
      </Link>
      <div className="app-header-user">
        <Link className="button ghost" to="/settings/tokens">Access tokens</Link>
        {/* display_name is optional, so the email stands in */}
        <span className="app-header-name">{user.display_name || user.email}</span>
        <button type="button" className="button ghost" onClick={handleLogout} disabled={leaving}>
          {leaving ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </header>
  );
}
