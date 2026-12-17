import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { createProblemCardsApi, type ProblemCardsApi } from '../api/problemCards';
import type { ProblemCardDecision, ProblemCardReview, Recommendation } from '../api/types';
import { useApi } from '../api/useApi';
import DeckLoadError from '../components/DeckLoadError';
import { useLoad } from '../hooks/useLoad';
import { useRequest } from '../hooks/useRequest';
import { plural } from '../plural';
import { useSuggestions } from '../suggestions/SuggestionsContext';
import '../generate.css';
import '../problemCards.css';

const KIND_LABELS: Record<string, string> = {
  rewrite: 'Rewrite this card',
  split: 'Split it into smaller cards',
  contrast: 'Add a card that tells them apart',
  prerequisite: 'Add a background card',
};

// These kinds remove the original card. The others keep it.
const REPLACING_KINDS = new Set(['rewrite', 'split']);
const REMOVE = 'remove';

type CardChoice = ProblemCardDecision['option']; // an option's index, REMOVE, or null to keep the card
type Choose = (cardId: number, choice: CardChoice) => void;
type Result = Awaited<ReturnType<ProblemCardsApi['submitDecisions']>>;

// The review page at /decks/:id/problem-cards. The view takes `api` as a prop, so tests can fake it.
export default function ProblemCardsReviewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const api = useApi(createProblemCardsApi);
  const { refresh } = useSuggestions();
  return <div className="generate">
    <ProblemCardsReviewView key={id} api={api} deckId={id} onExit={() => navigate(`/decks/${id}`)}
      onApplied={refresh} />
  </div>;
}

interface ProblemCardsReviewViewProps {
  api: Pick<ProblemCardsApi, 'getDeckReview' | 'submitDecisions'>;
  deckId: string;
  onExit: () => void; // back to the deck page
  onApplied?: () => void; // after the deck changes
}

// Shows the saved recommendations, then what changed. No AI runs on this page, and the deck changes
// only when the learner applies their choices.
export function ProblemCardsReviewView({ api, deckId, onExit, onApplied }: ProblemCardsReviewViewProps) {
  const load = useCallback(() => api.getDeckReview(deckId), [api, deckId]);
  const { data, error: loadError, loading, reload } = useLoad(load);

  const [choices, setChoices] = useState<Record<number, CardChoice>>({}); // a missing card keeps it
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const { busy, error, run } = useRequest();

  const submit = (review: ProblemCardReview) => {
    setConfirming(false);
    const decisions = review.recommendations.map((item) => ({
      card_id: item.card_id,
      option: choices[item.card_id] ?? null,
    }));
    void run(async () => {
      setResult(await api.submitDecisions(review.id, decisions));
      onApplied?.();
    });
  };

  const apply = (review: ProblemCardReview) => {
    if (Object.values(choices).includes(REMOVE)) setConfirming(true);
    else submit(review);
  };

  const choose: Choose = (cardId, choice) => {
    setChoices((current) => ({ ...current, [cardId]: choice }));
    setConfirming(false);
  };

  if (loading) {
    return <main className="page">
      <p className="page-status" role="status">Loading…</p>
    </main>;
  }

  if (!data) {
    return <DeckLoadError title="Unable to review cards" error={loadError} onRetry={reload} onExit={onExit} />;
  }

  const { review } = data;
  return <main className="page generate-page">
    <button type="button" className="text-button generate-back" onClick={onExit}>
      <span aria-hidden="true">← </span>Back to deck
    </button>
    <div className="page-heading">
      <div>
        <p className="eyebrow">Card review</p>
        <h1>Cards you keep forgetting</h1>
      </div>
    </div>

    {error && <p className="error-message" role="alert">{error.message}</p>}

    {result
      ? <Summary result={result} onExit={onExit} />
      : review
        ? <Recommendations review={review} choices={choices} busy={busy} confirming={confirming}
          onChoose={choose} onApply={() => apply(review)} onConfirm={() => submit(review)}
          onCancel={() => setConfirming(false)} />
        : <section className="panel problem-cards-section">
          <p>There are no suggestions for this deck right now.</p>
          <button type="button" className="button secondary" onClick={onExit}>Back to deck</button>
        </section>}
  </main>;
}

