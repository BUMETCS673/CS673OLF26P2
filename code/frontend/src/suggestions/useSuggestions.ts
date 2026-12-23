import { createContext, useContext } from 'react';
import type { ReadySuggestion } from '../api/types';

export interface Loaded {
  processing: boolean;
  ready: ReadySuggestion[];
}

export interface Suggestions extends Loaded {
  notice: ReadySuggestion | null; // a review that arrived during this visit
  studying: boolean;
  refresh: () => Promise<void>;
  dismissNotice: () => void;
  setSessionDone: (done: boolean) => void;
}

export const EMPTY: Loaded = { processing: false, ready: [] };
const noop = () => undefined;

// The defaults let a page render on its own, as in tests, with no suggestions.
export const SuggestionsContext = createContext<Suggestions>({
  ...EMPTY,
  notice: null,
  studying: false,
  refresh: () => Promise.resolve(),
  dismissNotice: noop,
  setSessionDone: noop,
});

export const useSuggestions = () => useContext(SuggestionsContext);
