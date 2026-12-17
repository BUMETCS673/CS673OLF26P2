// @vitest-environment jsdom
//
// Step 0b: the generate page. GenerateView takes a fake `api` (rule 12), and its two
// children are replaced with stand-ins that record the props they're given, so these
// tests cover GenerateView's wiring and nothing of F1's or F2's markup (decision A17).
// Only the route tests at the end render the real App, with fetch mocked.
//
// AI Utilization: ~100% of this file's code
// AI Tools Used: Claude Code (Claude Opus 5.5)
// AI-Assisted Activities:
//   Unit test creation
// Human role: plan approval, code review, and hands-on testing by Miles Cameron.

import { afterEach, expect, test, vi, type Mock } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import App from '../src/App';
import type { ComponentProps } from 'react';
import GeneratePage, { GenerateView } from '../src/pages/GeneratePage';
import type GenerateForm from '../src/components/generate/GenerateForm';
import type CandidateList from '../src/components/generate/CandidateList';
import type { GenerateBody } from '../src/api/generate';
import type { Candidate, IndexedGeneration, User } from '../src/api/types';
import { fakeApi, json, mockFetch, type FetchCall } from './fakes';
import { makeGeneration } from './fixtures';

// GenerateView passes async handlers, and the tests wait for them to settle
type FormProps = Omit<ComponentProps<typeof GenerateForm>, 'onGenerate'> & {
  onGenerate: (body: GenerateBody) => Promise<void>;
};
type ListProps = Omit<ComponentProps<typeof CandidateList>, 'onAccept' | 'onReject'> & {
  onAccept: (indexes: number[]) => Promise<void>;
  onReject: (indexes: number[]) => Promise<void>;
};

// The latest props each child was rendered with, or null if it isn't on the page.
const shown = vi.hoisted(() => ({ form: null as FormProps | null, list: null as ListProps | null }));
vi.mock('../src/components/generate/GenerateForm', () => ({
  default: (props: FormProps) => { shown.form = props; return <p>Generate form</p>; },
}));
vi.mock('../src/components/generate/CandidateList', () => ({
  default: (props: ListProps) => { shown.list = props; return <p>Candidate list</p>; },
}));

const auth = vi.hoisted(() => ({ user: null as Partial<User> | null, loading: false, expireSession: () => {} }));
vi.mock('../src/auth/useAuth', () => ({ useAuth: () => auth }));

afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(shown, { form: null, list: null });
  auth.user = null;
});

function form() {
  if (!shown.form) throw new Error('The form is not showing.');
  return shown.form;
}

function list() {
  if (!shown.list) throw new Error('The list is not showing.');
  return shown.list;
}

type Api = ComponentProps<typeof GenerateView>['api'];

const DECK = { id: 2, name: 'Travel Spanish', description: null, card_count: 11 };
const GENERATION = makeGeneration(['pending', 'pending', 'pending']);
const BODY: GenerateBody = { mode: 'prompt', count: 3, prompt: 'Spanish greetings' };

/** GENERATION with the given indexes decided. */
const decided = (indexes: number[], status: Candidate['status']): IndexedGeneration =>
  ({ ...GENERATION, cards: GENERATION.cards.map((c) => (indexes.includes(c.index) ? { ...c, status } : c)) });
const apiError = (code: string, message = 'Something went wrong') => Object.assign(new Error(message), { code });

function viewApi(overrides: Partial<Record<keyof Api, Mock>> = {}) {
  return {
    getDeck: vi.fn().mockResolvedValue(DECK),
    generate: vi.fn().mockResolvedValue(GENERATION),
    acceptCards: vi.fn().mockImplementation(async (_id, indexes: number[]) =>
      ({ cards: [], generation: decided(indexes, 'accepted') })),
    rejectCards: vi.fn().mockImplementation(async (_id, indexes: number[]) => decided(indexes, 'rejected')),
    ...overrides,
  };
}

