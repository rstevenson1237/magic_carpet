// Levels played one after another, as the page does it: each keeps its own time.

import { expect, it } from 'vitest';
import { loadLevel } from 'display-engine/content';
import { SECOND } from '../arena.ts';
import { headlessGame } from '../headless.ts';
import { levelTime } from './clock.ts';
import { landOf } from './land.ts';
import { nextRise } from './tide.ts';

it('starts each level at its own beginning, whatever was played before it', async () => {
  const sim = await headlessGame('first-flight'), { world } = sim;
  world.tick = 900 * SECOND;
  loadLevel(world, 'spring-tide');
  sim.tick(2 * SECOND);
  expect(levelTime(world)).toBeCloseTo(2);
  expect(landOf(world).sea).toBe(0);
  expect(nextRise(world)).toMatchObject({ to: 2, starts: 238 });
});
