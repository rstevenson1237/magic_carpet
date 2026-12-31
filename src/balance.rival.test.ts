// Matches against the rival of level 3 (docs/PLAN.md, phase 3). `npm test` plays a few, and `npm run balance` plays 20.

import { expect, it } from 'vitest';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { goalOf } from './sim/goal.ts';
import { totalMana } from './sim/mana.ts';
import { CastleBroken } from './sim/siege.ts';

const RUNS = Number(process.env['BALANCE_RUNS'] ?? 6), FULL = RUNS >= 20;
const MINUTE = 60 * content.game.tickRate;

it(`a player at a person's pace and the rival each win some of ${RUNS} matches`, { timeout: 600_000 }, async () => {
  const won = [0, 0], minutes: number[] = [], broken = [0, 0];
  for (let seed = 1; seed <= RUNS; seed++) {
    const sim = await headlessGame('two-banners', seed), { world } = sim, total = totalMana(world);
    sim.on(CastleBroken, ({ owner }) => { broken[owner]! += 1; });
    while (goalOf(world).winner < 0 && world.tick < 45 * MINUTE) {
      playAsBot(sim, 0, 'duelist');
      sim.tick();
      if (world.tick % 100 === 0) expect(totalMana(world)).toBe(total);
    }
    const { winner, wonAt } = goalOf(world);
    expect(winner, `match ${seed} has no winner after 45 minutes`).toBeGreaterThanOrEqual(0);
    won[winner]! += 1;
    minutes.push(wonAt / MINUTE);
  }
  minutes.sort((a, b) => a - b);
  console.log(`the player won ${won[0]} and the rival ${won[1]}; half ended within ${minutes[Math.floor(RUNS / 2)]!.toFixed(1)} minutes, and the longest took `
    + `${minutes.at(-1)!.toFixed(1)}; castles broken: the player's ${broken[0]}, the rival's ${broken[1]}`);
  expect(Math.min(...won)).toBeGreaterThanOrEqual(FULL ? 4 : 1);
});
