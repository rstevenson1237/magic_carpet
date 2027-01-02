// What the browser checks share: opening the game with its clock stopped, and stepping it.

import { expect, type Page } from '@playwright/test';
import { playBundle, type ReplayBundle } from 'display-engine/core';
import { createGameSim } from '../../src/headless.ts';

export interface Hook {
  ready: boolean;
  error?: string;
  warnings: string[];
  info: {
    level: string; tick: number; hash?: string; middle: number; edited: number; view: string; player: [number, number, number] | null;
    mana: number; health: number | null; castle: { level: number; banked: number } | null; winner: number; hands: [string, string] | null;
    sound: { enabled: boolean; track: string | null; intensity: string; recent: string[]; failed: number };
    friend: { code: string; seat: number; started: boolean; way: string; notice: string; agreed: number; mended: number; alone: boolean; delay: number };
    ui: { state: string }; generated: { generated: number; failed: number };
    stats: { geometries: number; textures: number; views: number; calls: number; triangles: number };
  };
  step(ticks: number): void;
  bot(ticks: number, mind?: string): void;
  autopilot(mind: string, undrawn?: boolean): void;
  bundle(): ReplayBundle;
  match(): Promise<string[]>;
  restart(): Promise<void>;
}
export type Hooked = typeof globalThis & { __engineTest?: Hook };

/** Opens the game and waits until it reports that it is ready or has failed. */
export async function open(page: Page, address: string): Promise<Hook> {
  await page.goto(address);
  await page.waitForFunction(() => {
    const h = (globalThis as Hooked).__engineTest;
    return h !== undefined && (h.ready || h.error !== undefined);
  });
  const hook = await read(page);
  expect(hook.error).toBeUndefined();
  return hook;
}

export const read = (page: Page): Promise<Hook> =>
  page.evaluate(() => JSON.parse(JSON.stringify((globalThis as Hooked).__engineTest)) as Hook);

/** Runs ticks, then draws one frame. */
export async function step(page: Page, ticks: number): Promise<Hook> {
  await page.evaluate((n) => (globalThis as Hooked).__engineTest!.step(n), ticks);
  return read(page);
}

/** Moves the mouse, as a script does it: a headless page cannot hold the pointer. */
export const look = (page: Page, x: number, y: number): Promise<void> =>
  page.evaluate(([movementX, movementY]) => {
    window.dispatchEvent(new MouseEvent('mousemove', { movementX: movementX!, movementY: movementY! }));
  }, [x, y]);

/** Lets the scripted player play, then draws one frame. */
export async function bot(page: Page, ticks: number, mind?: string): Promise<Hook> {
  await page.evaluate(([n, m]) => (globalThis as Hooked).__engineTest!.bot(n!, m), [ticks, mind] as const);
  return read(page);
}

/** Plays the page's session again in Node and expects the same game at every check. */
export async function expectNodeAgrees(page: Page): Promise<void> {
  const bundle = await page.evaluate(() => (globalThis as Hooked).__engineTest!.bundle());
  const result = playBundle(await createGameSim(), bundle);
  expect(result).toMatchObject({ matches: true, tick: (await read(page)).info.tick });
}

/** The most matches in which the last shared shape must have been made. */
const MATCHES = 6;

/**
 * Plays match after match from the start, in the same steps, until one leaves no more drawn than the one before it. Something that is not freed
 * adds up with every match, so it never gets there. Not every match leaves the same: shapes that things share, such as an arrow's or a castle
 * tower's, are made when the camera first sees one, and then kept, and a later match can show one that the first did not.
 */
export async function expectNothingLeft(page: Page, times: number, ticks: number, again: () => Promise<Hook['info']>): Promise<void> {
  const play = async (): Promise<Hook['info']> => {
    for (let i = 0; i < times; i++) await bot(page, ticks);
    await again();
    // A few ticks in, the aim has found what it marks. In the first ticks that depends on where the creatures are, which differs between matches.
    return (await step(page, 30)).info;
  };
  let before = (await play()).stats, grew: string[] = [];
  for (let match = 2; match <= MATCHES; match++) {
    const { stats } = await play(), last = before;
    grew = (['geometries', 'textures', 'views'] as const).filter((what) => stats[what] > last[what]).map((what) => `${what}: ${last[what]} to ${stats[what]}`);
    if (grew.length === 0) return;
    before = stats;
  }
  expect(grew, `still growing after ${MATCHES} matches`).toEqual([]);
}
