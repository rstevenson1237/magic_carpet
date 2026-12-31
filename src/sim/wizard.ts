// Who a wizard is, and the personal mana they cast with. Personal mana is not the mana of the level: it never counts toward the
// total, and it comes back by itself, faster near the wizard's own castle.

import { defineComponent, defineEvent, defineSystem, t, Transform, type Entity, type World } from 'display-engine/core';
import { castleOf, levelRecord } from './castle.ts';

/** Who flies this carpet: the player number that its commands carry, and that what it owns carries. */
export const Wizard = defineComponent('Wizard', { player: t.int(0) });

/** The personal mana a wizard casts with. Without this, casting is free. */
export const Caster = defineComponent('Caster', {
  /** The most it holds, and how much more for each castle level above the first. */
  most: t.num(100),
  mostPerLevel: t.num(20),
  /** What comes back in a second, how much more for each castle level above the first, and how much more near the castle. */
  refill: t.num(2),
  refillPerLevel: t.num(1),
  refillAtHome: t.num(8),
  mana: t.num(100).state(),
});

/** Raised when a spell could not be cast, so that the page can say why. */
export const Refused = defineEvent('spell-refused', { player: t.int(), spell: t.str(), why: t.str() });

/** The most personal mana a wizard can hold now. */
export function mostMana(world: World, e: Entity): number {
  const caster = world.need(e, Caster);
  const castle = castleOf(world, world.need(e, Wizard).player);
  return caster.most + caster.mostPerLevel * Math.max(0, (castle?.castle.level ?? 1) - 1);
}

/** True when a wizard is within the healing reach of their own castle. */
export function atHome(world: World, e: Entity): boolean {
  const home = castleOf(world, world.need(e, Wizard).player);
  if (home === undefined) return false;
  const { position } = world.need(e, Transform);
  const dx = position.x - home.at.x, dz = position.z - home.at.z;
  const reach = levelRecord(world, home.castle.level).reach;
  return dx * dx + dz * dz <= reach * reach;
}

export const refillSystem = defineSystem({
  name: 'refill',
  stage: 'after',
  run(world, dt) {
    for (const e of world.query(Wizard, Caster)) {
      const caster = world.need(e, Caster);
      const level = castleOf(world, world.need(e, Wizard).player)?.castle.level ?? 1;
      const rate = caster.refill + caster.refillPerLevel * (level - 1) + (atHome(world, e) ? caster.refillAtHome : 0);
      caster.mana = Math.min(mostMana(world, e), caster.mana + rate * dt);
    }
  },
});
