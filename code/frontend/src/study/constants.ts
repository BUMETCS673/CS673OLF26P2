import type { Rating } from '../api/types';

// The four rating buttons, spelled as the review endpoint expects them
export const RATINGS = ['again', 'hard', 'good', 'easy'] as const satisfies readonly Rating[];

export const RATING_LABELS: Record<Rating, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

// How early a learning card may show when nothing else is left (Anki's learn-ahead limit).
// Mirrors LEARN_AHEAD in backend/app/scheduler.py.
export const LEARN_AHEAD_MS = 20 * 60 * 1000;
