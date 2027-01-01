// Three Banners in a real browser: two rivals at once, each under its own name, within the budgets, and Node agrees with all of it.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, expectNothingLeft, open, read, step, type Hook, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('Three Banners: two rivals build and raid within the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=three-banners');
  const { info: before } = await step(page, 2);
  await expect(page.getByText('The blue raider · no castle')).toBeVisible();
  await expect(page.getByText('The green hunter · no castle')).toBeVisible();
  // The raider first sets out after four minutes. Short steps, because the page looks for raids only when it draws.
  let warned = false;
  for (let i = 0; i < 150 && !(warned && i >= 90); i++) {
    const { info: now } = await bot(page, 100, 'duelist');
    warned ||= await page.getByText(/The (blue raider|green hunter) is (on the way|near)/).count() > 0;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
    if (now.winner >= 0) break;
  }
  expect(warned).toBe(true);
  // Their castles, each with a way to it.
  await expect(page.getByText(/The blue raider \d+ m/)).toBeVisible();
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<Hook['info']> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  expect(await again()).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  await expectNothingLeft(page, 6, 900, again);
});
