// Phase 0 is done when an empty island loads (docs/PLAN.md, "Build phases"). These open the built game and look.

import { expect, test, type Page } from '@playwright/test';
import { heightAt } from 'display-engine/procgen/gen';
import { content } from '../../src/content.gen.ts';
import { headlessGame } from '../../src/headless.ts';

interface Hook {
  ready: boolean;
  error?: string;
  warnings: string[];
  info: { level: string; tick: number; hash?: string; middle: number; ui: { state: string }; generated: { generated: number; failed: number } };
  step(ticks: number): void;
}
type Hooked = typeof globalThis & { __engineTest?: Hook };

/** Opens the game and waits until it reports that it is ready or has failed. */
async function open(page: Page, address: string): Promise<Hook> {
  await page.goto(address);
  await page.waitForFunction(() => {
    const h = (globalThis as Hooked).__engineTest;
    return h !== undefined && (h.ready || h.error !== undefined);
  });
  const hook = await read(page);
  expect(hook.error).toBeUndefined();
  return hook;
}

const read = (page: Page): Promise<Hook> =>
  page.evaluate(() => JSON.parse(JSON.stringify((globalThis as Hooked).__engineTest)) as Hook);

test('the empty island loads, looks right and matches the same game in Node', async ({ page }) => {
  await open(page, '/?loop=manual');
  await page.evaluate(() => (globalThis as Hooked).__engineTest!.step(30));
  const { info, warnings } = await read(page);
  expect(warnings).toEqual([]);
  expect(info.level).toBe('empty-island');
  // Made in the background worker, not by the page falling back to doing it itself.
  expect(info.generated).toMatchObject({ generated: 1, failed: 0 });

  const sim = await headlessGame();
  sim.tick(30);
  expect(info.tick).toBe(sim.world.tick);
  expect(info.middle).toBe(heightAt(sim.world, 0, 0));
  expect(info.hash).toBe(sim.hash());
  await expect(page.locator('#view')).toHaveScreenshot('empty-island.png');
});

test('Play on the main menu opens the island', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByText(content.game.title)).toBeVisible();
  await page.getByText('Play', { exact: true }).click();
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest!.info.level === 'empty-island');
  expect((await read(page)).warnings).toEqual([]);
});
