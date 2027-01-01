// What the creatures share: how they find a wizard, and how they measure and cross the ground.

import { Transform, type Entity, type World } from 'display-engine/core';
import { castleRules, Castle } from './castle.ts';
import { canHurt, Life } from './harm.ts';
import { NOBODY } from './mana.ts';
import { isUnseen, Wizard } from './wizard.ts';

export interface Flat { x: number; z: number }

/** Metres between two places along the ground. */
export function flat(a: Flat, b: Flat): number {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.sqrt(x * x + z * z);
}

/** True for a wizard whom a creature can see and hurt now. Only `seesAll` finds one in a cloak. */
export const isPrey = (world: World, e: Entity, seesAll = false): boolean =>
  world.has(e, Wizard) && world.has(e, Life) && canHurt(world, e, NOBODY) && (seesAll || !isUnseen(world, e, NOBODY));

/** The nearest wizard whom a creature can see within so many metres, or 0. */
export function nearestPrey(world: World, at: Flat, within: number): Entity {
  let best = 0, least = within;
  for (const e of world.query(Wizard, Life)) {
    if (!isPrey(world, e)) continue;
    const d = flat(at, world.need(e, Transform).position);
    if (d < least) { best = e; least = d; }
  }
  return best;
}

/** True within a castle's square, or so many metres round it. */
export function onCastle(world: World, { x, z }: Flat, past = 0): boolean {
  const reach = castleRules(world).side / 2 + past;
  return world.query(Castle).entities().some((c) => {
    const { position } = world.need(c, Transform);
    return Math.max(Math.abs(position.x - x), Math.abs(position.z - z)) < reach;
  });
}

/** Moves a place toward another, by so many metres at most. Returns true once it is there. */
export function moveTo(at: Flat, to: Flat, most: number): boolean {
  const far = flat(at, to), k = far <= most ? 1 : most / far;
  at.x += (to.x - at.x) * k;
  at.z += (to.z - at.z) * k;
  return k === 1;
}
