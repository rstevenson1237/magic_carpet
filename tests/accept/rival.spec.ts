// Levels 2 and 3 in a real browser: a canal is dug and the rival raids, within the budgets, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, open, read, step, type Hook, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('level 2: the scripted player digs a canal, and the screen shows a level with burrowers', async ({ page }) => {
  await open(page, '/?loop=manual&level=slack-water');
  const { info: before } = await step(page, 2);
  await expect(page.locator('.spell')).toHaveCount(7);
  await expect(page.locator('.spell.locked', { hasText: 'Furrow' })).toBeVisible();
  let now = before;
  for (let i = 0; i < 12; i++) {
    now = (await bot(page, 300, 'scripted-canal')).info;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(now.edited).toBeGreaterThan(1);
  expect(now.castle!.level).toBeGreaterThan(2);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
});

test('level 3: a match with raids keeps the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=two-banners');
  const { info: before } = await step(page, 2);
  await expect(page.getByText('The blue wizard · no castle')).toBeVisible();
  let now = before;
  for (let i = 0; i < 60 && now.winner < 0; i++) {
    now = (await bot(page, 200)).info;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(now.tick).toBeGreaterThan(8000);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<Hook['info']> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  const after = await again();
  expect(after).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  // Drawings that things share, such as an arrow's, are made at their first use and then kept. A second match must add nothing.
  for (let i = 0; i < 20; i++) await bot(page, 600);
  const second = await again();
  for (const what of ['geometries', 'textures', 'views'] as const) expect(second.stats[what]).toBeLessThanOrEqual(after.stats[what]);
});

test('a player who does nothing loses to the rival, and the screen says so', async ({ page }) => {
  await open(page, '/?loop=manual&level=two-banners');
  let now = (await step(page, 2)).info;
  for (let i = 0; i < 80 && now.winner < 0; i++) now = (await step(page, 600)).info;
  expect(now.winner).toBe(1);
  await expect(page.getByText('Your rival restored the balance')).toBeVisible();
  expect((await read(page)).warnings).toEqual([]);
});
