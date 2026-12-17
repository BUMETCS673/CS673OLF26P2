import { toFailure } from '../api/client';
import { deckLoadMessage } from './deckLoadMessage';

interface DeckLoadErrorProps {
  title: string; // e.g. "Unable to study this deck"
  error: unknown; // from the load
  onRetry: () => void;
  onExit: () => void; // back to the deck page
}

// The full-page panel for a deck that couldn't be loaded. A missing deck gets no Try again,
// since retrying can't bring it back.
export default function DeckLoadError({ title, error, onRetry, onExit }: DeckLoadErrorProps) {
  const notFound = toFailure(error).code === 'not_found';
  return <main className="page">
    <section className="state-panel">
      <h1>{title}</h1>
      <p className="error-message" role="alert">{deckLoadMessage(error)}</p>
      <div className="form-actions">
        {!notFound && <button type="button" className="button primary" onClick={onRetry}>Try again</button>}
        <button type="button" className="button secondary" onClick={onExit}>Back to deck</button>
      </div>
    </section>
  </main>;
}
