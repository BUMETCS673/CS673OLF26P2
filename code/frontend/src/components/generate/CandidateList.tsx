import type { Failure } from '../../api/client';
import type { IndexedGeneration } from '../../api/types';
import { plural } from '../../plural';

type Decide = (indexes: number[]) => void;

interface CandidateListProps {
  generation: IndexedGeneration;
  busy: boolean; // an accept or reject request is running
  error: Failure | null; // from the last accept or reject
  onAccept: Decide;
  onReject: Decide;
  onGenerateMore: () => void; // back to the form, for another batch
  onBackToDeck: () => void;
}

// The review list: every suggestion, to accept or reject. Decisions are final, so a decided card
// shows its outcome instead of buttons.
export default function CandidateList({
  generation, busy, error, onAccept, onReject, onGenerateMore, onBackToDeck,
}: CandidateListProps) {
  const { cards, requested_count: requested } = generation;
  const pending = cards.filter((card) => card.status === 'pending').map((card) => card.index);
  const added = cards.filter((card) => card.status === 'accepted').length;

  return <section className="candidate-review" aria-labelledby="candidate-heading">
    <h2 id="candidate-heading">{plural(cards.length, 'suggestion')}</h2>
    {cards.length === 0
      ? <p className="candidate-note">The AI couldn't write cards from that. Try a different prompt or file.</p>
      : cards.length < requested
        && <p className="candidate-note">The AI returned {cards.length} of the {requested} you asked for.</p>}
    {generation.verification === 'skipped' && cards.length > 0
      && <p className="candidate-note">The accuracy check didn't run on this batch, so read these cards closely.</p>}
    {error && <p className="error-message" role="alert">{error.message}</p>}

    {cards.length > 0 && <ol className="candidate-list">
      {cards.map((card) => <Candidate key={card.index} card={card} busy={busy}
        onAccept={onAccept} onReject={onReject} />)}
    </ol>}

    {pending.length > 0
      ? <div className="form-actions">
        <button type="button" className="button primary" disabled={busy}
          onClick={() => onAccept(pending)}>Accept all</button>
        <button type="button" className="button secondary" disabled={busy}
          onClick={() => onReject(pending)}>Reject all</button>
      </div>
      : <div className="candidate-summary">
        {cards.length > 0 && <p>{added === 0 ? 'No cards added' : `${plural(added, 'card')} added`}</p>}
        <div className="form-actions">
          {cards.length > 0 && <button type="button" className="button primary" disabled={busy}
            onClick={onBackToDeck}>Back to deck</button>}
          <button type="button" className="button secondary" disabled={busy}
            onClick={onGenerateMore}>Generate more</button>
        </div>
      </div>}
  </section>;
}

interface CandidateProps {
  card: IndexedGeneration['cards'][number];
  busy: boolean;
  onAccept: Decide;
  onReject: Decide;
}

function Candidate({ card, busy, onAccept, onReject }: CandidateProps) {
  const n = card.index + 1;
  const decided = card.status !== 'pending';
  return <li className={`panel candidate${decided ? ` candidate-${card.status}` : ''}`}>
    <div className="candidate-text">
      <p className="candidate-front">{card.front}</p>
      <p className="candidate-back">{card.back}</p>
    </div>
    <div className="candidate-actions">
      {card.status === 'accepted' && <span className="badge badge-blue">Added to deck</span>}
      {card.status === 'rejected' && <span className="badge">Rejected</span>}
      {!decided && <>
        <button type="button" className="button primary" disabled={busy}
          aria-label={`Accept suggestion ${n}`} onClick={() => onAccept([card.index])}>Accept</button>
        <button type="button" className="button secondary" disabled={busy}
          aria-label={`Reject suggestion ${n}`} onClick={() => onReject([card.index])}>Reject</button>
      </>}
    </div>
  </li>;
}
