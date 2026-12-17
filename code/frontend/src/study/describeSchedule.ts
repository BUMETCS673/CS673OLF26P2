import type { Card, CardState, DueCounts } from '../api/types';
import { formatInterval } from './formatInterval';

export const STATE_LABELS: Record<CardState, string> = {
  new: 'New',
  learning: 'Learning',
  review: 'Review',
  relearning: 'Relearning',
};

// Where a card stands: "New", "Learning · in 6m", "Review · due now". `now` is in milliseconds.
export function describeSchedule(card: Pick<Card, 'state' | 'due_at'>, now: number) {
  const label = STATE_LABELS[card.state] ?? STATE_LABELS.new;
  if (card.state === 'new' || !card.due_at) return label;

  const seconds = (Date.parse(card.due_at) - now) / 1000;
  return seconds <= 0 ? `${label} · due now` : `${label} · in ${formatInterval(seconds)}`;
}

// A deck's waiting cards: "6 due · 3 new", "4 new", "All caught up". Due is learning plus review.
export function describeDueCounts(dueCounts?: DueCounts | null) {
  if (!dueCounts) return null;

  const due = dueCounts.learning + dueCounts.review;
  const parts = [due > 0 && `${due} due`, dueCounts.new > 0 && `${dueCounts.new} new`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'All caught up';
}
