// Shots that can be dodged: arrows from castles, fire from creatures, and the rocks that a firemount throws. Spells have bolts, in bolts.ts.

import { defineComponent, defineEvent, defineKind, defineSystem, t, Transform, type Entity, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Mirrored } from './bolts.ts';
import { Castle, groundOf, halfOf } from './castle.ts';
import { Carpet } from './flight.ts';
import { blast, canHurt, Creature, harm, Life, Struck } from './harm.ts';
import { landOf } from './land.ts';
import { NOBODY } from './mana.ts';
import { harmCastle } from './siege.ts';
import { harmHouse, House, isFoeHouse } from './village.ts';
import { isMirrored, Wizard } from './wizard.ts';

/** One kind of shot. */
export const ShotKind = defineKind('shot', {
  prefab: t.ref('prefab', ''),
  /** Metres a second, the metres it goes, and how near it must pass to hit. */
  speed: t.num(40),
  range: t.num(100),
  radius: t.num(0.8),
  harm: t.num(2),
  /** Harm to a castle, when it is not the same, and to a village house. Shots that do a house no harm fly past it. */
  castleHarm: t.maybe(t.num()),
  houseHarm: t.num(0),
  /** The undead that rise from a house that it burns down. */
  raises: t.ref('undead', ''),
  /** Metres that the aim may be off, to any side, for every 100 metres of distance. */
  spread: t.num(0),
  /** Metres a second squared that it falls, and the metres within which it bursts where it ends. */
  gravity: t.num(0),
  burst: t.num(0),
  effect: t.ref('effect', ''),
});

export const Shot = defineComponent('Shot', {
  shot: t.ref('shot').state(),
  owner: t.int(0).state(),
  velocity: t.vec3().state(),
  left: t.num(0).state(),
  /** A castle that it does not harm: the one that a firemount throws it out of. */
  spares: t.entity(),
  /** For a soldier's arrow: the tick in which the soldier falls apart, and those with it that its arrow raises. */
  until: t.int(0).state(),
});

/** Raised where a shot hits something or the ground. */
export const ShotHit = defineEvent('shot-hit', { shot: t.str(), at: t.vec3() });

interface Vec { x: number; y: number; z: number }

/** The nearest that a step from `at` along `v` passes to a point, and how far along the step that is, from 0 to 1. */
export function passes(at: Vec, v: Vec, dt: number, to: Vec): [number, number] {
  const sx = v.x * dt, sy = v.y * dt, sz = v.z * dt;
  const x = to.x - at.x, y = to.y - at.y, z = to.z - at.z;
  const length2 = sx * sx + sy * sy + sz * sz;
  const k = length2 > 0 ? Math.max(0, Math.min(1, (x * sx + y * sy + z * sz) / length2)) : 0;
  const ox = x - sx * k, oy = y - sy * k, oz = z - sz * k;
  return [Math.sqrt(ox * ox + oy * oy + oz * oz), k];
}

/** Where a shot is aimed: at a thing's middle, a house above its footing, or the nearest of a castle's walls. */
export function aimPoint(world: World, e: Entity, from: { x: number; z: number }): Vec {
  const { x, y, z } = world.need(e, Transform).position, castle = world.get(e, Castle);
  if (castle === undefined) return { x, y: y + (world.get(e, House)?.middle ?? 0), z };
  const half = halfOf(world, castle) - 2;
  return { x: Math.max(x - half, Math.min(x + half, from.x)), y: y + 3, z: Math.max(z - half, Math.min(z + half, from.z)) };
}

/** The velocity that takes a shot from `from` to where a target will be if it goes on as it is. */
export function leadTo(world: World, from: Vec, target: Entity, speed: number): Vec {
  const to = aimPoint(world, target, from), v = world.get(target, Carpet)?.velocity ?? world.get(target, Creature)?.velocity;
  let x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  if (v !== undefined) {
    // Twice is near enough: the second look uses the time that the first gave.
    for (let i = 0; i < 2; i++) {
      const time = Math.sqrt(x * x + y * y + z * z) / speed;
      x = to.x + v.x * time - from.x;
      y = to.y + v.y * time - from.y;
      z = to.z + v.z * time - from.z;
    }
  }
  const far = Math.max(0.01, Math.sqrt(x * x + y * y + z * z));
  return { x: (x / far) * speed, y: (y / far) * speed, z: (z / far) * speed };
}

