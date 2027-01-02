// The story's levels, played by the scripted player (docs/PLAN.md, phase 7). `npm test` plays each of the last five once, and `npm run levels` plays many,
// also with balloons alone.

import { type Content, ContentRef } from 'display-engine/content';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Banked } from './sim/balloons.ts';
import { CastleRulesKind } from './sim/castle.ts';
import { goalOf } from './sim/goal.ts';
import { totalMana } from './sim/mana.ts';
import { CastleBroken } from './sim/siege.ts';
import { HouseLost } from './sim/village.ts';
import { WizardFell } from './sim/wizard.ts';

/** The eight levels, in order. */
export const LEVELS = ['first-flight', 'slack-water', 'two-banners', 'white-domes', 'the-narrows', 'high-nest', 'spring-tide', 'old-mountain'] as const;

/** The longest that a level may take, in minutes. */
export const LONGEST = 45;
const MINUTE = 60 * content.game.tickRate;

export interface Run {
  level: string;
  seed: number;
  balloonsAlone: boolean;
  /** The player who won, or -1 when the level ran out of time. The scripted player is 0. */
  winner: number;
  minutes: number;
  /** Mana that came into the scripted player's castle, by balloon and drawn in. */
  balloon: number;
  drawn: number;
  /** How often the scripted player fell, how many levels their castle lost, and how many houses were lost. */
  falls: number;
  broken: number;
  houses: number;
  /** False if mana was ever made or destroyed. */
  manaHeld: boolean;
  /** Milliseconds for a tick, on average. */
  tick: number;
}

/** The content with castles that draw nothing in: a reach of less than nothing, which no globe is within. */
function withoutIntake(from: Content): Content {
  const rules = { ...from.get(CastleRulesKind, 'default'), intake: -1e6 };
  return new Proxy(from, {
    get(target, name) {
      if (name === 'get') return (kind: Parameters<Content['get']>[0], id: string) => ((kind as unknown) === CastleRulesKind ? rules : target.get(kind, id));
      const value: unknown = Reflect.get(target, name, target);
      return typeof value === 'function' ? value.bind(target) as unknown : value;
    },
  });
}

/** Plays a level to its end. `balloonsAlone` stops the castles from drawing mana in. `mind` names how the scripted player plays. */
export async function playLevel(level: string, seed: number, balloonsAlone = false, mind = 'scripted'): Promise<Run> {
  const sim = await headlessGame(level, seed), { world } = sim;
  if (balloonsAlone) world.resource(ContentRef).content = withoutIntake(content);
  const run: Run = { level, seed, balloonsAlone, winner: -1, minutes: 0, balloon: 0, drawn: 0, falls: 0, broken: 0, houses: 0, manaHeld: true, tick: 0 };
  sim.on(Banked, ({ owner, by, mana }) => { if (owner === 0) run[by === 'balloon' ? 'balloon' : 'drawn'] += mana; });
  sim.on(WizardFell, ({ player }) => { if (player === 0) run.falls += 1; });
  sim.on(CastleBroken, ({ owner }) => { if (owner === 0) run.broken += 1; });
  sim.on(HouseLost, () => { run.houses += 1; });
  const total = totalMana(world), started = performance.now();
  while (goalOf(world).winner < 0 && world.tick < LONGEST * MINUTE) {
    playAsBot(sim, 0, mind);
    sim.tick();
    if (world.tick % 100 === 0) run.manaHeld &&= totalMana(world) === total;
  }
  return { ...run, winner: goalOf(world).winner, minutes: world.tick / MINUTE, tick: (performance.now() - started) / world.tick };
}

/** One line for the runs of one level. */
export function describeRuns(runs: readonly Run[]): string {
  const { level, balloonsAlone } = runs[0]!, minutes = runs.map((r) => r.minutes).sort((a, b) => a - b), mean = (of: (r: Run) => number): string => (runs.reduce((s, r) => s + of(r), 0) / runs.length).toFixed(1);
  return `${level}${balloonsAlone ? ', balloons alone' : ''}: won ${runs.filter((r) => r.winner === 0).length} of ${runs.length}, no winner in ${runs.filter((r) => r.winner < 0).length}; `
    + `${minutes[0]!.toFixed(1)} to ${minutes.at(-1)!.toFixed(1)} min, half within ${minutes[Math.floor(minutes.length / 2)]!.toFixed(1)}; falls ${mean((r) => r.falls)}, castle levels lost ${mean((r) => r.broken)}, `
    + `houses lost ${mean((r) => r.houses)}, by balloon ${mean((r) => r.balloon)}, drawn in ${mean((r) => r.drawn)}; ${Math.max(...runs.map((r) => r.tick)).toFixed(2)} ms a tick at most${runs.every((r) => r.manaHeld) ? '' : '; MANA WAS MADE OR DESTROYED'}`;
}
