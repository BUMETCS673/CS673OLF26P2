import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toFailure } from '../api/client';
import { createDecksApi, type DecksApi } from '../api/decks';
import { createStudyApi, type StudyApi } from '../api/study';
import type { Deck, DueCards, Rating } from '../api/types';
import { useApi } from '../api/useApi';
import DeckLoadError from '../components/DeckLoadError';
import RatingButtons from '../components/study/RatingButtons';
import SessionSummary from '../components/study/SessionSummary';
import StudyCard from '../components/study/StudyCard';
import StudyModeToggle, { type StudyMode } from '../components/study/StudyModeToggle';
import TypedAnswer from '../components/study/TypedAnswer';
import { useLoad } from '../hooks/useLoad';
import { plural } from '../plural';
import { RATINGS } from '../study/constants';
import { initSession, sessionReducer } from '../study/session';
import { checkTypedAnswer } from '../study/typedAnswer';
import { useSuggestions } from '../suggestions/SuggestionsContext';
import '../study.css';

type Api = Pick<DecksApi, 'getDeck'> & StudyApi;

// The wrapper reads the route and the hooks, so a test can render StudyView with a fake `api` and a
// fixed clock
export default function StudyPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const decksApi = useApi(createDecksApi);
  const studyApi = useApi(createStudyApi);
  // The clients are memoized on the session, so this only changes when the session does
  const api = useMemo(() => ({ getDeck: decksApi.getDeck, ...studyApi }), [decksApi, studyApi]);
  const { setSessionDone } = useSuggestions();
  // key={id}: a different deck mounts a fresh view
  return <div className="study">
    <StudyView key={id} api={api} deckId={id} onExit={() => navigate(`/decks/${id}`)}
      onSessionDone={setSessionDone} />
  </div>;
}

interface StudyViewProps {
  api: Api;
  deckId: string;
  onExit: () => void; // back to the deck page
  now?: () => number; // milliseconds; tests pass a fixed clock
  onSessionDone?: (done: boolean) => void; // true while the summary shows, which lets suggestions show
}

// Loads the deck and its due cards, then hands them to a StudySession
export function StudyView({ api, deckId, onExit, now = Date.now, onSessionDone }: StudyViewProps) {
  // Try again and Study more both reload. The session is keyed on the revision, so Study
  // more mounts a new session with a fresh reducer instead of needing a "restart" action.
  const load = useCallback(
    () => Promise.all([api.getDeck(deckId), api.getDueCards(deckId)]),
    [api, deckId],
  );
  const { data, error, loading, revision, reload } = useLoad(load);
  // Above the keyed session, so Study more keeps the mode; a new page load starts in flashcard mode
  const [mode, setMode] = useState<StudyMode>('flashcard');

  if (loading) {
    return <main className="page">
      <p className="page-status" role="status">Loading…</p>
    </main>;
  }

  if (!data) {
    return <DeckLoadError title="Unable to study this deck" error={error} onRetry={reload} onExit={onExit} />;
  }

  const [deck, due] = data;
  return <StudySession key={revision} api={api} deck={deck} due={due} now={now}
    mode={mode} onModeChange={setMode} onExit={onExit} onStudyMore={reload}
    onSessionDone={onSessionDone} />;
}

