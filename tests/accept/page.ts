// What the browser checks share: opening the game with its clock stopped, and stepping it.

import { expect, type Page } from '@playwright/test';
import { type ReplayBundle } from 'display-engine/core';

export interface Hook {
  ready: boolean;
  error?: string;
  warnings: string[];
  info: {
    level: string; tick: number; hash?: string; middle: number; edited: number; view: string; player: [number, number, number] | null;
    ui: { state: string }; generated: { generated: number; failed: number };
    stats: { geometries: number; textures: number; views: number; calls: number; triangles: number };
  };
  step(ticks: number): void;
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
