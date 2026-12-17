// The typed-answer check. normalize_front() in backend/app/ai/cleanup.py applies the same rule.

import type { Rating } from '../api/types';

export interface AnswerCheck {
  verdict: 'correct' | 'incorrect';
  suggestedRating: Rating;
}

// Whitespace and punctuation stripped from both ends
const END_MARKS = /^[\s.,;:!?¿¡…'"‘’“”«»()[\]{}]+|[\s.,;:!?¿¡…'"‘’“”«»()[\]{}]+$/gu;

// NFC, lowercase, one space for each run of whitespace, then the end marks removed
export function normalizeAnswer(text: string) {
  return text.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').replace(END_MARKS, '');
}

// A blank answer means "I don't know", so it's always incorrect
export function checkTypedAnswer(expected: string, typed: string): AnswerCheck {
  const answer = normalizeAnswer(typed);
  return answer !== '' && answer === normalizeAnswer(expected)
    ? { verdict: 'correct', suggestedRating: 'good' }
    : { verdict: 'incorrect', suggestedRating: 'again' };
}
