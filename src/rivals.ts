// Matches between the three temperaments (docs/PLAN.md, phase 6): a hunter, a raider and a builder, one in each seat of Three Banners. `npm test` plays
// six, and `npm run matches` plays 300 on several processors.

import { type DataOf } from 'display-engine/core';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Castle } from './sim/castle.ts';
import { goalOf } from './sim/goal.ts';
import { totalMana } from './sim/mana.ts';
import { Rival } from './sim/mind.ts';
import { CastleBroken } from './sim/siege.ts';
import { Hands } from './sim/spells.ts';
import { Wizard } from './sim/wizard.ts';

export const TEMPERAMENTS = ['hunter', 'raider', 'builder'] as const;
export type Temperament = (typeof TEMPERAMENTS)[number];

/** The longest a match may run, in minutes. */
export const LONGEST = 45;
const MINUTE = 60 * content.game.tickRate;

/** The six ways to seat three wizards. Each run of six matches plays them all, so that no seat helps one of them. */
const SEATS = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [1, 0, 2], [2, 1, 0]] as const;

export interface Result {
  seed: number;
  /** Who won, and from which seat. `none` when the match ran out of time. */
  winner: Temperament | 'none';
  seat: number;
  minutes: number;
  /** Who first had a castle of level 4, which opens the first siege spell. */
  firstToFour: Temperament | 'none';
  /** How many levels the castles lost. */
  broken: Record<Temperament, number>;
  /** False if mana was ever made or destroyed. */
  manaHeld: boolean;
}

/** Plays one match to its end. */
export async function playRivals(seed: number): Promise<Result> {
  const sim = await headlessGame('three-banners', seed), { world } = sim;
  const seats = SEATS[seed % SEATS.length]!, who = (player: number): Temperament => TEMPERAMENTS[seats[player]!]!;
  for (const e of world.query(Wizard, Hands).entities()) {
    const { player } = world.need(e, Wizard), mind: DataOf<typeof Rival.schema>['mind'] = who(player);
    if (world.has(e, Rival)) world.need(e, Rival).mind = mind;
    else world.add(e, Rival, { mind });
    world.need(e, Hands).aimHelp = 0;
  }
  const total = totalMana(world), broken = { hunter: 0, raider: 0, builder: 0 };
  let firstToFour: Result['firstToFour'] = 'none', manaHeld = true;
  sim.on(CastleBroken, ({ owner }) => { broken[who(owner)] += 1; });
  while (goalOf(world).winner < 0 && world.tick < LONGEST * MINUTE) {
    sim.tick();
    if (world.tick % 100 !== 0) continue;
    manaHeld &&= totalMana(world) === total;
    const first = firstToFour === 'none' ? world.query(Castle).entities().find((c) => world.need(c, Castle).level >= 4) : undefined;
    if (first !== undefined) firstToFour = who(world.need(first, Castle).owner);
  }
  const { winner } = goalOf(world);
  return { seed, winner: winner < 0 ? 'none' : who(winner), seat: winner, minutes: world.tick / MINUTE, firstToFour, broken, manaHeld };
}

/** What a run of matches shows, in numbers and in a few lines of text. */
export function summary(results: readonly Result[]): { won: Record<Temperament, number>; median: number; longest: number; text: string } {
  const count = (test: (r: Result) => boolean): number => results.filter(test).length;
  const share = (n: number): string => `${((100 * n) / results.length).toFixed(0)}%`;
  const won = { hunter: 0, raider: 0, builder: 0 }, broken = { hunter: 0, raider: 0, builder: 0 };
  for (const t of TEMPERAMENTS) {
    won[t] = count((r) => r.winner === t);
    for (const r of results) broken[t] += r.broken[t];
  }
  const minutes = results.map((r) => r.minutes).sort((a, b) => a - b);
  const median = minutes[Math.floor(minutes.length / 2)]!, longest = minutes.at(-1)!;
  const text = [
    `${results.length} matches. Won: ${TEMPERAMENTS.map((t) => `${t} ${won[t]} (${share(won[t])})`).join(', ')}; no winner in ${count((r) => r.winner === 'none')}`,
    `half ended within ${median.toFixed(1)} minutes, the shortest took ${minutes[0]!.toFixed(1)} and the longest ${longest.toFixed(1)} (seed ${results.find((r) => r.minutes === longest)!.seed})`,
    `castle levels lost in a match: ${TEMPERAMENTS.map((t) => `${t} ${(broken[t] / results.length).toFixed(1)}`).join(', ')}`,
    `won by the first to castle level 4: ${share(count((r) => r.winner === r.firstToFour && r.winner !== 'none'))}; won from each seat: ${[0, 1, 2].map((s) => share(count((r) => r.seat === s))).join(', ')}`,
  ].join('\n');
  return { won, median, longest, text };
}
