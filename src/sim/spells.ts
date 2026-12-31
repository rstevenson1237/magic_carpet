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
import { landOf } from './land.ts';
import { shapeLand } from './shaping.ts';
import { Caster, mostMana, Refused, Wizard } from './wizard.ts';

/** One spell. */
export const SpellKind = defineKind('spell', {
  name: t.ref('text'),
  /** `bolt` flies to what it is aimed at, and harms or claims it. `keepstone` builds a castle or makes it grow. `shape` uses a land tool. */
  does: t.oneOf('bolt', 'keepstone', 'shape'),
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
  /** How far off the aim something may be for the bolt to turn to it. */
  assist: t.angle(0),
  /** The harm it does to creatures. A bolt that claims does none. */
  harm: t.num(0),
  claims: t.bool(false),
  /** For `keepstone`: seconds until it lands, and the metres that it falls. */
  delay: t.num(1.5),
  drop: t.num(60),
  /** For `shape`: the land tool. */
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
  const why = caster !== undefined && caster.mana < spell.cost ? 'no-mana' : cast(world, e, id, spell);
  const { player } = world.need(e, Wizard);
  if (why === undefined) {
    if (caster !== undefined) caster.mana -= spell.cost;
    world.emit(SpellCast, { player, spell: id });
  } else {
    world.emit(Refused, { player, spell: id, why });
  }
  const tick = world.tick + Math.max(1, Math.round((why === undefined ? spell.wait : RETRY) / world.dt));
  const known = hands.ready.find((r) => r.spell === id);
  if (known === undefined) hands.ready.push({ spell: id, tick });
  else known.tick = tick;
}

/** Casts a spell where the wizard looks. Returns why it could not, if it could not. */
function cast(world: World, e: Entity, id: string, spell: Spell): string | undefined {
  const carpet: CarpetData = world.need(e, Carpet), from = world.need(e, Transform).position;
  const { yaw, pitch } = carpet.want;
  const { player } = world.need(e, Wizard);
  if (spell.does === 'bolt') {
    const eye = { x: from.x, y: from.y + carpet.eye, z: from.z };
    launchBolt(world, id, spell, player, eye, yaw, pitch, findTarget(world, spell, player, eye, yaw, pitch));
    return undefined;
  }
  const at = aimAt(groundOf(world), from, carpet.eye, yaw, pitch, spell.range);
  if (spell.does === 'shape') {
    shapeLand(world, e, spell.tool, at, yaw);
    return undefined;
  }
  const { square, does } = keepstoneAt(world, player, at.x, at.z);
  if (does !== 'build' && does !== 'grow') return does;
  const place = Transform.schema.position.create().set(square.x, landOf(world).surfaceAt(square.x, square.z) + spell.drop, square.z);
  world.instantiate('keepstone', Transform.with({ position: place }),
    Keepstone.with({ owner: player, cost: spell.cost, speed: spell.drop / spell.delay }));
  return undefined;
}
