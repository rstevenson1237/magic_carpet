// Three-way matches between the temperaments (docs/PLAN.md, phase 6). `npm test` plays six, one for each way to seat them, and `npm run matches` plays 300.

import { expect, it } from 'vitest';
import { LONGEST, playRivals, summary, type Result } from './rivals.ts';

it('the hunter, the raider and the builder finish six matches, and no one wins them all', { timeout: 600_000 }, async () => {
  const results: Result[] = [];
  for (let seed = 1; seed <= 6; seed++) results.push(await playRivals(seed));
  const { won, longest, text } = summary(results);
  console.log(text);
  expect(results.every((r) => r.manaHeld)).toBe(true);
  expect(longest).toBeLessThan(LONGEST);
  expect(Math.max(...Object.values(won))).toBeLessThan(6);
});
