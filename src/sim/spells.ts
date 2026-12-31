// Spells: what each hand holds, where it points, and what casting does. A wizard holds two spells, one in each hand, and casts a spell
// for as long as its button is held, as often as the spell allows and their mana lasts.

import {
  defineCommand, defineComponent, defineEvent, defineKind, defineSystem, sameCos, sameSin, t, Transform,
  type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { findTarget, launchBolt } from './bolts.ts';
import { groundOf, keepstoneAt, Keepstone, KeepstoneLost, type Ground } from './castle.ts';
import { Carpet, type CarpetData } from './flight.ts';
import { canHurt, Creature, harm, Life } from './harm.ts';
import { landOf } from './land.ts';
import { LandToolKind, shapeLand, strokeOf } from './shaping.ts';
import { Rock, Storm } from './sky.ts';
import { Body, Caster, isFallen, mostMana, Refused, spellLevel, Wizard } from './wizard.ts';

/** One spell. */
export const SpellKind = defineKind('spell', {
  name: t.ref('text'),
  /**
   * `bolt` flies to what it is aimed at, and harms or claims it. `keepstone` builds a castle, makes it grow or crushes a creature. `shape`
   * uses a land tool. `rock` falls on a place and bursts. `storm` rolls over the land and strikes. The others work on the wizard who
   * casts them: `wind` carries them faster, `mend` heals and `ward` takes harm.
   */
  does: t.oneOf('bolt', 'keepstone', 'shape', 'rock', 'storm', 'wind', 'mend', 'ward'),
  /** The castle level that opens it. 0 needs no castle. */
  level: t.int(0),
  /** Spells of one group share a wait: casting one makes the others wait at least `groupWait` seconds. */
  group: t.str(''),
  groupWait: t.num(0),
  /** Personal mana, and the seconds before the same spell can be cast again. */
  cost: t.num(0),
  wait: t.num(0.5),
  /** Metres it reaches. */
  range: t.num(90),
  /** Its colour, for the marks that show where it is aimed. */
  color: t.color('#ffffff'),
  /** For `bolt`: what flies, how fast in metres a second, and how near it must pass to hit. */
  bolt: t.ref('prefab', ''),
  speed: t.num(90),
  radius: t.num(1),
  /** How far off the aim something may be for the bolt to turn to it: at the end of its range, and right in front of the wizard. */
  assist: t.angle(0),
  assistNear: t.angle(0),
  /** The harm it does: a bolt's hit, a rock's burst, one strike of a storm, or land that moves under a creature. */
  harm: t.num(0),
  claims: t.bool(false),
  /** For `wind`, `mend`, `ward` and `storm`: how long it lasts, in seconds. */
  lasts: t.num(0),
  /** For `wind`, times the usual speed. For `mend`, the health it gives in all. For `ward`, the harm it takes. */
  amount: t.num(0),
  /** For `keepstone` and `rock`: seconds until it lands, and the metres that it falls. */
  delay: t.num(1.5),
  drop: t.num(60),
  /** For `shape`, and for the hole that a `rock` leaves: the land tool. */
  tool: t.ref('land-tool', ''),
  /** What shows where it hits or lands. */
  effect: t.ref('effect', ''),
});
export type Spell = DataOf<typeof SpellKind.schema>;

export const Hands = defineComponent('Hands', {
  left: t.ref('spell').state(),
  right: t.ref('spell').state(),
  /** The spells this wizard can choose from, in order. */
  knows: t.list(t.ref('spell')).state(),
  /** How much of a spell's extra help with near targets this wizard gets, from 0 to 1. */
  aimHelp: t.num(1),
  /** The first tick in which each spell that was cast can be cast again. */
  ready: t.list(t.struct({ spell: t.str(), tick: t.int() })).state(),
});

/** Puts a spell in a hand. If the other hand has it, the hands swap. */
export const Choose = defineCommand('choose', { hand: t.oneOf('left', 'right'), spell: t.str() });

/** Raised when a spell is cast. */
export const SpellCast = defineEvent('spell-cast', { player: t.int(), spell: t.str() });

/** Seconds before a spell that was refused is tried again while its button is held. */
const RETRY = 0.5;
/** Metres between looks along the line of sight. */
const STRIDE = 2;

/** Where a look from a carpet meets the ground, or the place below the end of its range. */
export function aimAt(ground: Pick<Ground, 'surfaceAt'>, from: { x: number; y: number; z: number }, eye: number, yaw: number, pitch: number,
  range: number): { x: number; z: number } {
  const level = sameCos(pitch);
  const dx = sameSin(yaw) * level, dy = sameSin(pitch), dz = sameCos(yaw) * level;
  const y0 = from.y + eye;
  const under = (s: number): boolean => y0 + dy * s <= ground.surfaceAt(from.x + dx * s, from.z + dz * s);
  let near = 0, far = range;
  for (let s = STRIDE; s <= range; s += STRIDE) {
    if (under(s)) { far = s; break; }
    near = s;
  }
  for (let i = 0; i < 5; i++) {
    const middle = (near + far) / 2;
    if (under(middle)) far = middle;
    else near = middle;
  }
  return { x: from.x + dx * far, z: from.z + dz * far };
}

/** The first tick in which a wizard can cast a spell again. */
export const readyAt = (hands: DataOf<typeof Hands.schema>, spell: string): number =>
  hands.ready.find((r) => r.spell === spell)?.tick ?? 0;

export const chooseSystem = defineSystem({
  name: 'choose',
  stage: 'before',
  run(world) {
    for (const { player, data } of world.commands(Choose)) {
      for (const e of world.query(Wizard, Hands)) {
        const hands = world.need(e, Hands);
        if (world.need(e, Wizard).player !== player || !hands.knows.includes(data.spell)) continue;
        const other = data.hand === 'left' ? 'right' : 'left';
        if (hands[other] === data.spell) hands[other] = hands[data.hand];
        hands[data.hand] = data.spell;
      }
    }
  },
});

export const castSystem = defineSystem({
  name: 'cast',
  stage: 'step',
  after: ['fly'],
  run(world) {
    for (const lost of world.events(KeepstoneLost)) giveBack(world, lost.owner, lost.cost, lost.why);
    for (const e of world.query(Wizard, Carpet, Hands)) {
      if (isFallen(world, e)) continue;
      const { want } = world.need(e, Carpet), { left, right } = world.need(e, Hands);
      if (want.leftHand) tryCast(world, e, left);
      if (want.rightHand) tryCast(world, e, right);
    }
  },
});

/** Returns the cost of a keepstone that could not land. */
function giveBack(world: World, player: number, cost: number, why: string): void {
  for (const e of world.query(Wizard, Caster, Hands)) {
    if (world.need(e, Wizard).player !== player) continue;
    const caster = world.need(e, Caster);
    caster.mana = Math.min(mostMana(world, e), caster.mana + cost);
    world.emit(Refused, { player, spell: 'keepstone', why });
  }
}

function tryCast(world: World, e: Entity, id: string): void {
  const { content } = contentOf(world);
  const hands = world.need(e, Hands);
  if (!content.has(SpellKind, id) || world.tick < readyAt(hands, id)) return;
  const spell = content.get(SpellKind, id);
  const caster = world.get(e, Caster);
  const why = caster !== undefined && spellLevel(world, e) < spell.level ? 'needs-level'
    : caster !== undefined && caster.mana < spell.cost ? 'no-mana' : cast(world, e, id, spell);
  const { player } = world.need(e, Wizard);
  if (why === undefined) {
    if (caster !== undefined) caster.mana -= spell.cost;
    world.emit(SpellCast, { player, spell: id });
  } else {
    world.emit(Refused, { player, spell: id, why });
  }
  makeWait(world, hands, id, why === undefined ? spell.wait : RETRY);
  if (why !== undefined || spell.group === '') return;
  for (const other of hands.knows) {
    if (other !== id && content.get(SpellKind, other).group === spell.group) makeWait(world, hands, other, spell.groupWait);
  }
}

/** Makes a spell wait for at least so many seconds from now. */
function makeWait(world: World, hands: DataOf<typeof Hands.schema>, id: string, seconds: number): void {
  const tick = world.tick + Math.max(1, Math.round(seconds / world.dt));
  const known = hands.ready.find((r) => r.spell === id);
  if (known === undefined) hands.ready.push({ spell: id, tick });
  else known.tick = Math.max(known.tick, tick);
}

/** Casts a spell where the wizard looks. Returns why it could not, if it could not. */
function cast(world: World, e: Entity, id: string, spell: Spell): string | undefined {
  const carpet: CarpetData = world.need(e, Carpet), from = world.need(e, Transform).position;
  const { yaw, pitch } = carpet.want;
  const { player } = world.need(e, Wizard);
  if (spell.does === 'bolt') {
    const eye = { x: from.x, y: from.y + carpet.eye, z: from.z };
    launchBolt(world, id, spell, player, eye, yaw, pitch, findTarget(world, spell, e, eye, yaw, pitch));
    return undefined;
  }
  const body = world.get(e, Body);
  const until = world.tick + Math.round(spell.lasts / world.dt);
  if (spell.does === 'wind' || spell.does === 'mend' || spell.does === 'ward') {
    if (body === undefined) return undefined;
    if (spell.does === 'wind') {
      body.windUntil = until;
      body.wind = spell.amount;
      body.windWay = carpet.want.forward < -0.1 ? -1 : 1;
    } else if (spell.does === 'mend') {
      body.mendUntil = until;
      body.mend = spell.amount / spell.lasts;
    } else {
      body.wardUntil = until;
      body.ward = spell.amount;
    }
    return undefined;
  }
  const at = aimAt(groundOf(world), from, carpet.eye, yaw, pitch, spell.range);
  if (spell.does === 'shape') {
    if (spell.harm > 0) shake(world, spell, at, yaw, player);
    shapeLand(world, e, spell.tool, at, yaw);
    return undefined;
  }
  if (spell.does === 'rock') {
    const position = Transform.schema.position.create().set(at.x, groundOf(world).surfaceAt(at.x, at.z) + spell.drop, at.z);
    world.instantiate('skyfall-rock', Transform.with({ position }), Rock.with({ spell: id, owner: player, speed: spell.drop / spell.delay }));
    return undefined;
  }
  if (spell.does === 'storm') {
    const position = Transform.schema.position.create().set(at.x, groundOf(world).surfaceAt(at.x, at.z) + spell.drop, at.z);
    world.instantiate('squall-storm', Transform.with({ position }), Storm.with({ spell: id, owner: player, yaw, from: world.tick, until }));
    return undefined;
  }
  const { square, does } = keepstoneAt(world, player, at.x, at.z);
  if (does !== 'build' && does !== 'grow' && does !== 'crush') return does;
  // To crush, it falls just where the wizard looks.
  const to = does === 'crush' ? at : square;
  const place = Transform.schema.position.create().set(to.x, landOf(world).surfaceAt(to.x, to.z) + spell.drop, to.z);
  world.instantiate('keepstone', Transform.with({ position: place }),
    Keepstone.with({ owner: player, cost: spell.cost, speed: spell.drop / spell.delay, crushes: does === 'crush' }));
  return undefined;
}

/** Harms the creatures on the ground that a land spell moves. */
function shake(world: World, spell: Spell, at: { x: number; z: number }, yaw: number, player: number): void {
  const tool = contentOf(world).content.get(LandToolKind, spell.tool);
  const { ax, az, bx, bz, radius } = strokeOf(tool, at, yaw);
  const lx = bx - ax, lz = bz - az, length2 = Math.max(1e-6, lx * lx + lz * lz);
  for (const e of world.query(Creature, Life)) {
    if (!world.need(e, Creature).crushable || !canHurt(world, e, player)) continue;
    const { position } = world.need(e, Transform);
    const x = position.x - ax, z = position.z - az, k = Math.max(0, Math.min(1, (x * lx + z * lz) / length2));
    const dx = x - lx * k, dz = z - lz * k;
    if (dx * dx + dz * dz <= radius * radius) harm(world, e, spell.harm, player);
  }
}
