// @vitest-environment jsdom

import { expect, test, vi, type Mock } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createTutorApi, type TutorApi } from '../src/api/tutor';
import type { DecksApi } from '../src/api/decks';
import { fakeApi } from './fakes';
import { DeckDetailView } from '../src/pages/DeckDetailPage';
import { TutorView } from '../src/pages/TutorPage';

const EMPTY = { enabled: true, status: 'idle', messages: [], proposal: null };
const CHAT = {
  ...EMPTY,
  messages: [
    { role: 'user', text: 'Where does it happen?', error: false },
    { role: 'tutor', text: 'What does it break down?', error: false },
  ],
};
const PROPOSAL = {
  id: 'proposal-1',
  verification: 'passed',
  cards: [{ front: 'Which cycle?', back: 'Krebs cycle' }],
};
const apiError = (code: string, message: string) => Object.assign(new Error(message), { code });

function tutorApi(overrides: Partial<Record<keyof TutorApi, Mock>> = {}) {
  return {
    getTutor: vi.fn().mockResolvedValue(EMPTY),
    sendMessage: vi.fn().mockResolvedValue(CHAT),
    decideProposal: vi.fn().mockResolvedValue(CHAT),
    resetTutor: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

async function open(api = tutorApi()) {
  render(<TutorView api={api} deckId="2" onExit={vi.fn()} />);
  await screen.findByRole('heading', { name: 'Ask about this deck' });
  return api;
}

const input = () => screen.getByLabelText<HTMLTextAreaElement>('Your message');
const type = (text: string) => fireEvent.change(input(), { target: { value: text } });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

test('the API calls the read, decide and reset routes', () => {
  const request = vi.fn();
  const api = createTutorApi(request);

  void api.getTutor(2);
  void api.decideProposal(2, 'p', true);
  void api.resetTutor(2);

  expect(request.mock.calls).toEqual([
    ['/api/decks/2/tutor'],
    ['/api/decks/2/tutor/proposal', { method: 'POST', body: { proposal_id: 'p', accept: true } }],
    ['/api/decks/2/tutor', { method: 'DELETE' }],
  ]);
});

// The message route answers with a job, and the chat is read once the job is done
const jobRequest = () => vi.fn().mockImplementation(async (path) => (path.endsWith('/messages') ? { job_id: 7 } : CHAT));

test('sending a message follows its job, then reads the chat', async () => {
  const request = jobRequest();
  const follow = vi.fn().mockResolvedValue({ status: 'done', result: null });
  const api = createTutorApi(request, follow);

  expect(await api.sendMessage(2, 'Hi')).toEqual(CHAT);
  expect(follow).toHaveBeenCalledWith(7);
  expect(request.mock.calls).toEqual([
    ['/api/decks/2/tutor/messages', { method: 'POST', body: { text: 'Hi' } }],
    ['/api/decks/2/tutor'],
  ]);
});

test("a failed turn throws the job's message", async () => {
  const follow = vi.fn().mockResolvedValue({ status: 'failed', error: 'The tutor didn’t respond.' });
  const api = createTutorApi(jobRequest(), follow);

  await expect(api.sendMessage(2, 'Hi')).rejects.toMatchObject({
    code: 'job_failed',
    message: 'The tutor didn’t respond.',
  });
});

test('a blocked stream falls back to polling the job', async () => {
  const request = jobRequest();
  const follow = vi.fn().mockRejectedValue(apiError('job_unavailable', 'no stream'));
  const poll = vi.fn().mockResolvedValue({ status: 'done', result: null });
  const api = createTutorApi(request, follow, poll);

  expect(await api.sendMessage(2, 'Hi')).toEqual(CHAT);
  expect(poll).toHaveBeenCalledWith(7, request);
});

test('an empty chat explains itself, and warns about privacy', async () => {
  await open();

  expect(screen.getByText(/hints first/)).toBeTruthy();
  expect(screen.getByText(/sent to Google's AI/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reset chat' })).toBeNull();
});

test('sending shows the message right away, then the reply', async () => {
  let finish: (view: unknown) => void = () => undefined;
  const api = await open(tutorApi({
    sendMessage: vi.fn().mockImplementation(() => new Promise((resolve) => { finish = resolve; })),
  }));

  type('Where does it happen?');
  fireEvent.click(button('Send'));

  expect(screen.getByText('Where does it happen?')).toBeTruthy();
  expect(screen.getByText('Thinking…')).toBeTruthy();
  expect(input().value).toBe('');

  finish(CHAT);

  expect(await screen.findByText('What does it break down?')).toBeTruthy();
  expect(screen.queryByText('Thinking…')).toBeNull();
  expect(api.sendMessage).toHaveBeenCalledWith('2', 'Where does it happen?');
});

test('a blank message is not sent', async () => {
  await open();
  type('   ');
  expect(button('Send').disabled).toBe(true);
});

test('Quiz me sends the request', async () => {
  const api = await open();

  fireEvent.click(button('Quiz me'));

  await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('2', 'Quiz me on my weak cards.'));
});

