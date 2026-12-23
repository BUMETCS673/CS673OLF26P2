import { followJob, pollJob, runJob } from './jobs';
import { pathId as id, type Id, type Request } from './request';
import type { TutorView } from './types';

// The deck tutor's endpoints. `follow` and `poll` can be replaced in tests, as in runJob
export function createTutorApi(request: Request, follow = followJob, poll = pollJob) {
  const path = (deckId: Id) => `/api/decks/${id(deckId)}/tutor`;
  const getTutor = (deckId: Id) => request<TutorView>(path(deckId));

  return {
    getTutor,
    // The turn runs as a background job, so this waits for it and then reads the chat
    sendMessage: async (deckId: Id, text: string) => {
      await runJob(request, `${path(deckId)}/messages`, { text }, follow, poll);
      return getTutor(deckId);
    },
    decideProposal: (deckId: Id, proposalId: string, accept: boolean) =>
      request<TutorView>(`${path(deckId)}/proposal`, { method: 'POST', body: { proposal_id: proposalId, accept } }),
    resetTutor: (deckId: Id) => request<null>(path(deckId), { method: 'DELETE' }),
  };
}

export type TutorApi = ReturnType<typeof createTutorApi>;
