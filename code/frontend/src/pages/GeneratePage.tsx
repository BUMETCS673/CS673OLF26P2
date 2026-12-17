import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { createDecksApi, type DecksApi } from '../api/decks';
import { createGenerateApi, type GenerateApi, type GenerateBody } from '../api/generate';
import { createMaterialsApi, type MaterialsApi } from '../api/materials';
import type { IndexedGeneration } from '../api/types';
import { useApi } from '../api/useApi';
import DeckLoadError from '../components/DeckLoadError';
import CandidateList from '../components/generate/CandidateList';
import GenerateForm from '../components/generate/GenerateForm';
import { useLoad } from '../hooks/useLoad';
import { useRequest } from '../hooks/useRequest';
import '../generate.css';

type Api = Pick<DecksApi, 'getDeck'> & GenerateApi & MaterialsApi;

// The wrapper reads the route and the hooks, so a test can render GenerateView with a fake `api`
export default function GeneratePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const decksApi = useApi(createDecksApi);
  const generateApi = useApi(createGenerateApi);
  const materialsApi = useApi(createMaterialsApi);
  // The clients are memoized on the session, so this only changes when the session does
  const api = useMemo(
    () => ({ getDeck: decksApi.getDeck, ...generateApi, ...materialsApi }),
    [decksApi, generateApi, materialsApi],
  );
  // key={id}: a different deck mounts a fresh view
  return <div className="generate">
    <GenerateView key={id} api={api} deckId={id} onExit={() => navigate(`/decks/${id}`)} />
  </div>;
}

interface GenerateViewProps {
  api: Api;
  deckId: string;
  onExit: () => void; // back to the deck page
}

// Loads the deck, then shows the form until a batch arrives, and the review list after. Never both.
// Every request goes one at a time, since each generate spends real quota.
export function GenerateView({ api, deckId, onExit }: GenerateViewProps) {
  // Try again and Generate more both reload the deck
  const load = useCallback(() => api.getDeck(deckId), [api, deckId]);
  const { data: deck, error: loadError, loading, reload } = useLoad(load);
  const [generation, setGeneration] = useState<IndexedGeneration | null>(null);
  const { busy, error, setError, run } = useRequest();

  const generate = (body: GenerateBody) => run(async () => setGeneration(await api.generate(deckId, body)));
  // Accepting and rejecting are safe to repeat, since the server skips decided cards
  const accept = (indexes: number[]) => run(async () => {
    if (generation) setGeneration((await api.acceptCards(generation.id, indexes)).generation);
  });
  const reject = (indexes: number[]) => run(async () => {
    if (generation) setGeneration(await api.rejectCards(generation.id, indexes));
  });

  // Back to the form, with the deck loaded again so it includes what was accepted
  const generateMore = () => {
    setGeneration(null);
    setError(null);
    reload();
  };

  if (loading) {
    return <main className="page">
      <p className="page-status" role="status">Loading…</p>
    </main>;
  }

  if (!deck) {
    return <DeckLoadError title="Unable to generate cards" error={loadError} onRetry={reload} onExit={onExit} />;
  }

  return <main className="page generate-page">
    <button type="button" className="text-button generate-back" onClick={onExit}>
      <span aria-hidden="true">← </span>Back to deck
    </button>
    <div className="page-heading">
      <div>
        <p className="eyebrow">Generate with AI</p>
        <h1>{deck.name}</h1>
      </div>
    </div>

    {generation
      ? <CandidateList generation={generation} busy={busy} error={error}
        onAccept={accept} onReject={reject} onGenerateMore={generateMore} onBackToDeck={onExit} />
      : <section className="form-panel generate-form-panel">
        <GenerateForm busy={busy} error={error} onGenerate={generate}
          onSuggest={() => api.suggestTopics(deckId)} materialsApi={api} />
      </section>}
  </main>;
}
