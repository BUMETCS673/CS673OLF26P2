import { pathId as id, type Id, type Request } from './request';
import type { DueCards, Rating, StudyCard } from './types';

export function createStudyApi(request: Request) {
  return {
    getDueCards: (deckId: Id) => request<DueCards>(`/api/decks/${id(deckId)}/due`),
    reviewCard: (cardId: Id, rating: Rating) =>
      request<StudyCard>(`/api/cards/${id(cardId)}/review`, { method: 'POST', body: { rating } }),
  };
}

export type StudyApi = ReturnType<typeof createStudyApi>;
