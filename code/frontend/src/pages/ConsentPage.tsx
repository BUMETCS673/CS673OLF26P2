import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toFailure } from '../api/client';
import { createOAuthApi, type OAuthApi } from '../api/oauth';
import { useApi } from '../api/useApi';
import { useLoad } from '../hooks/useLoad';

// What the MCP server's tools can do which the user reads before allowing an app
const ALLOWED = [
  'See your decks and the cards due in them',
  'Search the study materials learners have shared',
  'Add cards to your decks and start AI generation, which waits for your review',
];

export default function ConsentPage() {
  const { requestId = '' } = useParams();
  const api = useApi(createOAuthApi);
  return <div className="ws4"><ConsentView api={api} requestId={requestId}
    leave={(url) => window.location.assign(url)} /></div>;
}

interface ConsentViewProps {
  api: OAuthApi;
  requestId: string;
  leave: (url: string) => void; // goes back to the app
}

export function ConsentView({ api, requestId, leave }: ConsentViewProps) {
  const load = useCallback(() => api.getConsent(requestId), [api, requestId]);
  const { data: consent, error: loadError, loading } = useLoad(load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Busy stays on after success, since the page is on its way out
  async function decide(approve: boolean) {
    setBusy(true); setError('');
    try {
      const { redirect_url: url } = await api.decide(requestId, approve);
      leave(url); // the app finishes signing in or hears that the user said no
    } catch (err) {
      setError(toFailure(err).message);
      setBusy(false);
    }
  }

  return <main className="ws4-page">
    {loading ? <div className="state-panel" role="status">Loading…</div>
      : loadError || !consent ? <div className="state-panel"><p role="alert" className="error-message">{toFailure(loadError).message}</p></div>
      : <section className="form-panel" aria-labelledby="consent-heading">
        <p className="eyebrow">Connect an app</p>
        <h1 id="consent-heading">Allow {consent.client_name} to use your Cadence account?</h1>
        <p className="muted">You’ll go back to {consent.redirect_host} afterward. You can disconnect it at any time.</p>
        <p>It will be able to:</p>
        <ul>{ALLOWED.map((item) => <li key={item}>{item}</li>)}</ul>
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="form-actions">
          <button className="button primary" disabled={busy} onClick={() => decide(true)}>Allow</button>
          <button className="button secondary" disabled={busy} onClick={() => decide(false)}>Deny</button>
        </div>
      </section>}
  </main>;
}
