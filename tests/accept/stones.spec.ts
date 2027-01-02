// The Stone Ring in a real browser: stones teach ten spells, a key pressed twice reaches them, each can be cast, and Node agrees.

import { expect, test } from '@playwright/test';
import { BudgetKind } from 'display-engine/scene';
import { content } from '../../src/content.gen.ts';
import { bot, expectNodeAgrees, expectNothingLeft, look, open, read, step, type Hooked } from './page.ts';

const limit = content.get(BudgetKind, 'default');

test('the Stone Ring: stones teach the new spells, casting them keeps the budgets, and starting again frees what was drawn', async ({ page }) => {
  test.slow();
  await open(page, '/?loop=manual&level=stone-ring');
  const { info: before } = await step(page, 2);
  await expect(page.locator('.spell')).toHaveCount(10);
  let now = before;
  // Until its castle opens every spell and it has been to every stone.
  for (let i = 0; i < 80 && ((now.castle?.level ?? 0) < 5 || await page.locator('.spell').count() < 20); i++) now = (await bot(page, 100)).info;
  expect(now.castle!.level).toBe(5);
  await expect(page.locator('.spell')).toHaveCount(20);
  await step(page, 300);
  await look(page, 300, 60);
  await step(page, 5);
  for (const name of ['Arc', 'Lookout', 'Firemount', 'Gather', 'Mirror', 'Cloak', 'Grapple', 'Siphon', 'Raise the Dead', 'Homeward']) {
    // The number of a spell in the second row is written twice, and pressed twice.
    const slot = page.locator('.spell', { hasText: name });
    for (const digit of (await slot.locator('small b').textContent())!) {
      await page.keyboard.press(`Digit${digit}`);
      await step(page, 1);
      await step(page, 1);
    }
    expect((await read(page)).info.hands![1]).toBe(name.toLowerCase().replaceAll(' ', '-'));
    await page.keyboard.down('KeyE');
    await step(page, 2);
    await page.keyboard.up('KeyE');
    now = (await step(page, 130)).info;
    expect(now.mana).toBe(before.mana);
    expect(now.stats.calls).toBeLessThan(limit.calls);
    expect(now.stats.triangles).toBeLessThan(limit.triangles);
  }
  expect((await read(page)).warnings).toEqual([]);
  await expectNodeAgrees(page);
  const again = async (): Promise<typeof now> => {
    await page.evaluate(() => (globalThis as Hooked).__engineTest!.restart());
    return (await step(page, 2)).info;
  };
  const after = await again();
  expect(after).toMatchObject({ castle: null, winner: -1, edited: 0, mana: before.mana });
  await expect(page.locator('.spell')).toHaveCount(10);
  await expectNothingLeft(page, 10, 400, again);
});
