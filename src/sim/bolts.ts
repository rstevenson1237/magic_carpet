// Bolts: the shots that Spark and Claim send out. A bolt flies to what it was aimed at, or straight on when it was aimed at nothing,
// until it hits something, meets the ground or has gone its range.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Castle, castleAt, groundOf } from './castle.ts';
import { Carpet } from './flight.ts';
import { canHurt, harm, isProof, Life } from './harm.ts';
import { Claimed, Globe, globeRadius, Purse } from './mana.ts';
import { leadTo, passes } from './shots.ts';
import { harmCastle } from './siege.ts';
import { Hands, SpellKind, type Spell } from './spells.ts';
import { claimHouse, harmHouse, House, isFoeHouse } from './village.ts';
import { isMirrored, isUnseen, Wizard } from './wizard.ts';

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

/** Raised when a mirror turns a shot back. */
export const Mirrored = defineEvent('shot-mirrored', { player: t.int(), at: t.vec3() });

interface Vec { x: number; y: number; z: number }

/** The houses that are not a player's own. */
function* housesOf(world: World, player: number): Generator<[Entity, Vec, number]> {
  for (const e of world.query(House)) {
    const house = world.need(e, House), { x, y, z } = world.need(e, Transform).position;
    if (isFoeHouse(house, player)) yield [e, { x, y: y + house.middle, z }, house.size];
  }
}

/** The things a spell can hit for a player, and how large each is. */
function* targetsOf(world: World, spell: Spell, player: number): Generator<[Entity, Vec, number]> {
  if (spell.claims) {
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), { mana } = world.need(e, Purse);
      if (globe.owner !== player && mana > 0) yield [e, world.need(e, Transform).position, globeRadius(globe, mana)];
    }
    yield* housesOf(world, player);
  } else {
    const wizards = spell.does === 'grapple' || spell.does === 'siphon';
    for (const e of world.query(Life, Transform)) {
      if (wizards && !world.has(e, Wizard)) continue;
      if (canHurt(world, e, player)) yield [e, world.need(e, Transform).position, world.need(e, Life).size];
    }
  }
}

/**
 * What a spell that wizard `e` casts now at a target would turn to, or 0: of the things near enough to the line of sight, the one nearest to it. How near
 * is near enough narrows with distance, from the spell's `assistNear` to its `assist` at the end of its range.
 */
export function findTarget(world: World, spell: Spell, e: Entity, eye: Vec, yaw: number, pitch: number): Entity {
  const level = sameCos(pitch);
  const dx = sameSin(yaw) * level, dy = sameSin(pitch), dz = sameCos(yaw) * level;
  const extra = Math.max(0, spell.assistNear - spell.assist) * (world.get(e, Hands)?.aimHelp ?? 0);
  const player = world.get(e, Wizard)?.player ?? 0;
  let best = 0, least = Infinity, leastMiddle = Infinity;
  for (const [other, at, size] of targetsOf(world, spell, player)) {
    if ((world.has(other, Wizard) && isUnseen(world, other, player)) || isProof(world, other, spell.does === 'arc')) continue;
    const x = at.x - eye.x, y = at.y - eye.y, z = at.z - eye.z;
    const along = x * dx + y * dy + z * dz;
    if (along <= 0 || along > spell.range) continue;
    const ox = x - dx * along, oy = y - dy * along, oz = z - dz * along;
    const middle = Math.sqrt(ox * ox + oy * oy + oz * oz);
    const off = sameAtan2(Math.max(0, middle - size), along);
    if (off > spell.assist + extra * (1 - along / spell.range)) continue;
    // Two things under the aim at once are told apart by their middles.
    const offMiddle = sameAtan2(middle, along);
    if (off < least || (off === least && offMiddle < leastMiddle)) { best = other; least = off; leastMiddle = offMiddle; }
  }
  return best;
}