/** A function that stays pending until the test settles it. */
function held() {
  let resolve: (value: unknown) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const fn = vi.fn().mockImplementation(() => new Promise((ok, fail) => { resolve = ok; reject = fail; }));
  return { fn, resolve: (value: unknown) => { resolve(value); }, reject: (error: unknown) => { reject(error); } };
}

async function renderView(api = viewApi(), onExit = vi.fn()) {
  render(<GenerateView api={fakeApi<Api>(api)} deckId="2" onExit={onExit} />);
  await screen.findByText('Generate form');
  return { api, onExit };
}

/** Renders the view and generates, so the list is showing. */
async function renderList(api = viewApi(), onExit = vi.fn()) {
  await renderView(api, onExit);
  await act(() => form().onGenerate(BODY));
  return { api, onExit };
}

// --- loading the deck --------------------------------------------------------------------

test('while the deck loads, a status shows and neither child does', () => {
  render(<GenerateView api={fakeApi<Api>(viewApi({ getDeck: held().fn }))} deckId="2" onExit={vi.fn()} />);

  expect(screen.getByRole('status').textContent).toBe('Loading…');
  expect(shown.form).toBeNull();
  expect(shown.list).toBeNull();
});

test('a deck that does not exist says so, offers a way back, and no Try again', async () => {
  const onExit = vi.fn();
  const api = viewApi({ getDeck: vi.fn().mockRejectedValue(apiError('not_found', 'Deck not found')) });
  render(<GenerateView api={fakeApi<Api>(api)} deckId="2" onExit={onExit} />);

  expect((await screen.findByRole('alert')).textContent).toBe('This deck could not be found.');
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back to deck' }));
  expect(onExit).toHaveBeenCalledTimes(1);
  expect(shown.form).toBeNull();
});

test('any other load error shows its message, and Try again loads the deck again', async () => {
  const getDeck = vi.fn()
    .mockRejectedValueOnce(apiError('network_error', "Can't reach the server."))
    .mockResolvedValueOnce(DECK);
  render(<GenerateView api={fakeApi<Api>(viewApi({ getDeck }))} deckId="2" onExit={vi.fn()} />);

  expect((await screen.findByRole('alert')).textContent).toBe("Can't reach the server.");
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Generate form')).toBeTruthy();
  expect(getDeck).toHaveBeenCalledTimes(2);
});

// --- the page and the form ---------------------------------------------------------------

test('the deck name heads the page, and the form shows with no error', async () => {
  const { api } = await renderView();

  expect(api.getDeck).toHaveBeenCalledWith('2');
  expect(screen.getByRole('heading', { name: 'Travel Spanish' })).toBeTruthy();
  expect(shown.form).toMatchObject({ busy: false, error: null });
  expect(shown.list).toBeNull();
});

test('← Back to deck in the heading calls onExit', async () => {
  const { onExit } = await renderView();

  fireEvent.click(screen.getByRole('button', { name: 'Back to deck' }));

  expect(onExit).toHaveBeenCalledTimes(1);
});

test('a successful generate gives the list the generation, and the form goes', async () => {
  const { api } = await renderList();

  expect(api.generate).toHaveBeenCalledWith('2', BODY);
  expect(screen.getByText('Candidate list')).toBeTruthy();
  expect(screen.queryByText('Generate form')).toBeNull();
  expect(shown.list).toMatchObject({ generation: GENERATION, busy: false, error: null });
});

test('while generating, the form is busy', async () => {
  const generate = held();
  await renderView(viewApi({ generate: generate.fn }));

  let pending: Promise<void> | undefined;
  act(() => { pending = form().onGenerate(BODY); });
  expect(form().busy).toBe(true);

  generate.resolve(GENERATION);
  await act(() => pending);
  expect(list().generation).toBe(GENERATION);
});

