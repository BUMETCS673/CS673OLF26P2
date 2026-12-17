// AI Utilization: ~100% of this file's code
// AI Tools Used: Claude Code (Claude Opus 5.5)
// AI-Assisted Activities:
//   Unit test creation
// Human role: plan approval, code review, and hands-on testing by Miles Cameron.

import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createGenerateApi, type GenerateBody } from '../src/api/generate';
import type { JobEvent } from '../src/api/types';

const CANDIDATES = {
  candidates: [
    { front: 'Q1', back: 'A1', status: 'pending' },
    { front: 'Q2', back: 'A2', status: 'accepted' },
  ],
};
// Every reply the adapter reads from, so one fake can answer all of its requests.
const SERVER_REPLY = { job_id: 5, ...CANDIDATES, generation: CANDIDATES };
const DONE: JobEvent = { status: 'done', result: { generation_id: 9 } };
const PROMPT: GenerateBody = { mode: 'prompt', count: 1, prompt: 'Cells' };

const replying = (reply: unknown) => vi.fn().mockResolvedValue(reply);

test('all three generate operations use the agreed API paths, methods and bodies', async () => {
  const request = replying(SERVER_REPLY);
  const api = createGenerateApi(request, replying(DONE));
  const body: GenerateBody = { mode: 'prompt', count: 10, prompt: 'The bones of the human hand' };

  await api.generate(3, body);
  await api.acceptCards(7, [0, 2]);
  await api.rejectCards(7, [1]);

  assert.deepEqual(request.mock.calls, [
    ['/api/decks/3/generate', { method: 'POST', body }],
    ['/api/generations/9'],
    ['/api/generations/7/accept', { method: 'POST', body: { indexes: [0, 2] } }],
    ['/api/generations/7/reject', { method: 'POST', body: { indexes: [1] } }],
  ]);
});

test('generate waits for the job, then gives its batch with each card numbered', async () => {
  const follow = replying(DONE);
  const api = createGenerateApi(replying(SERVER_REPLY), follow);

  const generation = await api.generate(3, PROMPT);

  assert.deepEqual(follow.mock.calls, [[5]]);
  assert.deepEqual(generation.cards, [
    { front: 'Q1', back: 'A1', status: 'pending', index: 0 },
    { front: 'Q2', back: 'A2', status: 'accepted', index: 1 },
  ]);
});

test('a failed job becomes an error that can name the field', async () => {
  const failed = replying({
    status: 'failed',
    error: "That file doesn't seem to cover this topic.",
    result: { field: 'topic' },
  });
  const api = createGenerateApi(replying(SERVER_REPLY), failed);

  await assert.rejects(api.generate(3, { mode: 'file', count: 1, document_id: 4, topic: 'Cells' }), {
    message: "That file doesn't seem to cover this topic.",
    field: 'topic',
    code: 'job_failed',
  });
});

test('generating polls the job when the event stream is unavailable', async () => {
  const blocked = vi.fn().mockRejectedValue(Object.assign(new Error('blocked'), { code: 'job_unavailable' }));
  const poll = replying(DONE);
  const api = createGenerateApi(replying(SERVER_REPLY), blocked, poll);

  const generation = await api.generate(3, PROMPT);

  assert.deepEqual(poll.mock.calls.map(([jobId]) => jobId), [5]);
  assert.equal(generation.cards.length, 2);
});

test('accepting numbers the cards of the generation it returns', async () => {
  const api = createGenerateApi(replying({ cards: [], generation: SERVER_REPLY }), replying(DONE));

  const accepted = await api.acceptCards(7, [0]);

  assert.equal(accepted.generation.cards[1].index, 1);
});

test('suggestTopics posts to the decks suggestions, with no body', async () => {
  const request = vi.fn();
  const api = createGenerateApi(request);

  await api.suggestTopics(3);

  assert.deepEqual(request.mock.calls, [['/api/decks/3/suggestions', { method: 'POST' }]]);
});

test('ids from the route are encoded into the path', async () => {
  const request = replying(SERVER_REPLY);
  const api = createGenerateApi(request, replying(DONE));

  await api.generate('3/../4', PROMPT);
  await api.acceptCards('7?x', [0]);

  assert.deepEqual(request.mock.calls.map(([path]) => path), [
    '/api/decks/3%2F..%2F4/generate',
    '/api/generations/9',
    '/api/generations/7%3Fx/accept',
  ]);
});

test('the generate adapter passes server errors through unchanged', async () => {
  const limited = Object.assign(new Error('You have reached the limit.'), { code: 'rate_limited' });
  const api = createGenerateApi(vi.fn().mockRejectedValue(limited));

  await assert.rejects(api.generate(3, PROMPT), (error) => error === limited);
});
