// What the creatures share: how they find a wizard, how they measure and cross the ground, and how they fly.

import { sameAtan2, setYaw, Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { Castle, groundOf, halfOf } from './castle.ts';
import { canHurt, Life } from './harm.ts';
import { landOf } from './land.ts';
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
  return world.query(Castle).entities().some((c) => {
    const { position } = world.need(c, Transform);
    return Math.max(Math.abs(position.x - x), Math.abs(position.z - z)) < halfOf(world, world.need(c, Castle)) + past;
  });
}

/** Moves a place toward another, by so many metres at most. Returns true once it is there. */
export function moveTo(at: Flat, to: Flat, most: number): boolean {
  const far = flat(at, to), k = far <= most ? 1 : most / far;
  at.x += (to.x - at.x) * k;
  at.z += (to.z - at.z) * k;
  return k === 1;
}

/** Flies one tick toward a place at height `y`, facing the way it goes. On a long way it keeps `clear` metres above the land between. */
export function flyTo(world: World, place: DataOf<typeof Transform.schema>, to: Flat, y: number, speed: number, clear: number, dt: number): void {
  const at = place.position, far = flat(at, to), ground = groundOf(world);
  if (far > 1) setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
  moveTo(at, to, speed * dt);
  const under = ground.surfaceAt(at.x, at.z), want = far > 20 ? Math.max(y, under + clear) : y;
  at.y = Math.max(under, at.y + Math.max(-speed * dt, Math.min(speed * dt, want - at.y)));
}

/** The highest ground within so many metres of a place where `allows` is true, or undefined when there is none. */
export function highestGround(world: World, home: Flat, within: number, allows: (at: Flat) => boolean): { x: number; y: number; z: number } | undefined {
  const { posts, heights, step, size } = landOf(world);
  const along = (v: number): number => Math.max(1, Math.min(posts - 2, Math.round((v + size / 2) / step)));
  let top = -Infinity, best: Flat | undefined;
  for (let pz = along(home.z - within); pz <= along(home.z + within); pz++) {
    for (let px = along(home.x - within); px <= along(home.x + within); px++) {
      const height = heights[pz * posts + px]!;
      if (height <= top) continue;
      const at = { x: px * step - size / 2, z: pz * step - size / 2 };
      if (flat(at, home) > within || !allows(at)) continue;
      top = height;
      best = at;
    }
  }
  return best === undefined ? undefined : { x: best.x, y: top / 100, z: best.z };
}
