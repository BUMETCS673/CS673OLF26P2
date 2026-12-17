import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createDecksApi } from '../src/api/decks';

test('all nine operations use the agreed API paths, methods and bodies', async () => {
  const calls = [];
  const api = createDecksApi(async (...args) => { calls.push(args); });
  await api.listDecks();
  await api.createDeck({ name: 'Spanish' });
  await api.getDeck(3);
  await api.updateDeck(3, { description: 'Vocabulary' });
  await api.deleteDeck(3);
  await api.listCards(3);
  await api.createCard(3, { front: 'hola', back: 'hello' });
  await api.updateCard(9, { back: 'hi' });
  await api.deleteCard(9);
  assert.deepEqual(calls, [
    ['/api/decks'],
    ['/api/decks', { method: 'POST', body: { name: 'Spanish' } }],
    ['/api/decks/3'],
    ['/api/decks/3', { method: 'PATCH', body: { description: 'Vocabulary' } }],
    ['/api/decks/3', { method: 'DELETE' }],
    ['/api/decks/3/cards'],
    ['/api/decks/3/cards', { method: 'POST', body: { front: 'hola', back: 'hello' } }],
    ['/api/cards/9', { method: 'PATCH', body: { back: 'hi' } }],
    ['/api/cards/9', { method: 'DELETE' }],
  ]);
});

test('API adapter preserves server errors and empty delete responses', async () => {
  const expired = Object.assign(new Error('Authentication required.'), { code: 'unauthorized' });
  const api = createDecksApi(async () => { throw expired; });
  await assert.rejects(api.listDecks(), (error) => error === expired);
  assert.equal(await createDecksApi(async () => undefined).deleteCard(1), undefined);
});
