import { pathId as id, type Id, type Request } from './request';
import type { Card, ProblemCardDecision, ProblemCardReview, ProblemCardSummary } from './types';

export function createProblemCardsApi(request: Request) {
  return {
    getSuggestions: () => request<ProblemCardSummary>('/api/problem-cards'),
    getDeckReview: (deckId: Id) =>
      request<{ review: ProblemCardReview | null }>(`/api/decks/${id(deckId)}/problem-card-review`),
    submitDecisions: (reviewId: Id, decisions: ProblemCardDecision[]) =>
      request<{ review: ProblemCardReview; cards: Card[] }>(
        `/api/problem-card-reviews/${id(reviewId)}/decisions`,
        { method: 'POST', body: { decisions } },
      ),
  };
}

export type ProblemCardsApi = ReturnType<typeof createProblemCardsApi>;
