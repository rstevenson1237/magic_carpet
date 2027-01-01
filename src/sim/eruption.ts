// Firemount: after a warning, a cone rises out of the ground and throws burning rocks. Cast on a rival's castle, it erupts
// inside the walls and harms the castle instead. Once the castle has lost a level, the cone rises on the ground that it gave up.

import { defineComponent, defineEvent, defineSystem, sameCos, sameSin, t, Transform, type Entity, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Castle, groundOf, halfOf } from './castle.ts';
import { shapeLand } from './shaping.ts';
import { ShotKind, throwShot } from './shots.ts';
import { harmCastle } from './siege.ts';
import { SpellKind, type Spell } from './spells.ts';

export const Eruption = defineComponent('Eruption', {
  /** What it throws, seconds between two throws, and the seconds that a rock flies. */
  throws: t.ref('shot', ''),
  every: t.num(0.5),
  flies: t.num(2.4),
  /** Metres from the middle at which rocks come down: at least, and at most. */
  near: t.num(12),
  far: t.num(42),
  /** How many pushes of the spell's land tool raise the cone, and the seconds between two. */
  pushes: t.int(8),
  pushEvery: t.num(0.2),

  spell: t.ref('spell').state(),
  owner: t.int(0).state(),
  /** The castle it erupts in, or 0. */
  castle: t.entity(),
  /** The level of that castle when it was cast. */
  level: t.int(0).state(),
  /** How many pushes the cone has had. */
  pushed: t.int(0).state(),
  from: t.int(0).state(),
  until: t.int(0).state(),
});

/** Raised when a firemount is on its way, `castle` being the player whose castle it is under, or -1. */
export const EruptionComing = defineEvent('eruption-coming', { owner: t.int(), castle: t.int(), at: t.vec3() });

/** Starts one at a place. Returns why it could not, if it could not. */
export function startEruption(world: World, id: string, spell: Spell, owner: number, at: { x: number; z: number }): string | undefined {
  const castle: Entity = world.query(Castle).entities().find((c) => {
    const p = world.need(c, Transform).position;
    return Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) <= halfOf(world, world.need(c, Castle));
  }) ?? 0;
  const whose = world.get(castle, Castle)?.owner ?? -1;
  if (whose === owner) return 'own-castle';
  const middle = world.get(castle, Transform)?.position ?? at;
  const position = Transform.schema.position.create().set(middle.x, groundOf(world).surfaceAt(middle.x, middle.z), middle.z);
  const from = world.tick + Math.round(spell.delay / world.dt);
  world.instantiate('firemount', Transform.with({ position }),
    Eruption.with({ spell: id, owner, castle, level: world.get(castle, Castle)?.level ?? 0, from, until: from + Math.round(spell.lasts / world.dt) }));
  world.emit(EruptionComing, { owner, castle: whose, at: position.clone() });
  return undefined;
}

export const eruptionSystem = defineSystem({
  name: 'eruptions',
  stage: 'step',
  after: ['cast'],
  run(world, dt) {
    for (const e of world.query(Eruption)) {
      const it = world.need(e, Eruption), at = world.need(e, Transform).position;
      if (world.tick >= it.until) {
        world.despawn(e);
        continue;
      }
      const age = world.tick - it.from, spell = contentOf(world).content.get(SpellKind, it.spell);
      at.y = groundOf(world).surfaceAt(at.x, at.z);
      if (age < 0) continue;
      const push = Math.max(1, Math.round(it.pushEvery / dt)), second = Math.round(1 / dt);
      const stands = world.get(it.castle, Castle);
      if (stands !== undefined && age % second === second - 1) harmCastle(world, it.castle, spell.harm / spell.lasts, it.owner);
      // While the castle covers all its ground, there is nowhere for the cone to rise.
      if ((stands === undefined || stands.level < it.level) && it.pushed < it.pushes && age % push === 0) {
        shapeLand(world, 0, spell.tool, at, 0);
        it.pushed += 1;
      }
      if (age % Math.max(1, Math.round(it.every / dt)) === 0) throwRock(world, it, at);
    }
  },
});

/** Throws a rock so that it comes down at a place round the cone. */
function throwRock(world: World, it: { throws: string; flies: number; near: number; far: number; castle: Entity; owner: number }, at: { x: number; y: number; z: number }): void {
  const { gravity } = contentOf(world).content.get(ShotKind, it.throws);
  const angle = world.random() * 2 * Math.PI, out = it.near + world.random() * (it.far - it.near);
  const x = sameSin(angle) * out, z = sameCos(angle) * out, top = at.y + 3;
  const drop = groundOf(world).surfaceAt(at.x + x, at.z + z) - top;
  throwShot(world, it.throws, it.owner, { x: at.x, y: top, z: at.z }, { x: x / it.flies, y: drop / it.flies + (gravity * it.flies) / 2, z: z / it.flies }, it.castle);
}
