// Level 2 is won with balloons and what the castle draws in from beside its walls (docs/PLAN.md, "Balloons"). `npm test` plays a few runs,
// and `npm run balance` plays 20.

import { expect, it } from 'vitest';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Banked } from './sim/balloons.ts';
import { goalOf } from './sim/goal.ts';

const RUNS = Number(process.env['BALANCE_RUNS'] ?? 4);
const MINUTE = 60 * content.game.tickRate;

it(`level 2 is won within 20 minutes in each of ${RUNS} runs, and balloons bring most of the mana`, { timeout: 600_000 }, async () => {
  const sum = { balloon: 0, castle: 0 }, minutes: number[] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    const sim = await headlessGame('slack-water', seed);
    sim.on(Banked, ({ by, mana }) => { sum[by] += mana / RUNS; });
    while (goalOf(sim.world).winner < 0 && sim.world.tick < 20 * MINUTE) {
      playAsBot(sim);
      sim.tick();
    }
    expect(goalOf(sim.world).winner, `seed ${seed}`).toBe(0);
    minutes.push(goalOf(sim.world).wonAt / MINUTE);
  }
  minutes.sort((a, b) => a - b);
  console.log(`level 2: ${Math.round(sum.balloon)} mana by balloon and ${Math.round(sum.castle)} drawn in by the castle; half won within `
    + `${minutes[Math.floor(RUNS / 2)]!.toFixed(1)} minutes, the longest in ${minutes.at(-1)!.toFixed(1)}`);
  expect(sum.balloon).toBeGreaterThan(sum.castle);
});