/** A creature or a castle looses a shot at a target. `until` is for a soldier's: see `Shot`. Only inside a system. */
export function fireShot(world: World, id: string, owner: number, by: Entity, from: Vec, target: Entity, until = 0): void {
  const shot = contentOf(world).content.get(ShotKind, id);
  const v = leadTo(world, from, target, shot.speed);
  const off = (): number => (world.random() * 2 - 1) * (shot.spread / 100) * shot.speed;
  throwShot(world, id, owner, from, { x: v.x + off(), y: v.y + off() * 0.5, z: v.z + off() }, 0, until);
  world.emit(Struck, { by, at: Transform.schema.position.create().set(from.x, from.y, from.z) });
}

/** Sends a shot off with a velocity. Only inside a system. */
export function throwShot(world: World, id: string, owner: number, from: Vec, v: Vec, spares: Entity = 0, until = 0): void {
  const shot = contentOf(world).content.get(ShotKind, id);
  const velocity = Shot.schema.velocity.create().set(v.x, v.y, v.z);
  const position = Transform.schema.position.create().set(from.x, from.y, from.z);
  world.instantiate(shot.prefab, Transform.with({ position }), Shot.with({ shot: id, owner, velocity, left: shot.range, spares, until }));
}

export const shotSystem = defineSystem({
  name: 'shots',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    const { content } = contentOf(world);
    if (world.query(Shot).size === 0) return;
    const land = landOf(world), ground = groundOf(world);
    for (const e of world.query(Shot)) {
      const shot = world.need(e, Shot), kind = content.get(ShotKind, shot.shot), at = world.need(e, Transform).position;
      shot.velocity.y -= kind.gravity * dt;
      let hit = 0, when = 2;
      for (const other of world.query(Life, Transform)) {
        if (!canHurt(world, other, shot.owner)) continue;
        const [off, k] = passes(at, shot.velocity, dt, world.need(other, Transform).position);
        if (off <= world.need(other, Life).size + kind.radius && k < when) { hit = other; when = k; }
      }
      if (kind.houseHarm > 0) for (const other of world.query(House)) {
        const house = world.need(other, House);
        // A wizard's soldiers leave the houses that nobody has claimed alone.
        if (!isFoeHouse(house, shot.owner) || (house.owner === NOBODY && shot.owner !== NOBODY)) continue;
        const [off, k] = passes(at, shot.velocity, dt, aimPoint(world, other, at));
        if (off <= house.size && k < when) { hit = other; when = k; }
      }
      const step = Math.min(1, when) * dt;
      at.set(at.x + shot.velocity.x * step, at.y + shot.velocity.y * step, at.z + shot.velocity.z * step);
      shot.left -= kind.speed * step;
      if (hit !== 0 && isMirrored(world, hit)) {
        shot.owner = world.need(hit, Wizard).player;
        shot.left = kind.range;
        shot.velocity.set(-shot.velocity.x, -shot.velocity.y, -shot.velocity.z);
        world.emit(Mirrored, { player: shot.owner, at: at.clone() });
        continue;
      }
      let ended = hit !== 0 || at.y <= land.surfaceAt(at.x, at.z);
      if (hit !== 0) {
        const house = world.get(hit, House);
        if (house !== undefined) {
          harmHouse(world, hit, kind.houseHarm);
          if (house.health <= 0) Object.assign(house, { raises: kind.raises, raisesFor: shot.owner, raisesUntil: shot.until });
        } else if (kind.burst === 0) harm(world, hit, kind.harm, shot.owner);
      }
      // An arrow flies out through its own castle. Another's castle stops it.
      else for (const c of world.query(Castle)) {
        const p = world.need(c, Transform).position, half = halfOf(world, world.need(c, Castle));
        if (world.need(c, Castle).owner === shot.owner || c === shot.spares || Math.max(Math.abs(at.x - p.x), Math.abs(at.z - p.z)) > half) continue;
        if (at.y > ground.surfaceAt(at.x, at.z)) continue;
        if (kind.burst === 0) harmCastle(world, c, kind.castleHarm ?? kind.harm, shot.owner);
        ended = true;
      }
      if (ended && kind.burst > 0) blast(world, at, kind.burst, kind.harm, shot.owner, shot.spares);
      if (ended) world.emit(ShotHit, { shot: shot.shot, at: at.clone() });
      if (ended || shot.left <= 0) world.despawn(e);
    }
  },
});
