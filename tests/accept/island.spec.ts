// The built game in a real browser: the island loads, the carpet flies, the land changes, and Node agrees with all of it.

import { expect, test, type Page } from '@playwright/test';
import { playBundle } from 'display-engine/core';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { createGameSim, headlessGame } from '../../src/headless.ts';
import { landOf } from '../../src/sim/land.ts';
import { look, open, read, step, type Hooked } from './page.ts';

/** Plays the page's session again in Node and expects the same game at every check. */
async function expectNodeAgrees(page: Page): Promise<void> {
  const bundle = await page.evaluate(() => (globalThis as Hooked).__engineTest!.bundle());
  const result = playBundle(await createGameSim(), bundle);
  expect(result).toMatchObject({ matches: true, tick: (await read(page)).info.tick });
}

test('the empty island loads, looks right and matches the same game in Node', async ({ page }) => {
  await open(page, '/?loop=manual');
  const { info, warnings } = await step(page, 30);
  expect(warnings).toEqual([]);
  expect(info.level).toBe('empty-island');
  // Made in the background worker, not by the page falling back to doing it itself.
  expect(info.generated).toMatchObject({ generated: 1, failed: 0 });
  expect(info.middle).toBe(landOf((await headlessGame()).world).groundAt(0, 0));
  await expectNodeAgrees(page);
  await expect(page.locator('#view')).toHaveScreenshot('empty-island.png');
});

test('the keys and mouse fly the carpet and dig a canal that floods', async ({ page }) => {
  await open(page, '/?loop=manual');
  await step(page, 1);
  await page.keyboard.down('KeyW');
  await step(page, 205);
  await look(page, 0, 60);
  await step(page, 15);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyQ');
  await step(page, 70);
  await page.keyboard.up('KeyQ');
  await step(page, 60);
  // A frame after the last change, for the drawn land to settle.
  const { info, warnings } = await step(page, 30);
  expect(info.player![2]).toBeLessThan(180);
  expect(info.edited).toBeGreaterThan(0);
  expect(info.stats.calls).toBeLessThan(content.get(BudgetKind, 'default').calls);
  expect(warnings).toEqual([]);
  await expectNodeAgrees(page);
  await expect(page.locator('#view')).toHaveScreenshot('canal.png');

  await page.keyboard.press('KeyV');
  expect((await step(page, 1)).info.view).toBe('eyes');
});

test('the steering delay holds commands back by the ticks it says', async ({ page }) => {
  const key = `display-engine:${content.game.title}:settings`;
  await page.addInitScript(([k]) => localStorage.setItem(k!, JSON.stringify({ 'steering-delay': '3' })), [key]);
  await open(page, '/?loop=manual');
  for (let i = 0; i < 5; i++) await step(page, 1);
  const from = (await read(page)).info.player!;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 3; i++) expect((await step(page, 1)).info.player![2]).toBe(from[2]);
  expect((await step(page, 1)).info.player![2]).toBeLessThan(from[2]);
});

test('starting again frees what the last game drew, and puts the land back', async ({ page }) => {
  await open(page, '/?loop=manual');
  const before = (await step(page, 2)).info;
  await page.keyboard.down('KeyE');
  expect((await step(page, 40)).info.edited).toBeGreaterThan(0);
  await page.keyboard.up('KeyE');
  await step(page, 1);
  await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
  const after = (await step(page, 2)).info;
  expect(after.edited).toBe(0);
  expect(after.player).toEqual(before.player);
  for (const what of ['geometries', 'textures', 'views'] as const) expect(after.stats[what]).toBe(before.stats[what]);
});

test('Play on the main menu opens the island, and it flies', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByText(content.game.title)).toBeVisible();
  // In two steps, as a hand does it: a pointer that jumps and clicks within one frame would turn the camera by the jump.
  await page.getByText('Play', { exact: true }).hover();
  await page.waitForTimeout(200);
  await page.getByText('Play', { exact: true }).click();
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest!.info.level === 'empty-island');
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest!.info.ui.state === 'play');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => {
    const at = (globalThis as Hooked).__engineTest!.info.player;
    return at !== null && at[2] < 325;
  });
  expect((await read(page)).warnings).toEqual([]);
});
