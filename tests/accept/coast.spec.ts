// The Drowned Coast in a real browser: undead walk out of the sea and rise for the player within the budgets, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, expectNothingLeft, open, read, step, type Hook, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('the Drowned Coast: a match keeps the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=drowned-coast');
  const { info: before } = await step(page, 2);
  let now = before, drowned = false;
  for (let i = 0; i < 15; i++) {
    now = (await bot(page, 600, 'duelist')).info;
    drowned ||= await page.getByText('Drowned', { exact: false }).count() > 0;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(drowned).toBe(true);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<Hook['info']> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  expect(await again()).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  await expectNothingLeft(page, 6, 900, again);
});
