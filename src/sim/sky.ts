// What comes down from the sky: burning rocks, from Skyfall and from standing stones, and Squall's storm.

import { defineComponent, defineEvent, defineSystem, sameCos, sameSin, t, Transform, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { castleHeight, castleRules, Castle, groundOf } from './castle.ts';
import { blast, canHurt, harm, Life } from './harm.ts';
import { landOf } from './land.ts';
import { shapeLand } from './shaping.ts';
import { harmCastle } from './siege.ts';
import { SpellKind } from './spells.ts';
import { harmHouse, House, isFoeHouse } from './village.ts';

/** A burning rock on its way down. */
export const Rock = defineComponent('Rock', {
  spell: t.ref('spell').state(),
  owner: t.int(0).state(),
  /** Metres a second. */
  speed: t.num(30).state(),
});

/** Raised where a rock lands. */
export const RockLanded = defineEvent('rock-landed', { spell: t.str(), owner: t.int(), at: t.vec3() });

/** A storm. It rolls the way it was sent, and once in a while it strikes an enemy under it. */
export const Storm = defineComponent('Storm', {
  /** Metres a second that it rolls, and seconds between strikes. */
  speed: t.num(3),
  every: t.num(1),
  /** Land that rises this many metres ahead of it stops it. */
  climbs: t.num(6),
  /** Metres that it keeps above what is under it. */
  height: t.num(34),
  spell: t.ref('spell').state(),
  owner: t.int(0).state(),
  yaw: t.num(0).state(),
  from: t.int(0).state(),
  until: t.int(0).state(),
});

/** Raised when a storm strikes: from the cloud at `from` to what it hit at `at`. */
export const StormStruck = defineEvent('storm-struck', { spell: t.str(), owner: t.int(), from: t.vec3(), at: t.vec3() });

/** Sends a rock down on a place, as a spell of the kind `rock` says. Only inside a system. */
export function dropRock(world: World, id: string, owner: number, at: { x: number; z: number }): void {
  const { drop, delay } = contentOf(world).content.get(SpellKind, id);
  const position = Transform.schema.position.create().set(at.x, groundOf(world).surfaceAt(at.x, at.z) + drop, at.z);
  world.instantiate('skyfall-rock', Transform.with({ position }), Rock.with({ spell: id, owner, speed: drop / delay }));
}

export const skyfallSystem = defineSystem({
  name: 'skyfall',
  stage: 'step',
  after: ['cast'],
  run(world, dt) {
    for (const e of world.query(Rock)) {
      const rock = world.need(e, Rock), at = world.need(e, Transform).position;
      at.y -= rock.speed * dt;
      const ground = groundOf(world).surfaceAt(at.x, at.z);
      if (at.y > ground) continue;
      at.y = ground;
      world.despawn(e);
      const spell = contentOf(world).content.get(SpellKind, rock.spell);
      blast(world, at, spell.radius, spell.harm, rock.owner);
      if (spell.tool !== '') shapeLand(world, 0, spell.tool, at, 0);
      world.emit(RockLanded, { spell: rock.spell, owner: rock.owner, at: at.clone() });
    }
  },
});

export const squallSystem = defineSystem({
  name: 'squall',
  stage: 'step',
  after: ['cast'],
  run(world, dt) {
    for (const e of world.query(Storm)) {
      const storm = world.need(e, Storm), at = world.need(e, Transform).position;
      if (world.tick >= storm.until) {
        world.despawn(e);
        continue;
      }
      roll(world, storm, at, dt);
      const every = Math.max(1, Math.round(storm.every / dt));
      if ((world.tick - storm.from) % every === every - 1) strikeTallest(world, storm.spell, storm.owner, at);
    }
  },
});

function roll(world: World, storm: { speed: number; climbs: number; height: number; yaw: number }, at: { x: number; y: number; z: number }, dt: number): void {
  const land = landOf(world), s = sameSin(storm.yaw), c = sameCos(storm.yaw);
  const here = land.surfaceAt(at.x, at.z);
  let blocked = false;
  for (const ahead of [4, 8, 12]) blocked ||= land.surfaceAt(at.x + s * ahead, at.z + c * ahead) - here > storm.climbs;
  if (!blocked) {
    at.x += s * storm.speed * dt;
    at.z += c * storm.speed * dt;
  }
  at.y += (groundOf(world).surfaceAt(at.x, at.z) + storm.height - at.y) * Math.min(1, 2 * dt);
}

/** Strikes an enemy within the spell's radius along the ground: a castle first, whose spire draws the lightning, and else the highest thing. */
function strikeTallest(world: World, id: string, owner: number, from: { x: number; y: number; z: number }): void {
  const spell = contentOf(world).content.get(SpellKind, id);
  let best = 0, top = -Infinity;
  for (const e of world.query(Life, Transform)) {
    if (!canHurt(world, e, owner)) continue;
    const p = world.need(e, Transform).position, x = p.x - from.x, z = p.z - from.z;
    if (x * x + z * z <= spell.radius * spell.radius && p.y > top) { best = e; top = p.y; }
  }
  const half = castleRules(world).side / 2;
  for (const e of world.query(Castle)) {
    const castle = world.need(e, Castle), p = world.need(e, Transform).position;
    const x = Math.max(0, Math.abs(p.x - from.x) - half), z = Math.max(0, Math.abs(p.z - from.z) - half);
    const y = p.y + castleHeight(world, castle);
    if (castle.owner !== owner && x * x + z * z <= spell.radius * spell.radius && (!world.has(best, Castle) || y > top)) { best = e; top = y; }
  }
  for (const e of world.query(House)) {
    const p = world.need(e, Transform).position, x = p.x - from.x, z = p.z - from.z, y = p.y + 2 * world.need(e, House).middle;
    if (!isFoeHouse(world.need(e, House), owner) || world.has(best, Castle) || y <= top) continue;
    if (x * x + z * z <= spell.radius * spell.radius) { best = e; top = y; }
  }
  if (best === 0) return;
  const p = world.need(best, Transform).position;
  if (world.has(best, Castle)) harmCastle(world, best, spell.harm, owner);
  else if (world.has(best, House)) harmHouse(world, best, spell.harm);
  else harm(world, best, spell.harm, owner, true);
  const place = Transform.schema.position.create();
  world.emit(StormStruck, { spell: id, owner, from: place.clone().set(from.x, from.y, from.z), at: place.clone().set(p.x, top, p.z) });
}
