// Balloons: they fly from the castle to globes its wizard has claimed, fill up, and bring the mana home.

import {
  defineComponent, defineEvent, defineSystem, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { Castle, groundOf, levelRecord, type Ground } from './castle.ts';
import { Globe, globeRadius, Purse, takeMana } from './mana.ts';

export const Balloon = defineComponent('Balloon', {
  /** Metres a second along the ground, and up or down. */
  speed: t.num(8),
  climb: t.num(6),
  /** The most mana it carries. */
  carries: t.int(40),
  /** Metres it keeps above what it flies over, and above a globe or castle as it loads or unloads. */
  cruise: t.num(14),
  hang: t.num(4),
  /** Its castle, and the globe it is flying to. */
  home: t.entity(),
  target: t.entity(),
});

/** Raised when a balloon brings mana to its castle. */
export const Banked = defineEvent('mana-banked', { owner: t.int(), mana: t.int(), at: t.vec3() });

/** Sends out a balloon for each that a castle's level allows and that is not in the air. */
export const launchSystem = defineSystem({
  name: 'launch-balloons',
  stage: 'before',
  run(world) {
    for (const c of world.query(Castle)) {
      const { balloons } = levelRecord(world, world.need(c, Castle).level);
      const out = world.query(Balloon).entities().filter((e) => world.need(e, Balloon).home === c).length;
      const { x, z } = world.need(c, Transform).position;
      const position = Transform.schema.position.create().set(x, groundOf(world).surfaceAt(x, z) + 2, z);
      for (let i = out; i < balloons; i++) world.instantiate('balloon', Transform.with({ position }), Balloon.with({ home: c }));
    }
  },
});

export const balloonSystem = defineSystem({
  name: 'balloons',
  stage: 'after',
  after: ['globes'],
  run(world, dt) {
    const ground = groundOf(world);
    /** Globes that another balloon will empty. */
    const taken = new Set<Entity>();
    for (const e of world.query(Balloon)) {
      const { target, carries } = world.need(e, Balloon);
      if ((world.get(target, Purse)?.mana ?? 0) <= carries) taken.add(target);
    }
    for (const e of world.query(Balloon, Purse)) {
      const b = world.need(e, Balloon), hold = world.need(e, Purse), at = world.need(e, Transform).position;
      const castle = world.get(b.home, Castle);
      if (castle === undefined) continue;
      const home = world.need(b.home, Transform).position;
      if (!canLoad(world, b.target, castle.owner)) b.target = 0;
      if (b.target === 0 && hold.mana < b.carries) {
        b.target = nearestGlobe(world, castle.owner, at, taken, hold.mana > 0 ? distance(at, home) : Infinity);
        if ((world.get(b.target, Purse)?.mana ?? 0) <= b.carries) taken.add(b.target);
      }
      if (b.target !== 0) {
        const globe = world.need(b.target, Transform).position;
        const top = globe.y + globeRadius(world.need(b.target, Globe), world.need(b.target, Purse).mana);
        if (!flyTo(ground, b, at, globe.x, globe.z, top + b.hang, dt)) continue;
        hold.mana += takeMana(world, b.target, b.carries - hold.mana);
        if (world.need(b.target, Purse).mana === 0) world.despawn(b.target);
        b.target = 0;
      } else if (flyTo(ground, b, at, home.x, home.z, ground.surfaceAt(home.x, home.z) + b.hang, dt) && hold.mana > 0) {
        const mana = takeMana(world, e, hold.mana);
        world.need(b.home, Purse).mana += mana;
        world.emit(Banked, { owner: castle.owner, mana, at: at.clone() });
      }
    }
  },
});

function canLoad(world: World, globe: Entity, owner: number): boolean {
  return world.get(globe, Globe)?.owner === owner && world.need(globe, Purse).mana > 0;
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.sqrt(x * x + z * z);
};

/** The nearest globe of a player's that no other balloon will empty, nearer than `within` metres, or 0. */
function nearestGlobe(world: World, owner: number, at: { x: number; z: number }, taken: ReadonlySet<Entity>, within: number): Entity {
  let best = 0, least = within;
  for (const e of world.query(Globe, Purse)) {
    if (taken.has(e) || !canLoad(world, e, owner)) continue;
    const d = distance(at, world.need(e, Transform).position);
    if (d < least) { best = e; least = d; }
  }
  return best;
}

/** Flies one tick toward a place, high until it is near. Returns true once there. */
function flyTo(ground: Ground, b: DataOf<typeof Balloon.schema>, at: { x: number; y: number; z: number }, x: number, z: number, y: number,
  dt: number): boolean {
  const dx = x - at.x, dz = z - at.z, far = Math.sqrt(dx * dx + dz * dz);
  const step = Math.min(far, b.speed * dt);
  const ux = far > 0 ? dx / far : 0, uz = far > 0 ? dz / far : 0;
  // It looks two seconds ahead for higher land, and starts down in time to arrive at the right height.
  let over = ground.surfaceAt(at.x, at.z);
  const here = over;
  for (const s of [b.speed, b.speed * 2]) over = Math.max(over, ground.surfaceAt(at.x + ux * Math.min(s, far), at.z + uz * Math.min(s, far)));
  const down = (b.cruise * b.speed) / b.climb;
  const want = Math.max(here + b.hang, far < down ? y : over + b.cruise);
  at.x += ux * step;
  at.z += uz * step;
  at.y += Math.max(-b.climb * dt, Math.min(b.climb * dt, want - at.y));
  return far <= 1 && Math.abs(at.y - y) < 0.5;
}
