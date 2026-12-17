import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createDecksApi } from '../src/api/decks';
import { createAuthenticatedApi, requestApi } from '../src/api/request';
import { json, mockFetch, sentJson } from './fakes';

const decksApi = createDecksApi(requestApi);

// Each test replaces fetch with a spy; put the real one back afterwards.
afterEach(() => { vi.restoreAllMocks(); });

test('WS4 calls WS3 client with one /api prefix, cookies, JSON and empty deletes', async () => {
  const calls = mockFetch((_url, init) =>
    init?.method === 'DELETE' ? new Response(null, { status: 204 }) : json({ id: 3 }));
  await decksApi.listDecks();
  await decksApi.createDeck({ name: 'Spanish' });
  await decksApi.getDeck(3);
  await decksApi.updateDeck(3, { name: 'Spanish 101' });
  assert.equal(await decksApi.deleteDeck(3), null);
  await decksApi.listCards(3);
  await decksApi.createCard(3, { front: 'hola', back: 'hello' });
  await decksApi.updateCard(9, { back: 'hi' });
  assert.equal(await decksApi.deleteCard(9), null);
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    ['/api/decks', 'GET'], ['/api/decks', 'POST'], ['/api/decks/3', 'GET'],
    ['/api/decks/3', 'PATCH'], ['/api/decks/3', 'DELETE'],
    ['/api/decks/3/cards', 'GET'], ['/api/decks/3/cards', 'POST'],
    ['/api/cards/9', 'PATCH'], ['/api/cards/9', 'DELETE'],
  ]);
  assert.ok(calls.every((call) => call.credentials === 'include'));
  assert.equal(calls[1].headers?.['Content-Type'], 'application/json');
  assert.deepEqual(sentJson(calls[1]), { name: 'Spanish' });
  assert.deepEqual(sentJson(calls[6]), { front: 'hola', back: 'hello' });
});

test('WS3 validation and auth errors reach WS4 unchanged', async () => {
  mockFetch(() => new Response(JSON.stringify({
    error: { code: 'validation_error', message: 'name is required', field: 'name' },
  }), { status: 422 }));
  await assert.rejects(decksApi.createDeck({ name: '' }), {
    status: 422, code: 'validation_error', field: 'name', message: 'name is required',
  });
  mockFetch(() => new Response(JSON.stringify({
    error: { code: 'unauthorized', message: 'Authentication required.' },
  }), { status: 401 }));
  await assert.rejects(decksApi.listDecks(), { status: 401, code: 'unauthorized' });
});

test('expired sessions notify auth and reject all nine deck/card operations', async () => {
  let expirations = 0;
  const api = createAuthenticatedApi(createDecksApi, () => { expirations += 1; });
  mockFetch(() => new Response(JSON.stringify({
    error: { code: 'unauthorized', message: 'Authentication required.' },
  }), { status: 401 }));
  const operations = [
    () => api.listDecks(), () => api.createDeck({ name: 'Spanish' }),
    () => api.getDeck(3), () => api.updateDeck(3, { name: 'New name' }),
    () => api.deleteDeck(3), () => api.listCards(3),
    () => api.createCard(3, { front: 'hola', back: 'hello' }),
    () => api.updateCard(9, { back: 'hi' }), () => api.deleteCard(9),
  ];
  for (const [index, operation] of operations.entries()) {
    await assert.rejects(operation(), { status: 401, code: 'unauthorized' });
    assert.equal(expirations, index + 1);
  }
  // A proxy's 401 may not include the backend's JSON error code.
  mockFetch(() => new Response('', { status: 401 }));
  await assert.rejects(api.listDecks(), { status: 401 });
  assert.equal(expirations, 10);
});

test('ordinary failures and successful requests preserve the signed-in session', async () => {
  let expirations = 0;
  const api = createAuthenticatedApi(createDecksApi, () => { expirations += 1; });
  mockFetch(() => new Response('[]', { status: 200 }));
  assert.deepEqual(await api.listDecks(), []);
  mockFetch(() => new Response(null, { status: 204 }));
  assert.equal(await api.deleteCard(9), null);
  for (const [status, code] of ([[422, 'validation_error'], [404, 'not_found'], [500, 'internal_error']] as const)) {
    mockFetch(() => new Response(JSON.stringify({
      error: { code, message: 'Request failed' },
    }), { status }));
    await assert.rejects(api.createDeck({ name: 'Spanish' }), { status, code });
  }
  mockFetch(() => { throw new Error('Offline'); });
  await assert.rejects(api.listDecks(), { code: 'network_error' });
  assert.equal(expirations, 0);
});