interface RecommendationsProps {
  review: ProblemCardReview;
  choices: Record<number, CardChoice>;
  busy: boolean;
  confirming: boolean;
  onChoose: Choose;
  onApply: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

function Recommendations({
  review, choices, busy, confirming, onChoose, onApply, onConfirm, onCancel,
}: RecommendationsProps) {
  return <section className="problem-cards-section">
    {review.shared_cause && <p className="panel problem-cards-cause">{review.shared_cause}</p>}
    {review.verification === 'skipped'
      && <p className="candidate-note">The accuracy check didn't run on these suggestions, so read them closely.</p>}
    <p className="candidate-note">
      Nothing changes until you apply. AI can make mistakes, so check each suggestion.
    </p>
    {review.recommendations.map((item) => <fieldset key={item.card_id} className="panel problem-cards-card">
      <legend className="candidate-front">{item.front}</legend>
      <div className="problem-cards-card-meta">
        <span className="muted">Answer: {item.back}</span>
        <span className="muted">Forgotten {item.lapses} times</span>
      </div>
      {item.options.map((option, index) => <Choice key={option.kind} card={item} value={index}
        checked={choices[item.card_id] === index} busy={busy} onChoose={onChoose}>
        <strong>{KIND_LABELS[option.kind]}</strong>
        <span className="muted">{option.reason}</span>
        <ul className="problem-cards-new-cards">
          {option.cards.map((card) => <li key={card.front}>New: {card.front} → {card.back}</li>)}
        </ul>
        <span className="muted">
          {REPLACING_KINDS.has(option.kind)
            ? 'This replaces your card and starts over.'
            : 'Your card stays. New cards are added.'}
        </span>
      </Choice>)}
      <Choice card={item} value={REMOVE} checked={choices[item.card_id] === REMOVE} busy={busy}
        onChoose={onChoose}>
        <strong>Remove this card</strong>
        <span className="muted">Deletes the card and its review history.</span>
      </Choice>
      <Choice card={item} value={null} checked={(choices[item.card_id] ?? null) === null} busy={busy}
        onChoose={onChoose}>
        <strong>Keep it as it is</strong>
        <span className="muted">Same schedule. It comes back here after 2 more lapses.</span>
      </Choice>
    </fieldset>)}
    {confirming
      ? <div className="panel problem-cards-confirm" role="alert">
        <p><strong>Delete the cards you marked Remove?</strong> Their review history goes too.</p>
        <div className="problem-cards-notice-actions">
          <button type="button" className="button danger" disabled={busy} onClick={onConfirm}>Delete and apply</button>
          <button type="button" className="button secondary" onClick={onCancel}>Go back</button>
        </div>
      </div>
      : <button type="button" className="button primary problem-cards-action" disabled={busy} onClick={onApply}>
        {busy ? 'Applying…' : 'Apply my choices'}
      </button>}
  </section>;
}

interface ChoiceProps {
  card: Recommendation;
  value: CardChoice;
  checked: boolean;
  busy: boolean;
  onChoose: Choose;
  children: ReactNode;
}

function Choice({ card, value, checked, busy, onChoose, children }: ChoiceProps) {
  return <label className="problem-cards-option">
    <input type="radio" name={`card-${card.card_id}`} disabled={busy} checked={checked}
      onChange={() => onChoose(card.card_id, value)} />
    <span className="problem-cards-option-text">{children}</span>
  </label>;
}

function Summary({ result, onExit }: { result: Result; onExit: () => void }) {
  const kinds = (result.review.decisions ?? []).map((item) => item.kind);
  const removed = kinds.filter((kind) => kind === REMOVE).length;
  const kept = kinds.filter((kind) => kind === null).length;
  const improved = kinds.length - removed - kept;
  return <section className="panel problem-cards-section" role="status">
    <p>{plural(improved, 'card')} improved, {removed} removed, {kept} kept.</p>
    {result.cards.length > 0 && <p>{plural(result.cards.length, 'new card')} added to your deck.</p>}
    {improved === 0 && removed === 0 && <p className="muted">No new suggestions for this deck for 7 days.</p>}
    <button type="button" className="button secondary" onClick={onExit}>Back to deck</button>
  </section>;
}
