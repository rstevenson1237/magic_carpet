// How long a castle level takes on the islands with no rival and no great creature: 2 to 5 minutes for a player at a person's pace (docs/PLAN.md,
// "The castle"). `npm test` plays a few runs of each, and `npm run balance` plays 20.

import { expect, it } from 'vitest';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { CastleRaised } from './sim/castle.ts';
import { goalOf } from './sim/goal.ts';

const RUNS = Number(process.env['BALANCE_RUNS'] ?? 3);
const MINUTE = 60 * content.game.tickRate;

it.each(['first-flight', 'slack-water'])(`on %s, a castle level takes 2 to 5 minutes, over ${RUNS} runs`, { timeout: 600_000 }, async (level) => {
  /** The minutes that each castle level took, by level, and last the minutes from there to winning. */
  const took: number[][] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    const sim = await headlessGame(level, seed), { world } = sim;
    let step = 0, last = 0;
    const next = (): void => {
      (took[step++] ??= []).push((world.tick - last) / MINUTE);
      last = world.tick;
    };
    // The first castle costs nothing but the spell.
    sim.on(CastleRaised, (raised) => { if (raised.level > 1) next(); });
    while (goalOf(world).winner < 0 && world.tick < 45 * MINUTE) {
      playAsBot(sim, 0, 'duelist');
      sim.tick();
    }
    expect(goalOf(world).winner, `seed ${seed}`).toBe(0);
    next();
  }
  const typical = took.map((minutes) => minutes.sort((a, b) => a - b)[Math.floor(minutes.length / 2)]!);
  console.log(`${level}: castle levels 2 and up, and then winning, took ${typical.map((m) => m.toFixed(1)).join(', ')} minutes in the middle run; `
    + `the quickest ${Math.min(...took.flat()).toFixed(1)}, the slowest ${Math.max(...took.flat()).toFixed(1)}`);
  // A little room on both sides, because a run can find its prey near or far.
  expect(Math.min(...typical)).toBeGreaterThan(1.25);
  expect(Math.max(...typical)).toBeLessThan(5.5);
});
