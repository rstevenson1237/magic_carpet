// The Smoking Isle in a real browser: great creatures hunt and are hunted within the budgets, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, expectNothingLeft, open, read, step, type Hook, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('the Smoking Isle: a match keeps the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=smoking-isle');
  const { info: before } = await step(page, 2);
  let now = before, met = false;
  for (let i = 0; i < 15; i++) {
    now = (await bot(page, 600, 'duelist')).info;
    met ||= await page.getByText(/cinderwing|maw|sleeper/i).count() > 0;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect(met).toBe(true);
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<Hook['info']> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  expect(await again()).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  await expectNothingLeft(page, 6, 900, again);
});