export function launchBolt(world: World, id: string, spell: Spell, owner: number, eye: Vec, yaw: number, pitch: number, target: Entity): void {
  const level = sameCos(pitch) * spell.speed;
  const velocity = Bolt.schema.velocity.create().set(sameSin(yaw) * level, sameSin(pitch) * spell.speed, sameCos(yaw) * level);
  // A bolt does not turn after a wizard: it goes where they will be if they fly on as they are, so a turn dodges it.
  if (world.has(target, Carpet)) velocity.copy(leadTo(world, eye, target, spell.speed) as typeof velocity);
  // From the wizard's hands, just below the eyes.
  const position = Transform.schema.position.create().set(eye.x, eye.y - 0.6, eye.z);
  world.instantiate(spell.bolt, Transform.with({ position }), Bolt.with({ spell: id, owner, target, velocity, left: spell.range * 1.2 }));
}

/** Where a bolt flies to hit a thing: a house stands on a tall footing. */
function placeOf(world: World, e: Entity): Vec | undefined {
  const at = world.get(e, Transform)?.position, house = world.get(e, House);
  return at === undefined || house === undefined ? at : { x: at.x, y: at.y + house.middle, z: at.z };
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
      const goal = placeOf(world, bolt.target);
      if (goal !== undefined && !world.has(bolt.target, Carpet)) {
        const x = goal.x - at.x, y = goal.y - at.y, z = goal.z - at.z;
        const far = Math.sqrt(x * x + y * y + z * z);
        if (far > 0.01) v.set((x / far) * spell.speed, (y / far) * spell.speed, (z / far) * spell.speed);
      }
      let hit = 0, when = 2;
      for (const [other, place, size] of targetsOf(world, spell, bolt.owner)) {
        const [off, k] = passes(at, v, dt, place);
        if (off <= size + spell.radius && k < when) { hit = other; when = k; }
      }
      // Spark never turns to a house, but it burns one that it runs into.
      if (!spell.claims) for (const [other, place, size] of housesOf(world, bolt.owner)) {
        const [off, k] = passes(at, v, dt, place);
        if (off <= size && k < when) { hit = other; when = k; }
      }
      const step = Math.min(1, when) * dt;
      at.set(at.x + v.x * step, at.y + v.y * step, at.z + v.z * step);
      bolt.left -= spell.speed * step;
      if (hit !== 0 && !spell.claims && isMirrored(world, hit)) {
        // It goes back the way it came, and is the mirror's now. Who shot it can still move out of its way.
        bolt.owner = world.need(hit, Wizard).player;
        bolt.target = 0;
        bolt.left = spell.range * 1.2;
        v.set(-v.x, -v.y, -v.z);
        world.emit(Mirrored, { player: bolt.owner, at: at.clone() });
        continue;
      }
      if (hit !== 0) strike(world, bolt, spell, hit);
      const grounded = hit === 0 && at.y <= ground.surfaceAt(at.x, at.z);
      if (grounded && spell.castleHarm > 0) {
        const castle = castleAt(world, at.x, at.z);
        if (castle !== 0 && world.need(castle, Castle).owner !== bolt.owner) harmCastle(world, castle, spell.castleHarm, bolt.owner);
      }
      if (hit !== 0 || grounded) world.emit(BoltHit, { spell: bolt.spell, owner: bolt.owner, target: hit, at: at.clone() });
      if (hit !== 0 || grounded || bolt.left <= 0) world.despawn(e);
    }
  },
});

function strike(world: World, bolt: DataOf<typeof Bolt.schema>, spell: Spell, target: Entity): void {
  if (world.has(target, House)) {
    if (spell.claims) claimHouse(world, target, bolt.owner);
    else harmHouse(world, target, spell.harm);
    return;
  }
  if (!spell.claims) {
    // What dies here is taken away by the system that owns it, which reads its points.
    harm(world, target, spell.harm, bolt.owner);
    return;
  }
  const globe = world.need(target, Globe);
  globe.owner = bolt.owner;
  // Its new owner's castle may be near, and the last one's lets go.
  globe.ashore = globe.drawn = false;
  globe.adrift = 0;
  world.emit(Claimed, { player: bolt.owner, mana: world.need(target, Purse).mana, at: world.need(target, Transform).position.clone() });
}
