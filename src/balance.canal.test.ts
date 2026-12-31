// Is a canal worth digging on level 2? Each pair of runs has the same seed, and only one of them digs (docs/PLAN.md, phase 3). `npm test`
// plays a few pairs, and `npm run balance` plays 20.

import { expect, it } from 'vitest';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Banked } from './sim/balloons.ts';
import { goalOf } from './sim/goal.ts';
import { SpellCast } from './sim/spells.ts';

const RUNS = Number(process.env['BALANCE_RUNS'] ?? 4);
const MINUTE = 60 * content.game.tickRate;

async function bankedIn10(seed: number, mind: string): Promise<{ balloon: number; water: number; early: number; won: boolean; dug: boolean }> {
  const sim = await headlessGame('slack-water', seed);
  const out = { balloon: 0, water: 0, early: 0, won: false, dug: false };
  sim.on(Banked, ({ by, mana }) => { out[by] += mana; });
  sim.on(SpellCast, ({ spell }) => { if (spell === 'furrow') out.dug = true; });
  while (sim.world.tick < 10 * MINUTE) {
    playAsBot(sim, 0, mind);
    sim.tick();
    if (sim.world.tick === 3 * MINUTE) out.early = out.balloon + out.water;
  }
  out.won = goalOf(sim.world).winner === 0;
  return out;
}

it(`digging a canal banks more in 10 minutes than not digging, over ${RUNS} pairs, and balloons alone can win`, { timeout: 600_000 }, async () => {
  const sum = { dry: { balloon: 0, water: 0, early: 0 }, canal: { balloon: 0, water: 0, early: 0 } };
  // Where the castle already stands by the shore there is nothing to dig, and both runs of the pair are the same.
  let better = 0, dug = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    const dry = await bankedIn10(seed, 'scripted'), canal = await bankedIn10(seed, 'scripted-canal');
    if (canal.dug) dug += 1;
    if (canal.balloon + canal.water > dry.balloon + dry.water) better += 1;
    for (const key of ['balloon', 'water', 'early'] as const) {
      sum.dry[key] += dry[key] / RUNS;
      sum.canal[key] += canal[key] / RUNS;
    }
    expect(dry.won, `seed ${seed}: balloons alone win`).toBe(true);
    expect(dry.balloon).toBeGreaterThanOrEqual(dry.water);
  }
  const show = (s: typeof sum.dry): string => `${Math.round(s.balloon)} by balloon and ${Math.round(s.water)} by water (${Math.round(s.early)} in the first 3 minutes)`;
  console.log(`no canal: ${show(sum.dry)}; canal: ${show(sum.canal)}; the canal banked more in ${better} of the ${dug} pairs, out of ${RUNS}, that needed one`);
  expect(dug).toBeGreaterThanOrEqual(RUNS / 2);
  expect(better).toBeGreaterThan(dug / 2);
  expect(sum.canal.balloon + sum.canal.water).toBeGreaterThan(sum.dry.balloon + sum.dry.water);
});
