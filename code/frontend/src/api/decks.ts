import { pathId as id, type Id, type Request } from './request';
import type { Card, Deck } from './types';

interface DeckFields {
  name?: string;
  description?: string | null;
}

interface CardFields {
  front?: string;
  back?: string;
}

export function createDecksApi(request: Request) {
  const deck = (deckId: Id) => `/api/decks/${id(deckId)}`;
  const card = (cardId: Id) => `/api/cards/${id(cardId)}`;

  return {
    listDecks: () => request<Deck[]>('/api/decks'),
    createDeck: (body: DeckFields) => request<Deck>('/api/decks', { method: 'POST', body }),
    getDeck: (deckId: Id) => request<Deck>(deck(deckId)),
    updateDeck: (deckId: Id, body: DeckFields) => request<Deck>(deck(deckId), { method: 'PATCH', body }),
    deleteDeck: (deckId: Id) => request<null>(deck(deckId), { method: 'DELETE' }),
    listCards: (deckId: Id) => request<Card[]>(`${deck(deckId)}/cards`),
    createCard: (deckId: Id, body: CardFields) => request<Card>(`${deck(deckId)}/cards`, { method: 'POST', body }),
    updateCard: (cardId: Id, body: CardFields) => request<Card>(card(cardId), { method: 'PATCH', body }),
    deleteCard: (cardId: Id) => request<null>(card(cardId), { method: 'DELETE' }),
    reportCard: (cardId: Id) => request<null>(`${card(cardId)}/report`, { method: 'POST' }),
  };
}

export type DecksApi = ReturnType<typeof createDecksApi>;
