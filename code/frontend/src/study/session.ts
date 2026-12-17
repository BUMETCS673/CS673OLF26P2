// The study session reducer. It picks which card shows; the backend computes intervals.
// Times are milliseconds, passed in by the caller.

import type { DueCards, Rating, StudyCard } from '../api/types';
import { LEARN_AHEAD_MS } from './constants';
import type { AnswerCheck } from './typedAnswer';

export interface SessionState {
  learning: StudyCard[]; // learning and relearning cards waiting, sorted by due_at
  main: StudyCard[]; // review cards, then new cards
  current: StudyCard | null; // taken out of whichever queue it was in
  revealed: boolean;
  answer: (AnswerCheck & { typed: string }) | null; // typed mode's graded answer
  finished: boolean;
  counts: Record<Rating, number>; // answers given this session
  nextLearningDue: string | null; // when finished, the next learning card's due_at
  lastAnsweredId: number | null; // so the same card isn't shown twice in a row
}

export type SessionAction =
  | { type: 'reveal'; answer?: SessionState['answer'] }
  | { type: 'answered'; card: StudyCard; rating: Rating; now: number }
  | { type: 'skipped'; now: number };

const dueMs = (card: StudyCard) => Date.parse(card.due_at ?? '');

// A copy of `queue` with `card` inserted by due_at, after cards due at the same time
function insertByDue(queue: StudyCard[], card: StudyCard) {
  const index = queue.findIndex((other) => dueMs(other) > dueMs(card));
  return index === -1 ? [...queue, card] : [...queue.slice(0, index), card, ...queue.slice(index)];
}

// The next card in Anki's order: a learning card due now, else the next main card, else a learning
// card within the learn-ahead limit (not the one just answered, if there's another), else finished
function pickNext(state: SessionState, now: number): SessionState {
  const { learning, main, lastAnsweredId } = state;
  const next = { ...state, revealed: false, answer: null, finished: false, nextLearningDue: null };

  if (learning.length > 0 && dueMs(learning[0]) <= now) {
    return { ...next, current: learning[0], learning: learning.slice(1) };
  }
  if (main.length > 0) {
    return { ...next, current: main[0], main: main.slice(1) };
  }
  const ahead = learning.filter((card) => dueMs(card) <= now + LEARN_AHEAD_MS);
  if (ahead.length > 0) {
    const pick = ahead.find((card) => card.id !== lastAnsweredId) ?? ahead[0];
    return { ...next, current: pick, learning: learning.filter((card) => card !== pick) };
  }
  return { ...next, current: null, finished: true, nextLearningDue: learning[0]?.due_at ?? null };
}

// The first state for a session over the GET /api/decks/:id/due response
export function initSession({ due, now }: { due: DueCards; now: number }) {
  return pickNext(
    {
      learning: [...due.learning].sort((a, b) => dueMs(a) - dueMs(b)),
      main: [...due.review, ...due.new],
      current: null,
      revealed: false,
      answer: null,
      finished: false,
      counts: { again: 0, hard: 0, good: 0, easy: 0 },
      nextLearningDue: null,
      lastAnsweredId: null,
    },
    now,
  );
}

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'reveal':
      return state.current && !state.revealed ? { ...state, revealed: true, answer: action.answer ?? null } : state;

    case 'answered': {
      if (!state.current || !state.revealed) return state;
      const { card, rating, now } = action;
      const stillLearning = card.state === 'learning' || card.state === 'relearning';
      return pickNext(
        {
          ...state,
          learning: stillLearning ? insertByDue(state.learning, card) : state.learning,
          counts: { ...state.counts, [rating]: state.counts[rating] + 1 },
          lastAnsweredId: card.id,
        },
        now,
      );
    }

    case 'skipped':
      return state.current ? pickNext({ ...state, lastAnsweredId: state.current.id }, action.now) : state;

    default:
      return state;
  }
}
