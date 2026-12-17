import type { Rating } from '../../api/types';
import { plural } from '../../plural';
import { RATING_LABELS, RATINGS } from '../../study/constants';
import { formatInterval } from '../../study/formatInterval';

interface SessionSummaryProps {
  counts: Record<Rating, number>; // the answers given this session
  nextLearningDue: string | null; // when the next learning card is due, if any
  now: number; // milliseconds, for "More cards in 25m"
  onStudyMore: () => void; // fetch again and start a new session
  onExit: () => void; // back to the deck
}

// The end of a study session: how many cards were answered and how, and when the next learning card
// comes back. With nothing answered, it's the empty state instead.
export default function SessionSummary({ counts, nextLearningDue, now, onStudyMore, onExit }: SessionSummaryProps) {
  const answered = RATINGS.reduce((total, rating) => total + counts[rating], 0);
  const waitSeconds = nextLearningDue ? Math.max(0, (Date.parse(nextLearningDue) - now) / 1000) : null;

  return <section className="panel session-summary">
    {answered > 0 ? <>
      <h2>Session complete</h2>
      <p className="summary-total">{plural(answered, 'card')}</p>
      <ul className="summary-counts" aria-label="Answers by rating">
        {RATINGS.map((rating) => <li key={rating} className={`summary-count rating-${rating}`}>
          <span className="summary-count-label">{RATING_LABELS[rating]}</span>
          <span className="summary-count-value">{counts[rating]}</span>
        </li>)}
      </ul>
    </> : <>
      <h2>Nothing to study right now</h2>
      <p className="subtitle">No cards in this deck are due yet.</p>
    </>}

    {waitSeconds !== null && <p className="summary-next">More cards in {formatInterval(waitSeconds)}</p>}

    <div className="summary-actions">
      {nextLearningDue && <button type="button" className="button primary" onClick={onStudyMore}>
        Study more
      </button>}
      <button type="button" className={`button ${nextLearningDue ? 'secondary' : 'primary'}`} onClick={onExit}>
        Back to deck
      </button>
    </div>
  </section>;
}
