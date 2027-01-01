// Who a wizard is, and the personal mana they cast with. Personal mana is not the mana of the level: it never counts toward the
// total, and it comes back by itself, faster near the wizard's own castle.

import { defineComponent, defineEvent, defineSystem, t, Transform, type Entity, type World } from 'display-engine/core';
import { castleOf, groundOf, levelRecord } from './castle.ts';
import { Carpet } from './flight.ts';
import { Life } from './harm.ts';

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
  /** After their castle broke, the level whose spells they keep, and until which tick. */
  keptLevel: t.int(0).state(),
  keptUntil: t.int(0).state(),
});

/** What can happen to a wizard: harm, and the spells they cast on themselves. Without this, nothing can hurt them. */
export const Body = defineComponent('Body', {
  /** Health that comes back in a second near their castle, and the seconds from a fall until they are back. */
  healAtHome: t.num(10),
  back: t.num(5),
  /** Where they started, for a wizard who falls with no castle. */
  started: t.bool(false).state(),
  start: t.vec3().state(),
  /** Until this tick they are out of play, after a fall. */
  fallenUntil: t.int(0).state(),
  /** Harm that the ward still takes, and until when. */
  ward: t.num(0).state(),
  wardUntil: t.int(0).state(),
  /** Tailwind: until when, how many times the speed, and which way it blows: 1 forwards, -1 backwards. */
  windUntil: t.int(0).state(),
  wind: t.num(1).state(),
  windWay: t.int(1).state(),
  /** Mend: until when, and the health it gives in a second. */
  mendUntil: t.int(0).state(),
  mend: t.num(0).state(),
  /** Cloak, Lookout and Mirror: until when each works. */
  cloakUntil: t.int(0).state(),
  lookUntil: t.int(0).state(),
  mirrorUntil: t.int(0).state(),
  /** Homeward: the tick in which it takes them to their castle, or 0. */
  homeAt: t.int(0).state(),
  /** Grapple: who holds them, until when, and how fast it pulls, in metres a second. */
  heldBy: t.entity(),
  heldUntil: t.int(0).state(),
  heldPull: t.num(0).state(),
});

/** Raised when a wizard falls, and when they are back. */
export const WizardFell = defineEvent('wizard-fell', { player: t.int(), at: t.vec3() });
export const WizardBack = defineEvent('wizard-back', { player: t.int(), at: t.vec3() });

/** Raised when Homeward takes a wizard to their castle. */
export const WizardHome = defineEvent('wizard-home', { player: t.int(), from: t.vec3(), at: t.vec3() });

export const isFallen = (world: World, e: Entity): boolean => world.tick < (world.get(e, Body)?.fallenUntil ?? 0);
export const isHeld = (world: World, e: Entity): boolean => world.tick < (world.get(e, Body)?.heldUntil ?? 0);
export const isMirrored = (world: World, e: Entity): boolean => world.tick < (world.get(e, Body)?.mirrorUntil ?? 0);

/** True when a cloak hides a wizard from a player, or from creatures when `from` is `NOBODY`. Lookout sees through it. */
export function isUnseen(world: World, e: Entity, from: number): boolean {
  if (world.tick >= (world.get(e, Body)?.cloakUntil ?? 0) || world.need(e, Wizard).player === from) return false;
  for (const w of world.query(Wizard, Body)) if (world.need(w, Wizard).player === from && world.tick < world.need(w, Body).lookUntil) return false;
  return true;
}

/** The castle level whose spells a wizard can cast: their castle's, or for a while the one they lost. */
export function spellLevel(world: World, e: Entity): number {
  const level = castleOf(world, world.need(e, Wizard).player)?.castle.level ?? 0;
  const caster = world.get(e, Caster);
  return caster !== undefined && world.tick < caster.keptUntil ? Math.max(level, caster.keptLevel) : level;
}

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

/** Puts a wizard in the air over a place, standing still. */
function appear(world: World, e: Entity, over: { x: number; z: number }): void {
  const carpet = world.need(e, Carpet);
  carpet.lift = 12;
  carpet.velocity.set(0, 0, 0);
  world.need(e, Transform).position.set(over.x, groundOf(world).surfaceAt(over.x, over.z) + carpet.lift, over.z);
}

/** Heals wizards, takes them home, and takes those with no health left out of play for a while. */
export const bodySystem = defineSystem({
  name: 'bodies',
  stage: 'after',
  run(world, dt) {
    for (const e of world.query(Wizard, Body, Life, Carpet)) {
      const { player } = world.need(e, Wizard), body = world.need(e, Body), life = world.need(e, Life), at = world.need(e, Transform).position;
      if (!body.started) {
        body.started = true;
        body.start.copy(at);
      }
      if (body.fallenUntil > 0) {
        if (world.tick + 1 < body.fallenUntil) continue;
        body.fallenUntil = 0;
        appear(world, e, castleOf(world, player)?.at ?? body.start);
        life.points = life.most;
        world.emit(WizardBack, { player, at: at.clone() });
        continue;
      }
      if (life.points <= 0) {
        body.fallenUntil = world.tick + Math.max(2, Math.round(body.back / dt));
        body.wardUntil = body.windUntil = body.mendUntil = body.cloakUntil = body.mirrorUntil = body.heldUntil = body.homeAt = 0;
        world.emit(WizardFell, { player, at: at.clone() });
        continue;
      }
      if (body.homeAt > 0 && (isHeld(world, e) || world.tick >= body.homeAt)) {
        body.homeAt = 0;
        const home = castleOf(world, player);
        if (home === undefined || isHeld(world, e)) {
          world.emit(Refused, { player, spell: 'homeward', why: home === undefined ? 'no-castle' : 'held' });
        } else {
          const from = at.clone();
          appear(world, e, home.at);
          world.emit(WizardHome, { player, from, at: at.clone() });
        }
      }
      const heals = (atHome(world, e) ? body.healAtHome : 0) + (world.tick < body.mendUntil ? body.mend : 0);
      life.points = Math.min(life.most, life.points + heals * dt);
    }
  },
});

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
