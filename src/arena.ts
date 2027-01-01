// What the tests of the rules share: an empty level 3 with two wizards who know every spell and do only what a test tells them.

import { expect } from 'vitest';
import { type DataOf, type Entity, type Sim, Transform } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Castle, groundOf, halfOf, levelRecord } from './sim/castle.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { Creature, Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { dropGlobe, Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { Rival } from './sim/mind.ts';
import { Choose, Hands } from './sim/spells.ts';
import { Stone } from './sim/stones.ts';

export const SPELLS = ['spark', 'claim', 'keepstone', 'tailwind', 'mend', 'ward', 'arc', 'furrow', 'upheave', 'skyfall', 'gather', 'homeward', 'lookout',
  'cloak', 'grapple', 'siphon', 'squall', 'mirror', 'firemount', 'raise-the-dead'];

export const SECOND = content.game.tickRate;

/** Level 3 with nobody at the rival's controls and no creatures, so that only what a test does happens. */
export async function arena(): Promise<Sim> {
  const sim = await headlessGame('two-banners');
  const { world } = sim;
  world.remove(findByName(world, 'rival'), Rival);
  for (const c of [Creature, Globe, Stone]) for (const e of world.query(c).entities()) world.despawn(e);
  for (const e of world.query(Purse).entities()) world.despawn(e);
  // Every spell that a wizard can learn, so that the castle's level alone decides which work.
  for (const w of world.query(Hands)) world.need(w, Hands).knows = SPELLS.slice();
  sim.tick(1);
  return sim;
}
export const wizard = (sim: Sim, player = 0): Entity => findByName(sim.world, player === 0 ? 'player' : 'rival');
export const at = (sim: Sim, e: Entity) => sim.world.need(e, Transform).position;

export function put(sim: Sim, x: number, z: number, above = 12, player = 0): void {
  const e = wizard(sim, player);
  at(sim, e).set(x, groundOf(sim.world).surfaceAt(x, z) + above, z);
  sim.world.need(e, Carpet).lift = above;
  sim.world.need(e, Carpet).velocity.set(0, 0, 0);
}

/** Makes a castle of a level, holding so much mana, on level ground. */
export function castle(sim: Sim, owner: number, level: number, mana: number, x = 0, z = owner === 0 ? 150 : -150): Entity {
  const { world } = sim;
  const y = landOf(world).level({ x, z, half: halfOf(world, { level }) }, 2, 0.8);
  const e = world.instantiate('castle', Transform.with({ position: Transform.schema.position.create().set(x, y, z) }),
    Castle.with({ owner, level, raised: -1000, health: levelRecord(world, level).health }), Purse.with({ mana }));
  return e;
}

/** Casts a spell once at a place on the ground, or straight ahead for a spell that is not aimed. */
export function cast(sim: Sim, spell: string, to?: { x: number; z: number; y?: number }, over: Partial<DataOf<typeof Fly.schema>> = {}, player = 0): void {
  const e = wizard(sim, player), from = at(sim, e), eye = sim.world.need(e, Carpet).eye;
  const look = to === undefined ? { yaw: Math.PI, pitch: 0 } : {
    yaw: Math.atan2(to.x - from.x, to.z - from.z),
    pitch: Math.atan2((to.y ?? groundOf(sim.world).surfaceAt(to.x, to.z)) - from.y - eye, Math.hypot(to.x - from.x, to.z - from.z)),
  };
  sim.send(Choose, { hand: 'right', spell }, { player });
  sim.send(Fly, { ...look, ...over, rightHand: true }, { player });
  sim.tick(1);
  sim.send(Fly, { ...look, ...over }, { player });
}

/** Level 3 with its middle made flat and dry. */
export async function plain(): Promise<Sim> {
  const sim = await arena();
  landOf(sim.world).level({ x: 0, z: 0, half: 140 }, 8, 0.8);
  put(sim, 0, 130);
  put(sim, 380, -380, 12, 1);
  sim.tick(1);
  return sim;
}
export const spawn = (sim: Sim, prefab: string, x: number, z: number, mana?: number): Entity => sim.world.instantiate(prefab,
  Transform.with({ position: Transform.schema.position.create().set(x, landOf(sim.world).surfaceAt(x, z), z) }), ...(mana === undefined ? [] : [Purse.with({ mana })]));
export const loose = (sim: Sim, x: number, z: number, mana: number, owner = NOBODY): Entity => {
  const e = dropGlobe(sim.world, { x, y: groundOf(sim.world).surfaceAt(x, z) + 1, z }, mana);
  sim.world.need(e, Globe).owner = owner;
  return e;
};
export const life = (sim: Sim, e = wizard(sim)) => sim.world.need(e, Life);
export const all = (sim: Sim, c: Parameters<Sim['world']['query']>[0]): Entity[] => [...sim.world.query(c).entities()];
export const between = (sim: Sim, a: Entity, b: Entity): number => Math.hypot(at(sim, a).x - at(sim, b).x, at(sim, a).z - at(sim, b).z);
/** Ticks, and checks the mana after each. */
export function run(sim: Sim, seconds: number, each?: () => void): void {
  const total = totalMana(sim.world);
  for (let i = 0; i < Math.round(seconds * SECOND); i++) {
    sim.tick();
    expect(totalMana(sim.world)).toBe(total);
    each?.();
  }
}