// The keyboard shortcuts ignore anywhere the learner is typing. Radios and checkboxes aren't typing,
// so the shortcuts still work right after the mode toggle is clicked.
const isTyping = (target: EventTarget | null) => {
  if (target instanceof HTMLInputElement) return !['radio', 'checkbox'].includes(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
    || (target instanceof HTMLElement && target.isContentEditable);
};

interface StudySessionProps extends Required<Pick<StudyViewProps, 'api' | 'now' | 'onExit'>> {
  deck: Deck;
  due: DueCards;
  mode: StudyMode;
  onModeChange: (mode: StudyMode) => void;
  onStudyMore: () => void;
  onSessionDone?: (done: boolean) => void;
}

// One session over `due`, from the first card to the summary
function StudySession({
  api, deck, due, now, mode, onModeChange, onExit, onStudyMore, onSessionDone,
}: StudySessionProps) {
  const [state, dispatch] = useReducer(sessionReducer, { due, now: now() }, initSession);

  useEffect(() => {
    if (!state.finished) return;
    onSessionDone?.(true);
    return () => onSessionDone?.(false);
  }, [state.finished, onSessionDone]);

  // One review request per card shown. The ref holds the session state the request was sent from,
  // so a second click or key press from that same state does nothing. A flag isn't enough: it would
  // clear before React re-attaches the keydown listener, and the stale listener would rate the
  // answered card again.
  const sentFrom = useRef<typeof state | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const { current, revealed, answer } = state;

  const reveal = useCallback(() => dispatch({ type: 'reveal' }), []);
  const check = useCallback((typed: string) => {
    if (current) dispatch({ type: 'reveal', answer: { typed, ...checkTypedAnswer(current.back, typed) } });
  }, [current]);

  const rate = useCallback(async (rating: Rating) => {
    if (sentFrom.current === state || !current || !revealed) return;
    sentFrom.current = state;
    setSaving(true);
    setReviewError('');
    try {
      const card = await api.reviewCard(current.id, rating);
      dispatch({ type: 'answered', rating, card, now: now() });
    } catch (err) {
      const failure = toFailure(err);
      if (failure.code === 'conflict' || failure.code === 'not_found') {
        dispatch({ type: 'skipped', now: now() });
      } else {
        // Nothing was saved, so the same card can be rated again.
        sentFrom.current = null;
        // The API client signs out on a 401
        if (failure.code !== 'unauthorized') setReviewError(failure.message);
      }
    } finally {
      setSaving(false);
    }
  }, [api, now, state, current, revealed]);

  // Space reveals (in flashcard mode only), and 1-4 rate once the answer is showing. In typed mode,
  // Enter checks, and then Enter on the focused suggested button accepts it; the browser does both.
  // A layout effect, so the listener is attached by the time the card shows.
  useLayoutEffect(() => {
    if (state.finished) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isTyping(event.target)) return;
      if (event.key === ' ') {
        // A focused button handles Space itself, so doing it here as well would act twice
        if (event.target instanceof HTMLButtonElement || revealed || mode === 'typed') return;
        event.preventDefault();
        reveal();
        return;
      }
      // Digits are taken even from a focused button, which does nothing with them.
      const index = ['1', '2', '3', '4'].indexOf(event.key);
      if (index !== -1 && revealed) {
        event.preventDefault();
        void rate(RATINGS[index]);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.finished, revealed, mode, reveal, rate]);

  if (state.finished) {
    return <main className="page study-session">
      <p className="eyebrow">{deck.name}</p>
      <SessionSummary counts={state.counts} nextLearningDue={state.nextLearningDue} now={now()}
        onStudyMore={onStudyMore} onExit={onExit} />
    </main>;
  }

  if (!current) return null; // an unfinished session always has a card showing

  const left = state.main.length + state.learning.length + 1; // the main and learning queues, plus the card showing
  // Switching modes redraws a card that isn't revealed yet. Once it is, the answer (and any
  // suggestion) stays, and the new mode starts with the next card.
  const typing = !revealed && mode === 'typed';
  let hint = 'Press Space to show the answer';
  if (answer) hint = 'Press Enter to accept the suggestion, or 1–4 to choose';
  else if (revealed) hint = 'Press 1–4 to rate';
  else if (typing) hint = 'Press Enter to check';
  return <main className="page study-session">
    <div className="study-heading">
      <div>
        <p className="eyebrow">Study</p>
        <h1>{deck.name}</h1>
      </div>
      <div className="study-heading-side">
        <StudyModeToggle mode={mode} onChange={onModeChange} />
        <p className="study-left">{plural(left, 'card')} left</p>
      </div>
    </div>

    <StudyCard card={current} revealed={revealed} />

    <div className="study-actions">
      {(typing || answer) && <TypedAnswer key={current.id} answer={answer} disabled={saving}
        onSubmit={check} />}
      {revealed && <RatingButtons intervals={current.intervals} disabled={saving} onRate={rate}
        suggested={answer?.suggestedRating} />}
      {!revealed && !typing
        && <button type="button" className="button primary study-reveal" onClick={reveal}>Show answer</button>}
      {reviewError && <p className="error-message" role="alert">{reviewError}</p>}
      <p className="study-hint">{hint}</p>
    </div>

    <button type="button" className="text-button study-exit" onClick={onExit}>
      <span aria-hidden="true">← </span>Back to deck
    </button>
  </main>;
}
