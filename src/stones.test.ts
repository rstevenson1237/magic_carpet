// Standing stones in Node: what each kind does, and that it does the same again from the same commands and from a save.

import { describe, expect, it } from 'vitest';
import { type Entity, type Sim, Transform } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { createGameSim, headlessGame } from './headless.ts';
import { Burrower } from './sim/burrower.ts';
import { groundOf } from './sim/castle.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { landOf } from './sim/land.ts';
import { Purse, totalMana } from './sim/mana.ts';
import { Rock, RockLanded } from './sim/sky.ts';
import { Hands } from './sim/spells.ts';
import { isUnvisited, Stone, StoneVisited } from './sim/stones.ts';

const SECOND = 30;
const player = (sim: Sim): Entity => findByName(sim.world, 'player');
const stoneOf = (sim: Sim, gives: string): Entity => sim.world.query(Stone).entities().find((e) => sim.world.need(e, Stone).gives === gives)!;
/** Puts the player south of a stone, looking north at it. */
function near(sim: Sim, stone: Entity, metres: number): void {
  const e = player(sim), { x, z } = sim.world.need(stone, Transform).position;
  sim.world.need(e, Transform).position.set(x, groundOf(sim.world).surfaceAt(x, z + metres) + 12, z + metres);
  Object.assign(sim.world.need(e, Carpet), { lift: 12 });
  sim.send(Fly, { yaw: Math.PI, forward: 1 });
}
const visits = (sim: Sim): string[] => {
  const seen: string[] = [];
  sim.on(StoneVisited, (v) => { seen.push(`${v.player} ${v.gives} ${v.spell}`.trim()); });
  return seen;
};

it('a stone teaches its spell once to each wizard who comes within 30 m', async () => {
  const sim = await headlessGame('first-flight'), { world } = sim;
  sim.tick(1);
  const stone = stoneOf(sim, 'spell'), hands = world.need(player(sim), Hands), seen = visits(sim);
  expect(hands.knows).toEqual(['spark', 'claim', 'keepstone']);
  near(sim, stone, 34);
  sim.tick(2);
  expect(hands.knows).not.toContain('tailwind');
  sim.tick(5 * SECOND);
  expect(hands.knows).toEqual(['spark', 'claim', 'keepstone', 'tailwind']);
  expect(seen).toEqual(['0 spell tailwind']);
  expect(isUnvisited(world, stone, player(sim))).toBe(false);
  // What one game learned is not known in the next.
  expect((await headlessGame('first-flight')).world.need(player(sim), Hands).knows).not.toContain('tailwind');
});

it('an ambush wakes two burrowers with the mana that the stone held, once', async () => {
  const sim = await headlessGame('stone-ring'), { world } = sim;
  sim.tick(1);
  const stone = stoneOf(sim, 'ambush'), total = totalMana(world), before = world.query(Burrower).size, seen = visits(sim);
  expect(world.need(stone, Purse).mana).toBe(80);
  near(sim, stone, 34);
  let up = 0;
  for (let i = 0; i < 3 * SECOND; i++) {
    sim.tick();
    up = Math.max(up, world.query(Burrower).entities().slice(before).filter((b) => world.need(b, Burrower).isUp).length);
    expect(totalMana(world)).toBe(total);
  }
  expect(world.query(Burrower).size).toBe(before + 2);
  expect(up).toBe(2);
  expect(world.need(stone, Purse).mana).toBe(0);
  near(sim, stone, 34);
  sim.tick(3 * SECOND);
  expect(seen).toEqual(['0 ambush']);
});

it('a meteor stone warns for 2 seconds, then rocks fall for 8', async () => {
  const sim = await headlessGame('stone-ring'), { world } = sim;
  sim.tick(1);
  const stone = stoneOf(sim, 'meteors'), land = landOf(world), revision = land.revision;
  const start = (): number => world.need(stone, Stone).setOff;
  near(sim, stone, 28);
  let landed = 0, first = -1, last = -1;
  sim.on(RockLanded, () => { landed += 1; });
  for (let i = 0; i < 14 * SECOND; i++) {
    const falling = world.query(Rock).size;
    sim.tick();
    if (world.query(Rock).size > falling) {
      if (first < 0) first = world.tick - start();
      last = world.tick - start();
    }
  }
  expect(first / SECOND).toBeCloseTo(2, 0);
  expect(last / SECOND).toBeGreaterThan(9);
  expect(last / SECOND).toBeLessThanOrEqual(10.1);
  expect(landed).toBe(20);
  expect(land.revision).toBeGreaterThan(revision);
});

describe('every stone event', () => {
  it.each(['spell', 'ambush', 'meteors'])('of the kind %s plays the same again, also from a save in the middle', async (gives) => {
    const play = async (from?: unknown): Promise<{ hash: string; save: unknown }> => {
      const sim = from === undefined ? await headlessGame('stone-ring') : await createGameSim();
      if (from === undefined) {
        sim.tick(1);
        near(sim, stoneOf(sim, gives), 34);
        sim.tick(4 * SECOND);
      } else {
        sim.restore(from as Parameters<Sim['restore']>[0]);
      }
      const save = JSON.parse(JSON.stringify(sim.snapshot())) as unknown;
      sim.tick(10 * SECOND);
      return { hash: sim.hash(), save };
    };
    const first = await play();
    expect((await play()).hash).toBe(first.hash);
    expect((await play(first.save)).hash).toBe(first.hash);
  });
});

it('stands on land in every level', async () => {
  for (const level of ['first-flight', 'slack-water', 'two-banners', 'stone-ring', 'wild-shore', 'drowned-coast', 'smoking-isle']) {
    const { world } = await headlessGame(level);
    expect(world.query(Stone).size).toBeGreaterThan(0);
    for (const s of world.query(Stone)) {
      const { x, z } = world.need(s, Transform).position;
      expect(landOf(world).groundAt(x, z), `${level} ${x} ${z}`).toBeGreaterThan(1.5);
    }
  }
});
