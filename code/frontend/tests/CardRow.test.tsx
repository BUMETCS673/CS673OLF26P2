// @vitest-environment jsdom
//
// The first component test (Lab 3, Step 0b). It proves the Vitest + React Testing Library
// setup works before the study page needs it. CardRow takes plain props and needs no
// login state, so it's the simplest component to prove it on.

import { expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import CardRow from '../src/components/CardRow';
import { makeCard } from './fixtures';

const card = makeCard({ id: 7, deck_id: 3, front: 'la biblioteca', back: 'the library' });
const NOW = Date.parse('2026-10-01T14:00:00Z');

function renderRow(props: Partial<ComponentProps<typeof CardRow>> = {}) {
  return render(
    <ul>
      <CardRow card={card} index={0} onSave={vi.fn()} onDelete={vi.fn()} onReport={vi.fn()} now={NOW} {...props} />
    </ul>,
  );
}

test('shows the front and back of the card', () => {
  renderRow();

  expect(screen.getByText('la biblioteca')).toBeTruthy();
  expect(screen.getByText('the library')).toBeTruthy();
});

test('clicking Delete asks for confirmation before deleting anything', () => {
  const onDelete = vi.fn();
  renderRow({ onDelete });

  fireEvent.click(screen.getByRole('button', { name: 'Delete card 1' }));

  expect(screen.getByRole('group', { name: 'Confirm deleting card 1' })).toBeTruthy();
  expect(onDelete).not.toHaveBeenCalled();
});

// F4: the schedule badge. CardRow takes `now` so every row on the page agrees.

test('a review card due in 25 days shows "Review · in 25d"', () => {
  const due = new Date(NOW + 25 * 86_400 * 1000).toISOString();
  renderRow({ card: { ...card, state: 'review', due_at: due } });

  expect(screen.getByText('Review · in 25d').className).toBe('badge badge-blue');
});

test('a new card shows "New"', () => {
  renderRow({ card: { ...card, state: 'new', due_at: null } });

  expect(screen.getByText('New')).toBeTruthy();
});

// ---- F3 (Iteration 3): the AI badge -----------------------------------------------

test('an AI card shows "AI-generated" beside its schedule badge', () => {
  renderRow({ card: { ...card, state: 'new', due_at: null, origin: 'ai' } });

  const ai = screen.getByText('AI-generated');
  expect(ai.className).toBe('badge badge-ai');
  expect(ai.parentElement).toBe(screen.getByText('New').parentElement);
});

test('a manual card has no AI badge', () => {
  renderRow({ card: { ...card, origin: 'manual' } });
  expect(screen.queryByText('AI-generated')).toBeNull();
});

const aiCard = { ...card, origin: 'ai' };

test('only an AI card can be reported', () => {
  renderRow({ card: { ...card, origin: 'manual' } });
  expect(screen.queryByRole('button', { name: 'Report card 1' })).toBeNull();
});

test('reporting asks first, then says it worked and keeps the card', async () => {
  const onReport = vi.fn().mockResolvedValue(null);
  renderRow({ card: aiCard, onReport });

  fireEvent.click(screen.getByRole('button', { name: 'Report card 1' }));
  expect(onReport).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Report card' }));

  expect(await screen.findByRole('status')).toHaveProperty(
    'textContent',
    expect.stringContaining('Reported'),
  );
  expect(onReport).toHaveBeenCalledWith(7);
  expect(screen.queryByRole('button', { name: 'Report card 1' })).toBeNull();
  expect(screen.getByText('la biblioteca')).toBeTruthy();
});

test('cancelling a report sends nothing', () => {
  const onReport = vi.fn();
  renderRow({ card: aiCard, onReport });

  fireEvent.click(screen.getByRole('button', { name: 'Report card 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(onReport).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Report card 1' })).toBeTruthy();
});

test('a failed report shows why, and can be tried again', async () => {
  const onReport = vi.fn().mockRejectedValue(new Error("You've reached today's limit."));
  renderRow({ card: aiCard, onReport });

  fireEvent.click(screen.getByRole('button', { name: 'Report card 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Report card' }));

  expect((await screen.findByRole('alert')).textContent).toBe("You've reached today's limit.");
  expect(screen.getByRole('button', { name: 'Report card' })).toBeTruthy();
});