test('a failed generate gives the form the error, and the form stays', async () => {
  const limited = apiError('rate_limited', "You've reached the limit of 10 AI generations in 24 hours.");
  const { api } = await renderView(viewApi({ generate: vi.fn().mockRejectedValue(limited) }));

  await act(() => form().onGenerate(BODY));

  expect(shown.form).toMatchObject({ error: limited, busy: false });
  expect(screen.getByText('Generate form')).toBeTruthy();
  expect(shown.list).toBeNull();

  // The learner can try again from the same form.
  api.generate.mockResolvedValueOnce(GENERATION);
  await act(() => form().onGenerate(BODY));
  expect(list().generation).toBe(GENERATION);
});

test('a 401 while generating shows no error, because the adapter signs the learner out', async () => {
  await renderView(viewApi({ generate: vi.fn().mockRejectedValue(apiError('unauthorized')) }));

  await act(() => form().onGenerate(BODY));

  expect(form().error).toBeNull();
});

test('a second onGenerate while the first is in flight sends nothing (rule 21)', async () => {
  const generate = held();
  const { api } = await renderView(viewApi({ generate: generate.fn }));

  let first: Promise<void> | undefined;
  act(() => {
    first = form().onGenerate(BODY);
    void form().onGenerate(BODY);
  });
  // Again after the re-render, from the busy form's own callback.
  act(() => { void form().onGenerate(BODY); });
  generate.resolve(GENERATION);
  await act(() => first);

  expect(api.generate).toHaveBeenCalledTimes(1);
  expect(list().generation).toBe(GENERATION);
});

test('after a failed generate, the next one is sent', async () => {
  const generate = held();
  const { api } = await renderView(viewApi({ generate: generate.fn }));

  let first: Promise<void> | undefined;
  act(() => { first = form().onGenerate(BODY); });
  generate.reject(apiError('ai_unavailable', "The AI service didn't respond."));
  await act(() => first);
  act(() => { void form().onGenerate(BODY); });

  expect(api.generate).toHaveBeenCalledTimes(2);
});

// --- the list ------------------------------------------------------------------------------

test('accept sends the generation id and the indexes, and the list gets the new generation', async () => {
  const { api } = await renderList();

  await act(() => list().onAccept([0, 2]));

  expect(api.acceptCards).toHaveBeenCalledWith(7, [0, 2]);
  expect(list().generation.cards.map((c) => c.status)).toEqual(['accepted', 'pending', 'accepted']);
  expect(list().busy).toBe(false);
});

test('reject sends the generation id and the indexes, and the list gets the new generation', async () => {
  const { api } = await renderList();

  await act(() => list().onReject([1]));

  expect(api.rejectCards).toHaveBeenCalledWith(7, [1]);
  expect(list().generation.cards.map((c) => c.status)).toEqual(['pending', 'rejected', 'pending']);
});

test('while a decision is saving, the list is busy', async () => {
  const accept = held();
  await renderList(viewApi({ acceptCards: accept.fn }));

  let pending: Promise<void> | undefined;
  act(() => { pending = list().onAccept([0]); });
  expect(list().busy).toBe(true);

  accept.resolve({ cards: [], generation: decided([0], 'accepted') });
  await act(() => pending);
  expect(list().busy).toBe(false);
});

test('a failed decision gives the list the error, and keeps the generation', async () => {
  const failure = apiError('network_error', "Can't reach the server.");
  await renderList(viewApi({ rejectCards: vi.fn().mockRejectedValue(failure) }));

  await act(() => list().onReject([1]));

  expect(shown.list).toMatchObject({ generation: GENERATION, error: failure, busy: false });
});

test('a 401 on a decision shows no error, because the adapter signs the learner out', async () => {
  await renderList(viewApi({ acceptCards: vi.fn().mockRejectedValue(apiError('unauthorized')) }));

  await act(() => list().onAccept([0]));

  expect(list().error).toBeNull();
});

