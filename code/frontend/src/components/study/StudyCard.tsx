import type { Card } from '../../api/types';
import { STATE_LABELS } from '../../study/describeSchedule';
import AiBadge from '../AiBadge';

interface StudyCardProps {
  card: Pick<Card, 'front' | 'back' | 'state' | 'origin'>;
  revealed: boolean; // whether the answer is showing
}

// One card in a study session, with its state badge. The back isn't in the DOM at all until it's
// revealed, so it can't be read early, by eye or by a screen reader.
export default function StudyCard({ card, revealed }: StudyCardProps) {
  return <section className="panel study-card" aria-label="Flashcard">
    {/* One line, so the AI label sits beside the state rather than under it */}
    <div>
      <span className="badge badge-blue">{STATE_LABELS[card.state] ?? card.state}</span>
      {card.origin === 'ai' && <>{' '}<AiBadge /></>}
    </div>
    <p className="study-card-front">{card.front}</p>
    {/* Polite, so the back is announced when it appears without interrupting */}
    <div className="study-card-answer" aria-live="polite">
      {revealed && <>
        <hr className="study-card-divider" />
        <p className="study-card-back">{card.back}</p>
      </>}
    </div>
  </section>;
}
