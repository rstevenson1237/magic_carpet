// What strikes straight and at once: the spells Arc, Grapple and Siphon, and the lightning of creatures. Spells work on what the wizard
// looks at, unless land or a castle stands between.

import { defineEvent, sameCos, sameSin, t, Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { BoltHit } from './bolts.ts';
import { groundOf } from './castle.ts';
import { canHurt, harm, Life } from './harm.ts';
import { NOBODY } from './mana.ts';
import { type Spell } from './spells.ts';
import { Body, Caster, isFallen, isMirrored, mostMana, Wizard } from './wizard.ts';

/** Raised when lightning jumps, from a wizard's hands to where it ends. */
export const ArcStruck = defineEvent('arc-struck', { owner: t.int(), from: t.vec3(), at: t.vec3() });

/** Raised when a wizard is caught by a grapple. `by` is the player who cast it, or -1 for a creature. */
export const Grappled = defineEvent('wizard-grappled', { player: t.int(), by: t.int() });

/** Raised when a wizard loses personal mana to another. */
export const Siphoned = defineEvent('mana-siphoned', { player: t.int(), by: t.int(), mana: t.num(), from: t.vec3(), at: t.vec3() });

interface Vec { x: number; y: number; z: number }

/** Metres between looks along a line, metres at which a grapple stops pulling, and metres at which it tears. */
const STRIDE = 2, CLOSE = 12, TEARS = 110;

/** The share of the way from one place to another at which land or a castle is in the way, or 1 when nothing is. */
export function openTo(world: World, from: Vec, to: Vec): number {
  const ground = groundOf(world), x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  const steps = Math.ceil(Math.sqrt(x * x + y * y + z * z) / STRIDE);
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    if (from.y + y * k < ground.surfaceAt(from.x + x * k, from.z + z * k)) return k;
  }
  return 1;
}

const vec = (v: Vec) => Transform.schema.position.create().set(v.x, v.y, v.z);

/** Strikes the target, or whatever is in the way. A mirror sends it back to the wizard who cast it. */
export function arc(world: World, id: string, spell: Spell, e: Entity, eye: Vec, yaw: number, pitch: number, target: Entity): undefined {
  const { player } = world.need(e, Wizard), level = sameCos(pitch) * spell.range;
  const to = target === 0 ? { x: eye.x + sameSin(yaw) * level, y: eye.y + sameSin(pitch) * spell.range, z: eye.z + sameCos(yaw) * level }
    : world.need(target, Transform).position;
  const k = openTo(world, eye, to), hit = k === 1 ? target : 0;
  const end = vec({ x: eye.x + (to.x - eye.x) * k, y: eye.y + (to.y - eye.y) * k, z: eye.z + (to.z - eye.z) * k });
  const hands = vec({ x: eye.x, y: eye.y - 0.6, z: eye.z });
  world.emit(ArcStruck, { owner: player, from: hands, at: end });
  world.emit(BoltHit, { spell: id, owner: player, target: hit, at: end.clone() });
  if (hit === 0) return undefined;
  if (!isMirrored(world, hit)) {
    harm(world, hit, spell.harm, player, true);
    return undefined;
  }
  const { player: other } = world.need(hit, Wizard);
  harm(world, e, spell.harm, other, true);
  world.emit(ArcStruck, { owner: other, from: end.clone(), at: hands.clone() });
  return undefined;
}

/** Lightning from a creature at a wizard, which land and castles stop. A mirror sends it back to the creature. */
export function lightning(world: World, e: Entity, from: Vec, target: Entity, amount: number): void {
  const to = world.need(target, Transform).position, k = openTo(world, from, to);
  const start = vec(from), end = vec({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
  world.emit(ArcStruck, { owner: NOBODY, from: start, at: end });
  if (k < 1) return;
  if (!isMirrored(world, target)) {
    harm(world, target, amount, NOBODY, true);
    return;
  }
  const { player } = world.need(target, Wizard);
  harm(world, e, amount, player, true);
  world.emit(ArcStruck, { owner: player, from: end.clone(), at: start.clone() });
}

/** Lightning from a creature at a place, which hurts every wizard within `radius` metres of where it ends. A wizard who has moved on is missed. */
export function strikeAt(world: World, e: Entity, from: Vec, to: Vec, radius: number, amount: number): void {
  const k = openTo(world, from, to), end = vec({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k });
  const hit = world.query(Wizard, Life).entities().filter((w) => canHurt(world, w, NOBODY) && world.need(w, Transform).position.distanceTo(end) <= radius);
  if (hit.length === 0) world.emit(ArcStruck, { owner: NOBODY, from: vec(from), at: end });
  for (const w of hit) lightning(world, e, from, w, amount);
}

/** A creature catches a wizard. Returns false when land or a castle is in the way. */
export function seize(world: World, e: Entity, from: Vec, target: Entity, seconds: number, pull: number): boolean {
  const body = world.get(target, Body);
  if (body === undefined || openTo(world, from, world.need(target, Transform).position) < 1) return false;
  hold(world, body, e, seconds, pull);
  world.emit(Grappled, { player: world.need(target, Wizard).player, by: NOBODY });
  return true;
}

function hold(world: World, body: DataOf<typeof Body.schema>, by: Entity, seconds: number, pull: number): void {
  body.heldBy = by;
  body.heldUntil = world.tick + Math.round(seconds / world.dt);
  body.heldPull = pull;
}

/** Catches a rival wizard. `pullOf` does the pulling. */
export function grapple(world: World, spell: Spell, e: Entity, eye: Vec, target: Entity): string | undefined {
  const body = world.get(target, Body);
  if (body === undefined || openTo(world, eye, world.need(target, Transform).position) < 1) return 'no-rival';
  hold(world, body, e, spell.lasts, spell.amount);
  world.emit(Grappled, { player: world.need(target, Wizard).player, by: world.need(e, Wizard).player });
  return undefined;
}

/** Moves personal mana from a rival wizard to the one who casts it. */
export function siphon(world: World, spell: Spell, e: Entity, eye: Vec, target: Entity): string | undefined {
  const theirs = world.get(target, Caster), mine = world.get(e, Caster);
  if (theirs === undefined || mine === undefined || openTo(world, eye, world.need(target, Transform).position) < 1) return 'no-rival';
  const mana = Math.min(spell.amount, theirs.mana);
  theirs.mana -= mana;
  mine.mana = Math.min(mostMana(world, e), mine.mana + mana);
  world.emit(Siphoned, {
    player: world.need(target, Wizard).player, by: world.need(e, Wizard).player, mana, from: vec(world.need(target, Transform).position), at: vec(eye),
  });
  return undefined;
}

/** The way that a grapple drags a wizard, in metres a second, or undefined when none holds them. A wind tears it, and so does distance. */
export function pullOf(world: World, e: Entity, body: DataOf<typeof Body.schema>): { x: number; z: number } | undefined {
  if (world.tick >= body.heldUntil) return undefined;
  const holder = world.get(body.heldBy, Transform)?.position, at = world.need(e, Transform).position;
  const x = (holder?.x ?? 0) - at.x, z = (holder?.z ?? 0) - at.z, far = Math.sqrt(x * x + z * z);
  if (holder === undefined || isFallen(world, body.heldBy) || world.tick < body.windUntil || far > TEARS) {
    body.heldUntil = 0;
    return undefined;
  }
  return far < CLOSE ? { x: 0, z: 0 } : { x: (x / far) * body.heldPull, z: (z / far) * body.heldPull };
}
