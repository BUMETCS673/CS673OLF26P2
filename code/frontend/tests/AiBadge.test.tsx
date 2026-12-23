// @vitest-environment jsdom

import { expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import AiBadge from '../src/components/AiBadge';

test('the badge reads AI-generated, and its title says who wrote and who accepted the card', () => {
  render(<AiBadge />);

  const badge = screen.getByText('AI-generated');
  expect(badge.title).toBe('Written by AI (Google Gemini) and accepted by you');
  expect(badge.className).toBe('badge badge-ai');
});
