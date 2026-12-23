import { toFailure } from '../api/client';

// What to tell the learner when a deck couldn't be loaded
export function deckLoadMessage(error: unknown) {
  const failure = toFailure(error);
  return failure.code === 'not_found' ? 'This deck could not be found.' : failure.message;
}
