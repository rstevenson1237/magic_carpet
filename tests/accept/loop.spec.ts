// Level 1 in a real browser: its loop can be played with the keys and mouse, a win shows its screen, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, look, open, read, step, type Hooked } from './page.ts';

const LEVEL_1 = '/?loop=manual';

test('the keys choose spells, and casting them hunts, claims and builds', async ({ page }) => {
  await open(page, LEVEL_1);
  expect((await step(page, 1)).info.hands).toEqual(['spark', 'claim']);
  for (const [key, hands] of [['Digit3', ['spark', 'keepstone']], ['KeyF', ['spark', 'claim']], ['KeyR', ['keepstone', 'claim']],
    ['KeyR', ['spark', 'claim']], ['Digit3', ['spark', 'keepstone']]] as const) {
    await page.keyboard.press(key);
    await step(page, 1);
    expect((await step(page, 1)).info.hands).toEqual(hands);
  }
  // To the flat ground behind the beach, then a look down at it.
  await page.keyboard.down('KeyW');
  await step(page, 125);
  await page.keyboard.up('KeyW');
  await step(page, 60);
  await look(page, 0, 110);
  await step(page, 5);
  await page.keyboard.down('KeyE');
  await step(page, 2);
  await page.keyboard.up('KeyE');
  const { info, warnings } = await step(page, 100);
  expect(info.castle).toEqual({ level: 1, banked: 0 });
  expect(warnings).toEqual([]);
  await expect(page.getByText('You · castle level 1')).toBeVisible();
  await expect(page.getByText('0 of 1280 mana')).toBeVisible();
  await expect(page.locator('.spell', { hasText: 'Keepstone' }).locator('.hand')).toHaveText('R');
  await expectNodeAgrees(page);
  await expect(page.locator('#view')).toHaveScreenshot('castle.png', { timeout: 20_000 });
});

test('a win shows its screen, with the budgets kept on the way, and starting again frees what was drawn', async ({ page }) => {
  await open(page, LEVEL_1);
  const before = (await step(page, 2)).info;
  const limit = content.get(BudgetKind, 'default');
  let now = before;
  for (let i = 0; i < 80 && now.winner < 0; i++) {
    now = (await bot(page, 300)).info;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(now.winner).toBe(0);
  await expect(page.getByRole('heading', { name: 'The balance is restored' })).toBeVisible();
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
  const after = (await step(page, 2)).info;
  expect(after).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  for (const what of ['geometries', 'textures', 'views'] as const) expect(after.stats[what]).toBe(before.stats[what]);
});

test('the main menu starts level 1', async ({ page }) => {
  await open(page, '/');
  await expect(page.getByText(content.game.title)).toBeVisible();
  await page.getByText('Play a level').click();
  // In two steps, as a hand does it: a pointer that jumps and clicks within one frame would turn the camera by the jump.
  const play = page.getByText('1. First Flight: hunt, claim, build');
  await play.hover();
  await page.waitForTimeout(200);
  await play.click();
  await page.waitForFunction(() => {
    const { info } = (globalThis as Hooked).__engineTest!;
    return info.level === 'first-flight' && info.ui.state === 'play' && info.tick > 5;
  });
  expect((await read(page)).warnings).toEqual([]);
});
