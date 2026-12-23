import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { createDecksApi, type DecksApi } from '../api/decks';
import { toFailure } from '../api/client';
import type { Deck } from '../api/types';
import { useApi } from '../api/useApi';
import ConfirmPanel from '../components/ConfirmPanel';
import DeckForm from '../components/DeckForm';
import SuggestionsCard from '../components/SuggestionsCard';
import { useLoad } from '../hooks/useLoad';
import { useRequest } from '../hooks/useRequest';
import { plural } from '../plural';
import { describeDueCounts } from '../study/describeSchedule';

type OpenDeck = (id: number) => void;

export default function DeckListPage() {
  const navigate = useNavigate();
  const decksApi = useApi(createDecksApi);
  return <div className="ws4"><DeckListView api={decksApi}
    onOpenDeck={(id) => navigate(`/decks/${id}`)}
    onStudyDeck={(id) => navigate(`/decks/${id}/study`)}
    onDeckCreated={(id) => navigate(`/decks/${id}`, { state: { startAdding: true } })}
    onReviewSuggestions={(id) => navigate(`/decks/${id}/problem-cards`)} />
  </div>;
}

interface DeckListViewProps {
  api: Pick<DecksApi, 'listDecks' | 'createDeck' | 'updateDeck' | 'deleteDeck'>;
  onOpenDeck: OpenDeck;
  onStudyDeck: OpenDeck;
  onDeckCreated?: OpenDeck; // opens the new deck by default
  onReviewSuggestions: OpenDeck;
}

export function DeckListView({
  api, onOpenDeck, onStudyDeck, onDeckCreated = onOpenDeck, onReviewSuggestions,
}: DeckListViewProps) {
  const load = useCallback(() => api.listDecks(), [api]);
  const { data, error: loadError, loading, reload, setData: setDecks } = useLoad(load);
  const decks = data ?? [];
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const { busy, error: deleteError, setError: setDeleteError, run } = useRequest();

  const remove = (deck: Deck) => run(async () => {
    await api.deleteDeck(deck.id);
    setDecks((items) => items.filter((item) => item.id !== deck.id));
    setDeleting(null);
    setNotice(`“${deck.name}” deleted.`);
  });

  const confirmDelete = (deckId: number | null) => {
    setDeleting(deckId);
    setDeleteError(null);
  };

  return <main className="ws4-page">
    <div className="page-heading">
      <div><p className="eyebrow">Your learning library</p><h1>My decks</h1>
        <p className="subtitle">A little practice starts with a good collection.</p></div>
      {!creating && !loading && !loadError && decks.length > 0 && <button className="button primary" onClick={() => { setCreating(true); setEditing(null); }}>+ New deck</button>}
    </div>
    <p className="sr-only" role="status">{notice}</p>
    <SuggestionsCard onReview={onReviewSuggestions} />
    {creating && <section className="form-panel deck-setup" aria-labelledby="new-deck-heading">
      <p className="eyebrow">Start a collection</p>
      <h2 id="new-deck-heading">Create a deck</h2>
      <p className="muted">Give it a name, then add your first cards. You can also leave it empty for now.</p>
      <DeckForm onCancel={() => setCreating(false)} onSave={async (body) => {
        const deck = await api.createDeck(body);
        setDecks((items) => [...items, deck]); setCreating(false); setNotice(`“${deck.name}” created.`);
        onDeckCreated(deck.id);
      }} />
    </section>}
    {loading ? <div className="state-panel" role="status">Loading your decks…</div>
      : loadError ? <div className="state-panel"><p role="alert" className="error-message">{toFailure(loadError).message}</p>
        <button className="button secondary" onClick={reload}>Try again</button></div>
      : decks.length === 0 ? !creating && <section className="empty-state"><div className="empty-icon" aria-hidden="true">▤</div>
        <h2>Your first deck starts here</h2><p>Give a topic a home, then add the things you want to remember.</p>
        <button className="button primary" onClick={() => setCreating(true)}>Create your first deck</button>
      </section> : <>
        <div className="section-heading"><h2>All decks <span className="count-badge">{decks.length}</span></h2>
          <span className="muted">{decks.reduce((total, deck) => total + deck.card_count, 0)} cards in your library</span></div>
        <ul className="deck-grid">{decks.map((deck) => <li className="deck-tile" key={deck.id}>
          {editing === deck.id ? <><h2>Edit deck</h2><DeckForm initialValue={deck} onCancel={() => setEditing(null)} onSave={async (body) => {
            const updated = await api.updateDeck(deck.id, body);
            setDecks((items) => items.map((item) => item.id === deck.id ? updated : item));
            setEditing(null); setNotice('Deck updated.');
          }} /></> : <DeckTile deck={deck} busy={busy} deleting={deleting === deck.id}
            onOpen={() => onOpenDeck(deck.id)} onStudy={() => onStudyDeck(deck.id)}
            onEdit={() => { setEditing(deck.id); setCreating(false); }} onDelete={() => confirmDelete(deck.id)}>
            {deleting === deck.id && <>
              <ConfirmPanel label={`Confirm deleting ${deck.name}`} confirmLabel="Delete deck" busyLabel="Deleting…"
                cancelLabel="Keep deck" busy={busy} onConfirm={() => remove(deck)} onCancel={() => confirmDelete(null)}>
                Delete “{deck.name}” and all {plural(deck.card_count, 'card')}? This cannot be undone.
              </ConfirmPanel>
              {deleteError && <p role="alert" className="error-message">{deleteError.message}</p>}
            </>}
          </DeckTile>}
        </li>)}</ul>
      </>}
  </main>;
}

interface DeckTileProps {
  deck: Deck;
  busy: boolean;
  deleting: boolean;
  onOpen: () => void;
  onStudy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  children: ReactNode; // the delete confirmation, when open
}

function DeckTile({ deck, busy, deleting, onOpen, onStudy, onEdit, onDelete, children }: DeckTileProps) {
  const due = describeDueCounts(deck.due_counts);
  return <>
    <div className="deck-tile-top"><span className="deck-icon" aria-hidden="true">▤</span>
      <div className="deck-tile-badges">{due && <span className="badge badge-gold">{due}</span>}
        <span className="card-count">{plural(deck.card_count, 'card')}</span></div></div>
    <h2><button className="deck-title" onClick={onOpen}>{deck.name}</button></h2>
    <p className="deck-description">{deck.description || 'A fresh space for something worth remembering.'}</p>
    <div className="deck-footer"><div className="deck-footer-links"><button className="text-button open-deck" onClick={onOpen} aria-label={`Open ${deck.name}`}>Open deck <span aria-hidden="true">↗</span></button>
      <button className="text-button" onClick={onStudy} aria-label={`Study ${deck.name}`}>Study</button></div>
      <div className="row-actions"><button className="text-button" disabled={deleting} onClick={onEdit} aria-label={`Edit ${deck.name}`}>Edit</button>
        <button className="text-button danger" disabled={busy} onClick={onDelete} aria-label={`Delete ${deck.name}`}>Delete</button></div></div>
    {children}
  </>;
}
