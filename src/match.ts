// A match played from a script, so that every browser and Node can play the same one and compare (docs/PLAN.md, "Early network
// check"). First it flies all over the practice island, digging and raising as it goes. Then the scripted player plays level 1,
// and level 3 against its rival for long enough that they raid each other's castles, and the Stone Ring,
// where both wizards use the spells that stones teach, the Wild Shore with its creatures and villages, the Drowned Coast with its undead, the Smoking Isle with its great creatures, and Three Banners with two rivals. Two-player
// needs every computer to agree exactly.

import { type CommandRecord } from 'display-engine/core';
import { hash2 } from 'display-engine/procgen/gen';
import { playAsBot } from './bot.ts';
import { headlessGame } from './headless.ts';

/** One minute of play on the first two islands, five on level 3, where the first raid comes after four, two and a half in the Stone Ring and on the Wild Shore, and five each on the Drowned Coast, where two bands come ashore, the Smoking Isle and Three Banners. */
export const MATCH_TICKS = 1800, DUEL_TICKS = 9000, RING_TICKS = 4500, SHORE_TICKS = 4500, COAST_TICKS = 9000, ISLE_TICKS = 9000, BANNER_TICKS = 9000;
/** Ticks between two changes of mind, and between two hashes. */
const EVERY = 9, CHECK_EVERY = 300;

/** The script's commands: a wandering flight that heads back when it nears the edge of the island. */
export function matchCommands(ticks = MATCH_TICKS): CommandRecord[] {
  const out: CommandRecord[] = [];
  const dice = (tick: number, n: number): number => hash2(2027, tick, n);
  let yaw = Math.PI;
  for (let tick = 0; tick < ticks; tick += EVERY) {
    yaw += (dice(tick, 0) - 0.42) * 0.9;
    out.push([tick, 0, 'fly', {
      yaw,
      pitch: dice(tick, 1) * -0.9,
      climb: dice(tick, 2) * 1.6 - 0.8,
      forward: dice(tick, 3) < 0.85 ? 1 : -1,
      right: dice(tick, 4) < 0.6 ? 0 : dice(tick, 5) * 2 - 1,
      leftHand: dice(tick, 6) < 0.6,
      rightHand: dice(tick, 7) < 0.35,
    }]);
  }
  return out;
}

/** Plays the match in games of its own and returns the state hash at each check. */
export async function playMatch(): Promise<string[]> {
  const sim = await headlessGame('empty-island');
  sim.replay(matchCommands());
  const hashes: string[] = [];
  while (sim.world.tick < MATCH_TICKS) {
    sim.tick(CHECK_EVERY);
    hashes.push(sim.hash());
  }
  for (const [level, ticks] of [['first-flight', MATCH_TICKS], ['two-banners', DUEL_TICKS], ['stone-ring', RING_TICKS], ['wild-shore', SHORE_TICKS], ['drowned-coast', COAST_TICKS], ['smoking-isle', ISLE_TICKS], ['three-banners', BANNER_TICKS]] as const) {
    const loop = await headlessGame(level);
    while (loop.world.tick < ticks) {
      playAsBot(loop);
      loop.tick();
      if (loop.world.tick % CHECK_EVERY === 0) hashes.push(loop.hash());
    }
  }
  return hashes;
}
