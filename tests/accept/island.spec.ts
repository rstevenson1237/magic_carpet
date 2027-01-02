// The practice island in a real browser: it loads, the carpet flies, the land changes, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { headlessGame } from '../../src/headless.ts';
import { landOf } from '../../src/sim/land.ts';
import { expectNodeAgrees, look, open, read, step, type Hooked } from './page.ts';

const PRACTICE = '/?loop=manual&level=empty-island';

test('the practice island loads, looks right and matches the same game in Node', async ({ page }) => {
  await open(page, PRACTICE);
  const { info, warnings } = await step(page, 30);
  expect(warnings).toEqual([]);
  expect(info.level).toBe('empty-island');
  // Made in the background worker, not by the page falling back to doing it itself.
  expect(info.generated).toMatchObject({ generated: 1, failed: 0 });
  expect(info.middle).toBe(landOf((await headlessGame('empty-island')).world).groundAt(0, 0));
  await expectNodeAgrees(page);
  await expect(page.locator('#view')).toHaveScreenshot('empty-island.png', { timeout: 20_000 });
});

test('the keys and mouse fly the carpet and dig a canal that floods', async ({ page }) => {
  await open(page, PRACTICE);
  await step(page, 1);
  await page.keyboard.down('KeyW');
  await step(page, 144);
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
  await expect(page.locator('.spell', { hasText: 'Dig' }).locator('.hand')).toHaveText('L');
  await expect(page.locator('#view')).toHaveScreenshot('canal.png', { timeout: 20_000 });

  await page.keyboard.press('KeyV');
  expect((await step(page, 1)).info.view).toBe('eyes');
});

test('the steering delay holds commands back by the ticks it says', async ({ page }) => {
  const key = `display-engine:${content.game.title}:settings`;
  await page.addInitScript(([k]) => localStorage.setItem(k!, JSON.stringify({ 'steering-delay': '3' })), [key]);
  await open(page, PRACTICE);
  for (let i = 0; i < 5; i++) await step(page, 1);
  const from = (await read(page)).info.player!;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 3; i++) expect((await step(page, 1)).info.player![2]).toBe(from[2]);
  expect((await step(page, 1)).info.player![2]).toBeLessThan(from[2]);
});

test('starting again frees what the last game drew, and puts the land back', async ({ page }) => {
  await open(page, PRACTICE);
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

test('Practice on the main menu opens the island, and it flies', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByText(content.game.title)).toBeVisible();
  await page.getByText('Try-out islands').click();
  // In two steps, as a hand does it: a pointer that jumps and clicks within one frame would turn the camera by the jump.
  await page.getByText('Practice island: shape land').hover();
  await page.waitForTimeout(200);
  await page.getByText('Practice island: shape land').click();
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest!.info.level === 'empty-island');
  await page.waitForFunction(() => (globalThis as Hooked).__engineTest!.info.ui.state === 'play');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => {
    const at = (globalThis as Hooked).__engineTest!.info.player;
    return at !== null && at[2] < 325;
  });
  expect((await read(page)).warnings).toEqual([]);
});