test('Generate more goes back to the form, with the deck loaded again', async () => {
  const getDeck = vi.fn()
    .mockResolvedValueOnce(DECK)
    .mockResolvedValueOnce({ ...DECK, card_count: 13 });
  const { api } = await renderList(viewApi({ getDeck }));
  await act(() => list().onAccept([0, 2]));

  act(() => { list().onGenerateMore(); });

  expect(await screen.findByText('Generate form')).toBeTruthy();
  expect(screen.queryByText('Candidate list')).toBeNull();
  expect(api.getDeck).toHaveBeenCalledTimes(2);
});

test("Generate more clears the list's error, so the next batch starts clean", async () => {
  const failure = apiError('network_error', "Can't reach the server.");
  await renderList(viewApi({ acceptCards: vi.fn().mockRejectedValue(failure) }));
  await act(() => list().onAccept([0]));
  expect(list().error).toBe(failure);

  act(() => { list().onGenerateMore(); });
  await screen.findByText('Generate form');
  expect(form().error).toBeNull();
  await act(() => form().onGenerate(BODY));

  expect(list().error).toBeNull();
});

test('Back to deck from the list calls onExit', async () => {
  const { onExit } = await renderList();

  list().onBackToDeck();

  expect(onExit).toHaveBeenCalledTimes(1);
});

// --- the route ---------------------------------------------------------------------------

// What the server sends: positions are implied by order, and the client adds `index`.
const { cards: savedCards, ...SAVED } = GENERATION;
const SERVER_GENERATION = {
  ...SAVED,
  candidates: savedCards.map(({ front, back, status }) => ({ front, back, status })),
};

/**
 * Answers the suggestions, deck, generate, job and generation requests. Generating starts job 9,
 * which jsdom can't follow as a stream, so the client polls it.
 */
const server = (url: string) => {
  if (url.endsWith('/problem-cards')) return json({ processing: false, ready: [] });
  if (url.endsWith('/generate')) return json({ job_id: 9 }, 202);
  if (url === '/api/jobs/9') return json({ id: 9, status: 'done', result: { generation_id: 7 } });
  if (url === '/api/generations/7') return json(SERVER_GENERATION);
  return json(DECK);
};

// The page's own requests, without the suggestions polling
const pageCalls = (calls: FetchCall[]) =>
  calls.filter(({ url }) => !url.endsWith('/problem-cards')).map(({ url, method }) => ({ url, method }));

test('signed in, /decks/2/generate shows the deck name and the form, on the real clients', async () => {
  auth.user = { id: 1, email: 'demo@cadence.local' };
  const calls = mockFetch(server);
  render(<MemoryRouter initialEntries={['/decks/2/generate']}><App /></MemoryRouter>);

  expect(await screen.findByRole('heading', { name: 'Travel Spanish' })).toBeTruthy();
  expect(screen.getByText('Generate form')).toBeTruthy();

  await act(() => form().onGenerate(BODY));
  expect(pageCalls(calls)).toEqual([
    { url: '/api/decks/2', method: 'GET' },
    { url: '/api/decks/2/generate', method: 'POST' },
    { url: '/api/jobs/9', method: 'GET' },
    { url: '/api/generations/7', method: 'GET' },
  ]);
  expect(list().generation).toEqual({ ...SERVER_GENERATION, cards: GENERATION.cards });
});

test('signed out, /decks/2/generate sends you to the login page', () => {
  render(<MemoryRouter initialEntries={['/decks/2/generate']}><App /></MemoryRouter>);

  expect(screen.getByRole('heading', { name: 'Sign in to Cadence' })).toBeTruthy();
  expect(shown.form).toBeNull();
});

test("the page's Back to deck goes to /decks/2", async () => {
  auth.user = { id: 1, email: 'demo@cadence.local' };
  mockFetch(server);
  render(
    <MemoryRouter initialEntries={['/decks/2/generate']}>
      <Routes>
        <Route path="/decks/:id/generate" element={<GeneratePage />} />
        <Route path="/decks/:id" element={<p>The deck page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText('Generate form');

  fireEvent.click(screen.getByRole('button', { name: 'Back to deck' }));

  expect(screen.getByText('The deck page')).toBeTruthy();
});
