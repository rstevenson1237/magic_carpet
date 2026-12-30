// The early network check (docs/PLAN.md, "Build phases"): each browser and Node play the same scripted match and must agree on
// every hash. Two-player sends only commands, so a difference here would put two players in different games.

import { expect, test } from '@playwright/test';
import { playMatch } from '../../src/match.ts';
import { type Hooked } from './page.ts';

test('the scripted match gives the same hashes as in Node', async ({ page }) => {
  // Not waiting for the game to be ready: the match needs no picture, and Firefox on a build machine may have no WebGL.
  await page.goto('/?loop=manual');
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest !== undefined);
  expect(await page.evaluate(() => (globalThis as Hooked).__engineTest!.match())).toEqual(await playMatch());
});
