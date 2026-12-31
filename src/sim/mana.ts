// The mana of a level. It is never made or destroyed: everything that holds some has a `Purse`, whole numbers move from purse to
// purse, and the sum of all purses is the same on every tick (docs/PLAN.md, "Mana").

import {
  defineComponent, defineEvent, defineSystem, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { groundOf } from './castle.ts';

/** The player number of a globe that nobody has claimed. */
export const NOBODY = -1;

/** Mana that counts toward the level's total: in a creature, a globe, a balloon or a castle. */
export const Purse = defineComponent('Purse', { mana: t.int(0).state() }, { args: ['mana'] });

/** Loose mana. It falls to the ground or the water and lies there. */
export const Globe = defineComponent('Globe', {
  /** The radius in metres of a globe of 1 mana. It grows with the square root of what it holds. */
  size: t.num(0.25),
  /** Metres a second squared that it falls. */
  gravity: t.num(12),
  owner: t.int(NOBODY).state(),
  /** Metres a second that it falls now. */
  fall: t.num(0).state(),
  /** True while the water carries it to its owner's castle. Balloons fetch the others first. */
  drifting: t.bool(false).state(),
  /** Ticks that it has lain in water with no way home. */
  adrift: t.int(0).state(),
  /** Where it washes ashore, once it has lain there long enough. */
  ashore: t.bool(false).state(),
  shore: t.vec3().state(),
  /** Gather: until this tick it flies to `pullTo`, for player `pulledBy`. */
  pulledUntil: t.int(0).state(),
  pulledBy: t.int(NOBODY).state(),
  pullTo: t.vec3().state(),
});

/** Raised when a wizard makes a globe theirs. */
export const Claimed = defineEvent('mana-claimed', { player: t.int(), mana: t.int(), at: t.vec3() });

export const globeRadius = (globe: DataOf<typeof Globe.schema>, mana: number): number => globe.size * Math.sqrt(mana);

/** All the mana in the level. */
export function totalMana(world: World): number {
  let sum = 0;
  for (const e of world.query(Purse)) sum += world.need(e, Purse).mana;
  return sum;
}

/** Takes up to `most` out of a purse and returns what came out. The caller must put it in another. */
export function takeMana(world: World, from: Entity, most: number): number {
  const purse = world.need(from, Purse);
  const taken = Math.min(most, purse.mana);
  purse.mana -= taken;
  return taken;
}

/** Drops mana as a globe that anyone can claim, and returns it. */
export function dropGlobe(world: World, at: { x: number; y: number; z: number }, mana: number): Entity {
  const place = Transform.schema.position.create().set(at.x, at.y, at.z);
  return world.instantiate('globe', Transform.with({ position: place }), Purse.with({ mana }));
}

export const globeSystem = defineSystem({
  name: 'globes',
  stage: 'after',
  run(world, dt) {
    const ground = groundOf(world);
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), { position } = world.need(e, Transform);
      const rest = ground.surfaceAt(position.x, position.z) + globeRadius(globe, world.need(e, Purse).mana);
      if (position.y <= rest) {
        globe.fall = 0;
        position.y = rest;
        continue;
      }
      globe.fall += globe.gravity * dt;
      position.y = Math.max(rest, position.y - globe.fall * dt);
    }
  },
});
