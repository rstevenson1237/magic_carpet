// Harm: what has life, whose side it is on, and what a blow does to it. Every spell, shot and creature hurts through `harm`, so that a
// ward or a fallen wizard is looked at in one place. Castles have rules of their own, in siege.ts.

import { defineComponent, defineEvent, t, Transform, type Entity, type World } from 'display-engine/core';
import { Balloon } from './balloons.ts';
import { Castle, halfOf } from './castle.ts';
import { difficultyOf } from './difficulty.ts';
import { NOBODY } from './mana.ts';
import { Rival } from './mind.ts';
import { harmCastle } from './siege.ts';
import { Soldier } from './undead.ts';
import { harmHouse, House, isFoeHouse } from './village.ts';
import { Body, isFallen, Wizard } from './wizard.ts';

/** Something that shots can hurt: a creature, a balloon or a wizard. */
export const Life = defineComponent('Life', {
  points: t.num(5).state(),
  /** The most points it can have, when it can heal. */
  most: t.num(5),
  /** Metres from its middle that count as a hit. */
  size: t.num(0.8),
});

/** A creature of the level, which belongs to nobody, or a soldier that a wizard has raised. */
export const Creature = defineComponent('Creature', {
  /** True while it attacks, so that a castle's archers shoot at it. */
  hostile: t.bool(false).state(),
  /** True when it stands on the ground, where a trench that opens under it hurts it. */
  grounded: t.bool(false),
  /** True when only lightning harms it. */
  stony: t.bool(false),
  /** True when a keepstone crushes it. */
  crushable: t.bool(false),
  /** Its name on the screen. */
  name: t.ref('text', ''),
  /** True while nothing can reach it, such as a burrower underground. */
  hidden: t.bool(false).state(),
  /** Metres a second that one on foot walks, so that shots meet it on its way. */
  velocity: t.vec3().state(),
});

/** Raised when something loses life. `by` is the player who did it, or -1 for a creature. */
export const Hurt = defineEvent('hurt', { target: t.entity(), by: t.int(), amount: t.num(), at: t.vec3() });

/** Raised when a creature, or a castle's archer, strikes at something: as it looses a shot or lightning, stings, or begins to gather a stroke. */
export const Struck = defineEvent('strikes', { by: t.entity(), at: t.vec3() });

/** The player that a thing belongs to, or `NOBODY`. */
export const sideOf = (world: World, e: Entity): number =>
  world.get(e, Wizard)?.player ?? world.get(e, Balloon)?.owner ?? world.get(e, Castle)?.owner ?? world.get(e, Soldier)?.owner ?? NOBODY;

/** True when a player's shots can hurt a thing now. */
export function canHurt(world: World, e: Entity, by: number): boolean {
  return world.need(e, Life).points > 0 && sideOf(world, e) !== by && world.get(e, Creature)?.hidden !== true && !isFallen(world, e);
}

/** Raised when a player hits a creature with something that cannot harm it. */
export const Shrugged = defineEvent('creature-shrugged', { target: t.entity(), by: t.int(), at: t.vec3() });

/** True for a creature that this kind of harm does nothing to. */
export const isProof = (world: World, e: Entity, lightning: boolean): boolean => !lightning && world.get(e, Creature)?.stony === true;

/** Takes life from a thing. A ward takes the harm first. Whoever owns the thing sees to its end when no life is left. */
export function harm(world: World, target: Entity, amount: number, by: number, lightning = false): void {
  if (isProof(world, target, lightning)) {
    world.emit(Shrugged, { target, by, at: world.need(target, Transform).position.clone() });
    return;
  }
  const life = world.need(target, Life), body = world.get(target, Body);
  let left = world.has(target, Wizard) && !world.has(target, Rival) ? amount * difficultyOf(world).harm : amount;
  if (body !== undefined && world.tick < body.wardUntil) {
    const kept = Math.min(body.ward, left);
    body.ward -= kept;
    left -= kept;
    if (body.ward <= 0) body.wardUntil = 0;
  }
  if (left > 0) life.points = Math.max(0, life.points - left);
  world.emit(Hurt, { target, by, amount: left, at: world.need(target, Transform).position.clone() });
}

/** Harms every enemy within `radius` metres of a place: in full in the inner 40%, then less and less. Castles count from their walls, but for `spared`. It burns houses too. */
export function blast(world: World, at: { x: number; y: number; z: number }, radius: number, amount: number, by: number, spared: Entity = 0): void {
  const share = (far: number): number => Math.min(1, Math.max(0, (1 - far / radius) / 0.6));
  for (const e of world.query(Life, Transform)) {
    if (!canHurt(world, e, by)) continue;
    const p = world.need(e, Transform).position;
    const x = p.x - at.x, y = p.y - at.y, z = p.z - at.z;
    const part = share(Math.max(0, Math.sqrt(x * x + y * y + z * z) - world.need(e, Life).size));
    if (part > 0) harm(world, e, amount * part, by);
  }
  for (const e of world.query(Castle)) {
    if (sideOf(world, e) === by || e === spared) continue;
    const p = world.need(e, Transform).position, half = halfOf(world, world.need(e, Castle));
    const x = Math.max(0, Math.abs(at.x - p.x) - half), z = Math.max(0, Math.abs(at.z - p.z) - half);
    const part = share(Math.sqrt(x * x + z * z));
    if (part > 0) harmCastle(world, e, amount * part, by);
  }
  for (const e of world.query(House)) {
    const house = world.need(e, House), p = world.need(e, Transform).position;
    if (!isFoeHouse(house, by)) continue;
    const x = p.x - at.x, y = p.y + house.middle - at.y, z = p.z - at.z;
    const part = share(Math.max(0, Math.sqrt(x * x + y * y + z * z) - house.size));
    if (part > 0) harmHouse(world, e, amount * part);
  }
}
