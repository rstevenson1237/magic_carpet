// The Wild Shore in a real browser: creatures hunt and villages change hands within the budgets, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, expectNothingLeft, open, read, step, type Hook, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('the Wild Shore: a match keeps the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=wild-shore');
  const { info: before } = await step(page, 2);
  await expect(page.getByText('The violet builder · no castle')).toBeVisible();
  let now = before;
  for (let i = 0; i < 24; i++) {
    now = (await bot(page, 200, 'duelist')).info;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(now.castle!.level).toBeGreaterThan(1);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<Hook['info']> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  const after = await again();
  expect(after).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  await expectNothingLeft(page, 10, 400, again);
});
