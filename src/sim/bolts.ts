// Bolts: the shots that Spark and Claim send out. A bolt flies to what it was aimed at, or straight on when it was aimed at nothing,
// until it hits something, meets the ground or has gone its range.

import {
  defineComponent, defineEvent, defineSystem, sameCos, sameSin, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { groundOf } from './castle.ts';
import { Claimed, Globe, globeRadius, Purse } from './mana.ts';
import { SpellKind, type Spell } from './spells.ts';

/** A creature that shots can hurt. */
export const Life = defineComponent('Life', {
  points: t.num(5).state(),
  /** Metres from its middle that count as a hit. */
  size: t.num(0.8),
});

export const Bolt = defineComponent('Bolt', {
  spell: t.ref('spell').state(),
  owner: t.int(0).state(),
  target: t.entity(),
  velocity: t.vec3().state(),
  /** Metres it can still go. */
  left: t.num(0).state(),
});

/** Raised where a bolt ends: at `target`, or at the ground when `target` is 0. */
export const BoltHit = defineEvent('bolt-hit', { spell: t.str(), owner: t.int(), target: t.entity(), at: t.vec3() });

interface Vec { x: number; y: number; z: number }

/** The things a spell can hit for a player, and how large each is. */
function* targetsOf(world: World, spell: Spell, player: number): Generator<[Entity, Vec, number]> {
  if (spell.claims) {
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), { mana } = world.need(e, Purse);
      if (globe.owner !== player && mana > 0) yield [e, world.need(e, Transform).position, globeRadius(globe, mana)];
    }
  } else {
    for (const e of world.query(Life)) {
      const life = world.need(e, Life);
      if (life.points > 0) yield [e, world.need(e, Transform).position, life.size];
    }
  }
}

/** What a bolt cast now would turn to: the thing nearest to the line of sight, or 0. */
export function findTarget(world: World, spell: Spell, player: number, eye: Vec, yaw: number, pitch: number): Entity {
  const level = sameCos(pitch);
  const dx = sameSin(yaw) * level, dy = sameSin(pitch), dz = sameCos(yaw) * level;
  // The tangent of a small angle is near enough the angle.
  let best = 0, least = spell.assist;
  for (const [e, at, size] of targetsOf(world, spell, player)) {
    const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z;
    const along = x * dx + y * dy + z * dz;
    if (along <= 0 || along > spell.range) continue;
    const ox = x - dx * along, oy = y - dy * along, oz = z - dz * along;
    const off = Math.max(0, Math.sqrt(ox * ox + oy * oy + oz * oz) - size) / along;
    if (off < least) { best = e; least = off; }
  }
  return best;
}

export function launchBolt(world: World, id: string, spell: Spell, owner: number, eye: Vec, yaw: number, pitch: number, target: Entity): void {
  const level = sameCos(pitch) * spell.speed;
  const velocity = Bolt.schema.velocity.create().set(sameSin(yaw) * level, sameSin(pitch) * spell.speed, sameCos(yaw) * level);
  // From the wizard's hands, just below the eyes.
  const position = Transform.schema.position.create().set(eye.x, eye.y - 0.6, eye.z);
  world.instantiate(spell.bolt, Transform.with({ position }), Bolt.with({ spell: id, owner, target, velocity, left: spell.range * 1.2 }));
}

/** The nearest that a step from `at` along `v` passes to a point, and how far along the step that is, from 0 to 1. */
function passes(at: Vec, v: Vec, dt: number, to: Vec): [number, number] {
  const sx = v.x * dt, sy = v.y * dt, sz = v.z * dt;
  const x = to.x - at.x, y = to.y - at.y, z = to.z - at.z;
  const length2 = sx * sx + sy * sy + sz * sz;
  const k = length2 > 0 ? Math.max(0, Math.min(1, (x * sx + y * sy + z * sz) / length2)) : 0;
  const ox = x - sx * k, oy = y - sy * k, oz = z - sz * k;
  return [Math.sqrt(ox * ox + oy * oy + oz * oz), k];
}

export const boltSystem = defineSystem({
  name: 'bolts',
  stage: 'step',
  after: ['cast'],
  run(world, dt) {
    const { content } = contentOf(world);
    const ground = groundOf(world);
    for (const e of world.query(Bolt)) {
      const bolt = world.need(e, Bolt), at = world.need(e, Transform).position;
      const spell = content.get(SpellKind, bolt.spell);
      const v = bolt.velocity;
      const goal = world.get(bolt.target, Transform)?.position;
      if (goal !== undefined) {
        const x = goal.x - at.x, y = goal.y - at.y, z = goal.z - at.z;
        const far = Math.sqrt(x * x + y * y + z * z);
        if (far > 0.01) v.set((x / far) * spell.speed, (y / far) * spell.speed, (z / far) * spell.speed);
      }
      let hit = 0, when = 2;
      for (const [other, place, size] of targetsOf(world, spell, bolt.owner)) {
        const [off, k] = passes(at, v, dt, place);
        if (off <= size + spell.radius && k < when) { hit = other; when = k; }
      }
      const step = Math.min(1, when) * dt;
      at.set(at.x + v.x * step, at.y + v.y * step, at.z + v.z * step);
      bolt.left -= spell.speed * step;
      if (hit !== 0) strike(world, bolt, spell, hit);
      const grounded = hit === 0 && at.y <= ground.surfaceAt(at.x, at.z);
      if (hit !== 0 || grounded) world.emit(BoltHit, { spell: bolt.spell, owner: bolt.owner, target: hit, at: at.clone() });
      if (hit !== 0 || grounded || bolt.left <= 0) world.despawn(e);
    }
  },
});

function strike(world: World, bolt: DataOf<typeof Bolt.schema>, spell: Spell, target: Entity): void {
  if (!spell.claims) {
    // What dies here is taken away by the system that owns it, which reads its points.
    world.need(target, Life).points -= spell.harm;
    return;
  }
  world.need(target, Globe).owner = bolt.owner;
  world.emit(Claimed, { player: bolt.owner, mana: world.need(target, Purse).mana, at: world.need(target, Transform).position.clone() });
}
