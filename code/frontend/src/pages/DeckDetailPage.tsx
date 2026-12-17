import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { createDecksApi, type DecksApi } from '../api/decks';
import type { Card, Deck, DueCounts } from '../api/types';
import { useApi } from '../api/useApi';
import CardForm from '../components/CardForm';
import CardRow from '../components/CardRow';
import ProblemCardsBanner from '../components/ProblemCardsBanner';
import { deckLoadMessage } from '../components/deckLoadMessage';
import { useLoad } from '../hooks/useLoad';
import { plural } from '../plural';
import { describeDueCounts } from '../study/describeSchedule';

// key={id}: a different deck remounts the view rather than loading again in place
export default function DeckDetailPage() {
  const { id = '' } = useParams();
  return <div className="ws4"><RoutedDeckDetail key={id} id={id} /></div>;
}

function RoutedDeckDetail({ id }: { id: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const decksApi = useApi(createDecksApi);
  // The flag from creating a deck is read once, so Back and Forward don't replay first-card setup
  const state = location.state as { startAdding?: boolean } | null; // router state is untyped
  const [startAdding] = useState(Boolean(state?.startAdding));
  useEffect(() => {
    if (state?.startAdding) {
      void navigate(`${location.pathname}${location.search}${location.hash}`,
        { replace: true, state: { ...state, startAdding: false } });
    }
  }, [location, state, navigate]);
  return <DeckDetailView api={decksApi} deckId={id} startAdding={startAdding}
    onBack={() => navigate('/decks')} onStudy={() => navigate(`/decks/${id}/study`)}
    onGenerate={() => navigate(`/decks/${id}/generate`)}
    onReviewProblemCards={() => navigate(`/decks/${id}/problem-cards`)}
    onAskTutor={() => navigate(`/decks/${id}/tutor`)} />;
}

interface Loaded {
  deck: Deck;
  cards: Card[];
  now: number; // read once per load, for every CardRow
}

interface DeckDetailViewProps {
  api: Omit<DecksApi, 'listDecks' | 'createDeck' | 'updateDeck' | 'deleteDeck'>;
  deckId: string;
  onBack: () => void;
  onStudy: () => void;
  onGenerate: () => void;
  onReviewProblemCards: () => void;
  onAskTutor?: () => void;
  startAdding?: boolean; // open on the add-card form, right after creating the deck
}

export function DeckDetailView({
  api, deckId, onBack, onStudy, onGenerate, onReviewProblemCards, onAskTutor, startAdding = false,
}: DeckDetailViewProps) {
  const load = useCallback(
    () => Promise.all([api.getDeck(deckId), api.listCards(deckId)])
      .then(([deck, cards]): Loaded => ({ deck, cards, now: Date.now() })),
    [api, deckId],
  );
  const { data, error: loadError, loading, reload, setData } = useLoad(load);
  const [adding, setAdding] = useState(startAdding);
  const [notice, setNotice] = useState('');

  const setCards = (update: (cards: Card[]) => Card[]) =>
    setData((current) => ({ ...current, cards: update(current.cards) }));

  // due_counts depend on the cards, so the deck is fetched again after adding or deleting one.
  // If that fails, the old counts stay.
  function refreshDeck() {
    void api.getDeck(deckId)
      .then((deck) => setData((current) => ({ ...current, deck })))
      .catch(() => undefined);
  }

  if (loading) return <main className="ws4-page"><BackLink onBack={onBack} />
    <div className="state-panel" role="status">Loading your cards…</div></main>;

  if (!data) return <main className="ws4-page"><BackLink onBack={onBack} />
    <div className="state-panel"><h1>Unable to open deck</h1><p className="error-message" role="alert">{deckLoadMessage(loadError)}</p>
      <button className="button secondary" onClick={reload}>Try again</button></div></main>;

  const { deck, cards, now } = data;
  const dueSummary = describeDueCounts(deck.due_counts);

  return <main className="ws4-page">
    <BackLink onBack={onBack} />
    <p className="sr-only" role="status">{notice}</p>
    <div className="page-heading"><div><p className="eyebrow">Your deck · {plural(cards.length, 'card')}</p>
      <h1>{deck.name}</h1>{dueSummary && <span className="badge badge-gold due-summary">{dueSummary}</span>}
      {deck.description && <p className="subtitle deck-detail-description">{deck.description}</p>}</div>
      <div className="page-actions">
        {!adding && <button className="button secondary" onClick={() => { setNotice(''); setAdding(true); }}>+ Add card</button>}
        <button className="button secondary" onClick={onGenerate}>Generate with AI</button>
        {onAskTutor && <button className="button secondary" onClick={onAskTutor}>Ask tutor</button>}
        {cards.length > 0 && <button className="button primary" onClick={onStudy}>{studyLabel(deck.due_counts)}</button>}</div></div>
    <ProblemCardsBanner deckId={deckId} onReview={onReviewProblemCards} />
    {adding && <section className="card-composer" aria-labelledby="add-card-heading">
      <div className="composer-heading"><div><p className="eyebrow">{cards.length === 0 ? 'Your first flashcard' : 'One more idea'}</p>
        <h2 id="add-card-heading">{cards.length === 0 ? 'What do you want to remember?' : 'Add to your collection'}</h2></div>
        <span className="composer-count">{cards.length} saved</span></div>
      <CardForm cancelLabel={startAdding ? 'Finish for now' : 'Cancel'}
        onCancel={startAdding ? onBack : () => setAdding(false)} onSave={async (body) => {
        const card = await api.createCard(deck.id, body);
        setCards((items) => [...items, card]);
        refreshDeck();
        setNotice(startAdding ? 'Card saved. Add another or finish for now.' : 'Card saved. Add another or cancel to return to your cards.');
      }} />
      <p className="composer-note">{notice || 'Your deck is saved. Cards are optional—you can add them anytime.'}</p>
    </section>}
    {cards.length > 0 && <div className="section-heading"><h2>Cards <span className="count-badge">{cards.length}</span></h2><span className="muted">Make each idea memorable.</span></div>}
    {cards.length === 0 ? !adding && <section className="empty-state empty-deck">
      <h2>This deck is empty</h2><p>Use “+ Add card” above to add a question and answer whenever you’re ready.</p>
    </section> : <ul className="card-list">{cards.map((card, index) => <CardRow key={card.id} card={card} index={index} now={now}
      onSave={async (id, body) => {
        const updated = await api.updateCard(id, body);
        setCards((items) => items.map((item) => item.id === id ? updated : item)); setNotice('Card updated.');
      }} onReport={(id) => api.reportCard(id)} onDelete={async (id) => {
        await api.deleteCard(id); setCards((items) => items.filter((item) => item.id !== id)); refreshDeck();
        setNotice('Card deleted.');
      }} />)}</ul>}
  </main>;
}

function BackLink({ onBack }: { onBack: () => void }) {
  return <button className="text-button back-link" onClick={onBack}>← All decks</button>;
}

// "Study now · 9", the number being every card waiting
function studyLabel(dueCounts: DueCounts) {
  return `Study now · ${dueCounts.learning + dueCounts.review + dueCounts.new}`;
}
