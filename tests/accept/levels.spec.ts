// Levels 4 to 8 in a real browser: the tide of Spring Tide, saves, and the crowd of Old Mountain within the budgets.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, open, read, step } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('Spring Tide: the sea rises as the screen says, within the budgets, and Node agrees', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=spring-tide');
  const { info: before } = await step(page, 2);
  await expect(page.getByText(/The sea rises in \d+:\d\d/)).toBeVisible();
  await expect(page.getByText('Blue line: highest tide')).toBeVisible();
  await expect(page.getByText(/how far the tide will come|The tide will reach a castle here/)).toBeVisible();
  let rising = false;
  for (let i = 0; i < 28; i++) {
    const { info } = await bot(page, 300, 'duelist');
    rising ||= await page.getByText('The sea is rising!', { exact: false }).count() > 0;
    expect(info.mana).toBe(before.mana);
    expect(info.stats.calls).toBeLessThan(limit.calls);
    expect(info.stats.triangles).toBeLessThan(limit.triangles);
    if (info.winner >= 0) break;
  }
  expect(rising).toBe(true);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
});

test('Old Mountain: four wizards and every creature stay within the budgets', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=old-mountain');
  const { info: before } = await step(page, 2);
  await expect(page.getByText('The violet builder · no castle')).toBeVisible();
  for (let i = 0; i < 20; i++) {
    const { info } = await bot(page, 300, 'duelist');
    expect(info.mana).toBe(before.mana);
    expect(info.stats.calls).toBeLessThan(limit.calls);
    expect(info.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
});

test('a game saved from the pause menu loads again as it was', async ({ page }) => {
  await open(page, '/?loop=manual&level=white-domes');
  await bot(page, 1500, 'duelist');
  const press = async (key: string): Promise<void> => {
    await page.keyboard.press(key);
    await step(page, 1);
    // The page holds the mouse in flight, and lets go on the frame after a menu opens.
    await step(page, 1);
    await page.waitForFunction(() => document.pointerLockElement === null);
  };
  const choose = async (name: string | RegExp): Promise<void> => {
    await page.getByRole('button', { name }).click();
    await step(page, 1);
  };
  await press('KeyP');
  await choose('Save the game');
  await expect(page.getByText('1: empty')).toBeVisible();
  const saved = (await read(page)).info;
  await choose('1: empty');
  expect((await read(page)).info.ui.state).toBe('play');
  await bot(page, 900, 'duelist');
  await press('KeyP');
  await choose('Load a game');
  await page.getByRole('button', { name: '1: White Domes, 0 min' }).click();
  // The first look at the loaded game: each later frame sends the page's commands again, and the hash counts those that wait for a tick.
  let loaded = saved;
  await expect.poll(async () => (loaded = (await step(page, 0)).info).tick).toBe(saved.tick);
  expect(loaded).toMatchObject({ level: 'white-domes', tick: saved.tick, hash: saved.hash!, castle: saved.castle });
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
});
