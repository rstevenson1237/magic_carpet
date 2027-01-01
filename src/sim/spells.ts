// Spells: what each hand holds, where it points, and what casting does. A wizard holds two spells, one in each hand, and casts a spell
// for as long as its button is held, as often as the spell allows and their mana lasts.

import {
  defineCommand, defineComponent, defineEvent, defineKind, defineSystem, sameCos, sameSin, t, Transform,
  type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { findTarget, launchBolt } from './bolts.ts';
import { castleOf, groundOf, keepstoneAt, Keepstone, KeepstoneLost, type Ground } from './castle.ts';
import { arc, grapple, siphon } from './duel.ts';
import { startEruption } from './eruption.ts';
import { Carpet, type CarpetData } from './flight.ts';
import { gather } from './gather.ts';
import { canHurt, Creature, harm, Life } from './harm.ts';
import { landOf } from './land.ts';
import { LandToolKind, shakeCastles, shapeLand, strokeOf } from './shaping.ts';
import { dropRock, Storm } from './sky.ts';
import { raiseDead } from './undead.ts';
import { Body, Caster, isFallen, isHeld, isMirrored, mostMana, Refused, spellLevel, Wizard } from './wizard.ts';

/** One spell. */
export const SpellKind = defineKind('spell', {
  name: t.ref('text'),
  /**
   * `bolt` flies to what it is aimed at, and harms or claims it. `keepstone` builds a castle, makes it grow or crushes a creature. `shape`
   * uses a land tool. `rock` falls on a place and bursts. `storm` rolls over the land and strikes. `eruption` raises a burning mountain.
   * `dead` raises undead soldiers out of dry ground.
   * `arc` strikes a target at once, and `grapple` and `siphon` pull a rival wizard and their mana. The others work on the wizard who
   * casts them: `wind` carries them faster, `mend` heals, `ward` takes harm, `mirror` turns shots back, `cloak` hides them, `lookout` shows
   * them their rivals, `home` takes them to their castle, and `gather` pulls the globes near them together.
   */
  does: t.oneOf('bolt', 'keepstone', 'shape', 'rock', 'storm', 'eruption', 'dead', 'arc', 'grapple', 'siphon',
    'wind', 'mend', 'ward', 'mirror', 'cloak', 'lookout', 'home', 'gather'),
  /** The castle level that opens it. 0 needs no castle. */
  level: t.int(0),
  /** Spells of one group share a wait: casting one makes the others wait at least `groupWait` seconds. */
  group: t.str(''),
  groupWait: t.num(0),
  /** Personal mana, and the seconds before the same spell can be cast again. */
  cost: t.num(0),
  wait: t.num(0.5),
  /** The castle level from which it fires faster, and the wait it has then. 0 for never. */
  rapidLevel: t.int(0),
  rapidWait: t.num(0),
  /** The castle level from which it costs less, and the share of its cost that this takes off. 0 for never. */
  cheapLevel: t.int(0),
  cheaper: t.num(0),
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
  /** For `bolt` and `shape`: the harm that it does to a castle. */
  castleHarm: t.num(0),
  claims: t.bool(false),
  /** For spells that go on for a while: how long, in seconds. */
  lasts: t.num(0),
  /**
   * For `wind`, times the usual speed. For `mend`, the health it gives in all. For `ward`, the harm it takes.
   * For `siphon`, the most mana it moves. For `grapple`, metres a second that it pulls.
   * For `dead`, how many soldiers rise.
   */
  amount: t.num(0),
  /** Seconds until it does what it does, and for `keepstone` and `rock` the metres that it falls in that time. */
  delay: t.num(1.5),
  drop: t.num(60),
  /** For `shape`, for the hole that a `rock` leaves, and for each push of an `eruption`: the land tool. */
  tool: t.ref('land-tool', ''),
  /** For `dead`: what rises. */
  undead: t.ref('undead', ''),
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

/** What a spell is aimed at: a thing, a place on the ground, or nothing, because it works on the wizard. */
export function aimOf(spell: Spell): 'target' | 'place' | 'none' {
  switch (spell.does) {
    case 'bolt': case 'arc': case 'grapple': case 'siphon': return 'target';
    case 'keepstone': case 'shape': case 'rock': case 'storm': case 'eruption': case 'dead': return 'place';
    default: return 'none';
  }
}

/** The personal mana that a spell costs a wizard now. */
export const costOf = (world: World, e: Entity, spell: Spell): number =>
  spell.cost * (spell.cheapLevel > 0 && spellLevel(world, e) >= spell.cheapLevel ? 1 - spell.cheaper : 1);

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
  const level = caster === undefined ? 0 : spellLevel(world, e), cost = costOf(world, e, spell);
  // The cost goes first, so that mana a spell brings has room.
  if (caster !== undefined) caster.mana -= cost;
  const why = caster !== undefined && level < spell.level ? 'needs-level'
    : caster !== undefined && caster.mana < 0 ? 'no-mana'
    : isMirrored(world, e) ? 'mirror-up' : cast(world, e, id, spell);
  const { player } = world.need(e, Wizard);
  if (why === undefined) {
    const body = world.get(e, Body);
    if (body !== undefined && spell.does !== 'cloak') body.cloakUntil = 0;
    world.emit(SpellCast, { player, spell: id });
  } else {
    if (caster !== undefined) caster.mana += cost;
    world.emit(Refused, { player, spell: id, why });
  }
  makeWait(world, hands, id, why !== undefined ? RETRY : spell.rapidLevel > 0 && level >= spell.rapidLevel ? spell.rapidWait : spell.wait);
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
  const aims = aimOf(spell);
  if (aims === 'none') {
    const body = world.get(e, Body);
    return body === undefined ? undefined : castOnSelf(world, e, spell, body, carpet.want.forward);
  }
  if (aims === 'target') {
    const eye = { x: from.x, y: from.y + carpet.eye, z: from.z };
    const target = findTarget(world, spell, e, eye, yaw, pitch);
    if (spell.does === 'arc') return arc(world, id, spell, e, eye, yaw, pitch, target);
    if (spell.does === 'grapple') return grapple(world, spell, e, eye, target);
    if (spell.does === 'siphon') return siphon(world, spell, e, eye, target);
    launchBolt(world, id, spell, player, eye, yaw, pitch, target);
    return undefined;
  }
  const at = aimAt(groundOf(world), from, carpet.eye, yaw, pitch, spell.range);
  const until = world.tick + Math.round(spell.lasts / world.dt);
  if (spell.does === 'shape') {
    if (spell.harm > 0) shake(world, spell, at, yaw, player);
    if (spell.castleHarm > 0) shakeCastles(world, player, spell.tool, at, yaw, spell.castleHarm);
    shapeLand(world, e, spell.tool, at, yaw);
    return undefined;
  }
  if (spell.does === 'eruption') return startEruption(world, id, spell, player, at);
  if (spell.does === 'dead') return raiseDead(world, spell, player, at);
  if (spell.does === 'rock') {
    dropRock(world, id, player, at);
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

/** The spells that work on the wizard who casts them. */
function castOnSelf(world: World, e: Entity, spell: Spell, body: DataOf<typeof Body.schema>, forward: number): string | undefined {
  const until = world.tick + Math.round(spell.lasts / world.dt);
  switch (spell.does) {
    case 'wind':
      body.windUntil = until;
      body.wind = spell.amount;
      body.windWay = forward < -0.1 ? -1 : 1;
      // It tears a grapple off.
      body.heldUntil = 0;
      return undefined;
    case 'mend':
      body.mendUntil = until;
      body.mend = spell.amount / spell.lasts;
      return undefined;
    case 'ward':
      body.wardUntil = until;
      body.ward = spell.amount;
      return undefined;
    case 'cloak':
      body.cloakUntil = until;
      return undefined;
    case 'lookout':
      body.lookUntil = until;
      return undefined;
    case 'mirror':
      body.mirrorUntil = until;
      return undefined;
    case 'home':
      if (castleOf(world, world.need(e, Wizard).player) === undefined) return 'no-castle';
      if (isHeld(world, e)) return 'held';
      body.homeAt = world.tick + Math.round(spell.delay / world.dt);
      return undefined;
    default:
      return gather(world, spell, e);
  }
}

/** Harms the creatures on the ground that a land spell moves. */
function shake(world: World, spell: Spell, at: { x: number; z: number }, yaw: number, player: number): void {
  const tool = contentOf(world).content.get(LandToolKind, spell.tool);
  const { ax, az, bx, bz, radius } = strokeOf(tool, at, yaw);
  const lx = bx - ax, lz = bz - az, length2 = Math.max(1e-6, lx * lx + lz * lz);
  for (const e of world.query(Creature, Life)) {
    if (!world.need(e, Creature).grounded || !canHurt(world, e, player)) continue;
    const { position } = world.need(e, Transform);
    const x = position.x - ax, z = position.z - az, k = Math.max(0, Math.min(1, (x * lx + z * lz) / length2));
    const dx = x - lx * k, dz = z - lz * k;
    if (dx * dx + dz * dz <= radius * radius) harm(world, e, spell.harm, player);
  }
}
