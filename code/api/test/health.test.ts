import { exports } from 'cloudflare:workers';
import { expect, test } from 'vitest';

test('GET /api/health answers ok', async () => {
  const response = await exports.default.fetch('http://api.test/api/health');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});