test('a double click sends once', async () => {
  const api = await open();
  type('Hello');
  const send = button('Send');

  fireEvent.click(send);
  fireEvent.click(send);

  await screen.findByText('What does it break down?');
  expect(api.sendMessage).toHaveBeenCalledTimes(1);
});

test('a failed send shows the error and puts the text back', async () => {
  await open(tutorApi({ sendMessage: vi.fn().mockRejectedValue(apiError('rate_limited', 'Try later.')) }));

  type('Hello');
  fireEvent.click(button('Send'));

  expect((await screen.findByRole('alert')).textContent).toBe('Try later.');
  expect(input().value).toBe('Hello');
});

test('a 401 shows no error, because the adapter signs out', async () => {
  await open(tutorApi({ sendMessage: vi.fn().mockRejectedValue(apiError('unauthorized', 'Sign in.')) }));

  type('Hello');
  fireEvent.click(button('Send'));

  await waitFor(() => expect(input().disabled).toBe(false));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('text from the model shows as plain text, not markup', async () => {
  const text = '<img src=x onerror="alert(1)"> **bold**';
  await open(tutorApi({
    getTutor: vi.fn().mockResolvedValue({ ...EMPTY, messages: [{ role: 'tutor', text, error: false }] }),
  }));

  expect(screen.getByText(text)).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
});

test('a proposal blocks new messages until the learner decides', async () => {
  await open(tutorApi({ getTutor: vi.fn().mockResolvedValue({ ...CHAT, proposal: PROPOSAL }) }));

  expect(screen.getByText('Which cycle? → Krebs cycle')).toBeTruthy();
  expect(input().disabled).toBe(true);
  expect(button('Quiz me').disabled).toBe(true);
});

test.each([['Add to deck', true], ['No thanks', false]])('%s sends the proposal id', async (name, accept) => {
  const api = await open(tutorApi({ getTutor: vi.fn().mockResolvedValue({ ...CHAT, proposal: PROPOSAL }) }));

  fireEvent.click(button(name));

  await waitFor(() => expect(api.decideProposal).toHaveBeenCalledWith('2', 'proposal-1', accept));
  await waitFor(() => expect(screen.queryByText('Suggested cards')).toBeNull());
});

test('a skipped accuracy check says so', async () => {
  const proposal = { ...PROPOSAL, verification: 'skipped' };
  await open(tutorApi({ getTutor: vi.fn().mockResolvedValue({ ...CHAT, proposal }) }));

  expect(screen.getByText(/accuracy check didn't run/)).toBeTruthy();
});

test('resetting asks first, then clears the chat', async () => {
  const getTutor = vi.fn().mockResolvedValueOnce(CHAT).mockResolvedValue(EMPTY);
  const api = await open(tutorApi({ getTutor }));

  fireEvent.click(button('Reset chat'));
  expect(api.resetTutor).not.toHaveBeenCalled();
  fireEvent.click(button('Delete chat'));

  await screen.findByText(/hints first/);
  expect(api.resetTutor).toHaveBeenCalledWith('2');
});

test('turned off, it says so and blocks sending', async () => {
  await open(tutorApi({ getTutor: vi.fn().mockResolvedValue({ ...EMPTY, enabled: false }) }));

  expect(screen.getByText("The tutor isn't available right now.")).toBeTruthy();
  expect(input().disabled).toBe(true);
});

test('a failed load shows the error', async () => {
  render(<TutorView api={tutorApi({ getTutor: vi.fn().mockRejectedValue(apiError('not_found', 'Deck not found')) })}
    deckId="2" onExit={vi.fn()} />);

  expect(await screen.findByRole('alert')).toBeTruthy();
});

test('the deck page opens the tutor', async () => {
  const onAskTutor = vi.fn();
  const api = {
    getDeck: vi.fn().mockResolvedValue({ id: 2, name: 'Biology', description: null, due_counts: { learning: 0, review: 0, new: 0 } }),
    listCards: vi.fn().mockResolvedValue([]),
  };
  render(<DeckDetailView api={fakeApi<DecksApi>(api)} deckId="2" onBack={vi.fn()} onStudy={vi.fn()} onGenerate={vi.fn()}
    onReviewProblemCards={vi.fn()} onAskTutor={onAskTutor} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Ask tutor' }));
  expect(onAskTutor).toHaveBeenCalled();
});
