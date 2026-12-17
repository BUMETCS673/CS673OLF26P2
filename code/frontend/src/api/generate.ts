import { ApiError } from './client';
import { followJob, pollJob, runJob } from './jobs';
import { pathId as id, type Id, type Request } from './request';
import type { Accepted, Generation, IndexedGeneration } from './types';

// A batch comes from a prompt, or from an uploaded material narrowed to a topic
export type GenerateBody =
  | { mode: 'prompt'; count: number; prompt: string }
  | { mode: 'file'; count: number; document_id: number; topic: string };

// Accepting and rejecting refer to a card's position in the batch
const withIndexes = (generation: Generation): IndexedGeneration => ({
  ...generation,
  cards: generation.candidates.map((card, index) => ({ ...card, index })),
});

// `follow` and `poll` can be replaced in tests, as in runJob
export function createGenerateApi(request: Request, follow = followJob, poll = pollJob) {
  const getGeneration = async (generationId: Id) =>
    withIndexes(await request<Generation>(`/api/generations/${id(generationId)}`));
  const decide = <T>(generationId: Id, action: 'accept' | 'reject', indexes: number[]) =>
    request<T>(`/api/generations/${id(generationId)}/${action}`, { method: 'POST', body: { indexes } });

  return {
    // Writing runs as a background job, so this waits for it and then reads the batch
    generate: async (deckId: Id, body: GenerateBody) => {
      const finished = await runJob(request, `/api/decks/${id(deckId)}/generate`, body, follow, poll);
      const generationId = finished.result?.generation_id;
      if (typeof generationId !== 'number') throw new ApiError(0, 'job_failed', 'The batch finished without its cards.');
      return getGeneration(generationId);
    },
    getGeneration,
    suggestTopics: (deckId: Id) =>
      request<{ topics: string[] }>(`/api/decks/${id(deckId)}/suggestions`, { method: 'POST' }),
    acceptCards: async (generationId: Id, indexes: number[]) => {
      const accepted = await decide<Accepted>(generationId, 'accept', indexes);
      return { ...accepted, generation: withIndexes(accepted.generation) };
    },
    rejectCards: async (generationId: Id, indexes: number[]) =>
      withIndexes(await decide<Generation>(generationId, 'reject', indexes)),
  };
}

export type GenerateApi = ReturnType<typeof createGenerateApi>;
