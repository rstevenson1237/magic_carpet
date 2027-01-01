// Balloons: they fly from the castle to globes its wizard has claimed, fill up, and bring the mana home. Over a full castle they wait
// with their cargo, one above the other, until it grows.

import {
  defineComponent, defineEvent, defineSystem, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { Castle, groundOf, levelRecord, roomIn, type Ground } from './castle.ts';
import { Life } from './harm.ts';
import { dropGlobe, Globe, globeRadius, Purse, takeMana } from './mana.ts';

export const Balloon = defineComponent('Balloon', {
  /** Metres a second along the ground, and up or down. */
  speed: t.num(8),
  climb: t.num(6),
  /** The most mana it carries. */
  carries: t.int(40),
  /** Metres it keeps above what it flies over, and above a globe or castle as it loads or unloads. */
  cruise: t.num(14),
  hang: t.num(4),
  /** Metres between two that wait over a full castle. */
  queue: t.num(6),
  /** Its castle, and the globe it is flying to. */
  home: t.entity(),
  target: t.entity(),
  /** The player whose it is. */
  owner: t.int(0).state(),
});

/** Raised when mana reaches a castle, in a balloon or drawn in by the castle itself. */
export const Banked = defineEvent('mana-banked', { owner: t.int(), mana: t.int(), by: t.oneOf('balloon', 'castle'), at: t.vec3() });

/** Sends out a balloon for each that a castle's level allows and that is not in the air. */
export const launchSystem = defineSystem({
  name: 'launch-balloons',
  stage: 'before',
  run(world) {
    for (const c of world.query(Castle)) {
      const castle = world.need(c, Castle);
      if (castle.waiting.some((tick) => tick <= world.tick)) castle.waiting = castle.waiting.filter((tick) => tick > world.tick);
      const balloons = levelRecord(world, castle.level).balloons - castle.waiting.length;
      const out = world.query(Balloon).entities().filter((e) => world.need(e, Balloon).home === c).length;
      const { x, z } = world.need(c, Transform).position;
      const position = Transform.schema.position.create().set(x, groundOf(world).surfaceAt(x, z) + 2, z);
      for (let i = out; i < balloons; i++) world.instantiate('balloon', Transform.with({ position }), Balloon.with({ home: c, owner: castle.owner }));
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
      if (castle === undefined) {
        // Its castle has fallen: it goes too, and drops what it carried.
        const cargo = takeMana(world, e, Infinity);
        if (cargo > 0) dropGlobe(world, at, cargo);
        world.despawn(e);
        continue;
      }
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
      } else if (flyTo(ground, b, at, home.x, home.z, ground.surfaceAt(home.x, home.z) + b.hang + waitsAt(world, e, b) * b.queue, dt)) {
        const life = world.get(e, Life);
        if (life !== undefined) life.points = life.most;
        // A castle that lost a level has more balloons than it can keep.
        const { balloons } = levelRecord(world, castle.level);
        if (hold.mana === 0 && world.query(Balloon).entities().filter((o) => world.need(o, Balloon).home === b.home).length > balloons) world.despawn(e);
        if (hold.mana === 0) continue;
        const mana = takeMana(world, e, roomIn(world, b.home));
        if (mana === 0) continue;
        world.need(b.home, Purse).mana += mana;
        world.emit(Banked, { owner: castle.owner, mana, by: 'balloon', at: at.clone() });
      }
    }
  },
});

/** How many balloons with cargo wait below this one. 0 when the castle can take some in. */
function waitsAt(world: World, e: Entity, { home }: DataOf<typeof Balloon.schema>): number {
  if (roomIn(world, home) > 0) return 0;
  return world.query(Balloon, Purse).entities().filter((o) => o < e && world.need(o, Balloon).home === home && world.need(o, Purse).mana > 0).length;
}

/** True for a globe that a player's balloon can fetch. What their castle draws in needs none. */
function canLoad(world: World, globe: Entity, owner: number): boolean {
  const found = world.get(globe, Globe);
  return found !== undefined && found.owner === owner && !found.drawn && world.need(globe, Purse).mana > 0;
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
