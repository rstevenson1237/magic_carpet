// Sound in the browser: the music of the menus and the levels, the sounds of play, and the volume settings. That each one sounds good is a person's to say.

import { expect, test } from '@playwright/test';
import { bot, open, read, step } from './page.ts';

test('the menus have music and sounds, and the settings turn them down', async ({ page }) => {
  await open(page, '/?loop=manual&menus=1');
  await page.getByText('Settings', { exact: true }).click();
  await step(page, 2);
  const { sound } = (await read(page)).info;
  test.skip(!sound.enabled, 'this browser has no sound device');
  expect(sound).toMatchObject({ track: 'gardens', failed: 0 });
  expect(sound.recent).toContain('ui-accept');
  const music = page.locator('.de-row', { hasText: 'Music' }).locator('button, [role="slider"]');
  await expect(music).toHaveText('70%');
  await music.focus();
  await page.keyboard.press('ArrowLeft');
  await step(page, 2);
  await expect(music).toHaveText('60%');
});

test('a level has its own music, which grows tense, and what happens is heard', async ({ page }) => {
  await open(page, '/?loop=manual&level=wild-shore');
  const start = (await step(page, 2)).info.sound;
  test.skip(!start.enabled, 'this browser has no sound device');
  expect(start).toMatchObject({ track: 'banners', failed: 0 });
  const heard = new Set<string>(), moods = new Set<string>();
  for (let i = 0; i < 16; i++) {
    const { sound } = (await bot(page, 250)).info;
    for (const cue of sound.recent) heard.add(cue);
    moods.add(sound.intensity);
    expect(sound.failed).toBe(0);
  }
  for (const cue of ['spark-cast', 'claim-cast', 'mana-claimed', 'castle-grows', 'slain']) expect([...heard]).toContain(cue);
  expect([...moods]).toContain('fight');
  expect((await read(page)).warnings).toEqual([]);
});
