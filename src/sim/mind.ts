// How a computer plays a wizard. It looks at the world as a player can, and decides what the player's mouse and keys would do: where to
// look and fly, and which spells to hold and cast. The rival's carpets fly by it, and so does the scripted player of the tests, which sends
// the same decisions as commands. It keeps no memory of its own, so a match loaded from a save goes on the same.

import {
  defineComponent, defineKind, defineSystem, sameAtan2, sameCos, sameSin, t, Transform, wrapAngle, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { hash2 } from 'display-engine/procgen/gen';
import { Balloon } from './balloons.ts';
import { findTarget } from './bolts.ts';
import { castleOf, Castle, groundOf, halfOf, hasLevel, keepstoneAt, manaFor, siteAt, type CastleData } from './castle.ts';
import { levelTime } from './clock.ts';
import { difficultyOf } from './difficulty.ts';
import { Carpet, type Fly } from './flight.ts';
import { goalOf } from './goal.ts';
import { canHurt, Creature, isProof, Life } from './harm.ts';
import { Hoarder } from './hoarder.ts';
import { landOf } from './land.ts';
import { Globe, NOBODY, Purse } from './mana.ts';
import { isStranded, Maw } from './maw.ts';
import { Mirage, standsFor } from './mirage.ts';
import { isAsleep, Sleeper } from './sleeper.ts';
import { aimAt, aimOf, costOf, Hands, readyAt, SpellKind } from './spells.ts';
import { Stinger, Swarm } from './stingers.ts';
import { isUnvisited, Stone } from './stones.ts';
import { willFloodAt } from './tide.ts';
import { canRise, Soldier, soldiersOf } from './undead.ts';
import { House } from './village.ts';
import { Warden } from './warden.ts';
import { atHome, Body, Caster, isFallen, isHeld, isUnseen, mostMana, spellLevel, Wizard } from './wizard.ts';

/** How one computer wizard plays: how quick and sure its hands are, and what it cares for. */
export const MindKind = defineKind('mind', {
  /** Seconds between two decisions. */
  every: t.num(0.1),
  /** How far its aim strays from what it looks at, at most. Wizards and castles are aimed at with this, so it decides how a fight goes. */
  wobble: t.angle(0),
  /** The share of the time in which it is ready to press a button: 1 never hesitates. */
  eager: t.num(1),
  /** The share of the time in which it hunts and claims. For the rest it circles its castle, which sets the pace of a match. */
  busy: t.num(1),
  /** The share of full speed that it flies at. */
  speed: t.num(1),
  /** Metres above the ground that it likes to fly. */
  lift: t.num(12),
  /** Health at which it breaks off and goes home. */
  careful: t.num(40),
  /** Castle level and seconds of play before it raids another's castle. A level of 99 never raids. */
  raidLevel: t.int(99),
  raidAfter: t.num(0),
  /** Seconds from the start of one raid to the next, and how long one lasts at most. */
  raidEvery: t.num(240),
  raidFor: t.num(120),
  /** Whose castle it raids: the nearest, or the one that holds the most. */
  raids: t.oneOf('near', 'rich'),
  /** The share of the target that another's castle must hold for it to raid that one at any time. Above 1, it never does. */
  alarm: t.num(2),
  /** Seconds of play after which it rests no more and raids no one only for being close to winning, so that a long match comes to an end. */
  hurries: t.num(1500),
  /** Metres from its castle at which it turns back when another wizard attacks that castle. 0 leaves the castle to its archers. */
  defends: t.num(0),
  /** Metres from its own way at which it claims mana that another wizard has claimed. 0 leaves such mana alone. */
  steals: t.num(0),
  /** Metres that it goes out of its way to hunt a creature rather than claim a globe. Below 0, it prefers the globe. */
  hunts: t.num(-40),
  /** Metres at which it shoots at another wizard that it meets, and at a balloon. In a raid it shoots at any balloon near. */
  fights: t.num(0),
  balloons: t.num(0),
  /** Metres at which it goes to claim a village house. 0 leaves villages alone. */
  villages: t.num(0),
  /** The most metres that the ground may differ in height where it builds its castle. It builds on dry land, unless it finds none so even. */
  even: t.num(4),
  /** Metres along a side of the square that it wants so even. */
  plot: t.num(40),
});
export type Mind = DataOf<typeof MindKind.schema>;

/** A wizard that the computer plays. */
export const Rival = defineComponent('Rival', { mind: t.ref('mind'), name: t.ref('text', '') }, { args: ['mind'] });

/** How a rival plays at the difficulty that the player chose. */
export function mindOf(world: World, e: Entity): Mind {
  const mind = contentOf(world).content.get(MindKind, world.need(e, Rival).mind), { busy, eager, later } = difficultyOf(world);
  return { ...mind, busy: mind.busy * busy, eager: Math.min(1, mind.eager * eager), raidAfter: mind.raidAfter + later };
}

interface Vec { x: number; y: number; z: number }

/** What a wizard is about to do. */
interface Plan {
  /** Where it looks and flies. */
  to: Vec;
  spell: string | undefined;
  /** Metres from which it casts. */
  within: number;
  /** Metres from the place, to each side, where a spell for a castle or a castle's ground still counts. */
  half?: number;
  /** Metres that it keeps from the place, circling it. 0 flies right to it. */
  circle?: number;
  /** True when the aim strays: at wizards and castles. */
  strays?: boolean;
  /** True for a castle's place that is neither even nor dry, when there is no better. */
  rough?: boolean;
  /** True for a spell that is not aimed. */
  self?: boolean;
}

/** What it would send: the `fly` command, and the spell it wants in a hand. */
export interface Decision { fly: DataOf<typeof Fly.schema>; hold: { hand: 'left' | 'right'; spell: string } | undefined }

const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.sqrt(x * x + z * z);
};

function nearest(world: World, from: { x: number; z: number }, among: Iterable<Entity>, within = Infinity): Entity {
  let best = 0, least = within;
  for (const e of among) {
    const d = flat(from, world.need(e, Transform).position);
    if (d < least) { best = e; least = d; }
  }
  return best;
}

const placeOf = (world: World, e: Entity): Vec => world.need(e, Transform).position;

/** True where a castle would stand on even, dry land that no tide will reach. Keepstone can build elsewhere too, but a computer wizard keeps to such land. */
function isEven(world: World, mind: Mind, at: { x: number; z: number }): boolean {
  const land = landOf(world), { lowest, highest, wet } = land.survey({ ...siteAt(world, land, at.x, at.z).square, half: mind.plot / 2 });
  return !wet && lowest >= 0 && highest - lowest <= mind.even && !willFloodAt(world, at);
}

/** The nearest place, looking outwards ring by ring, where a castle can stand: on even, dry land, or anywhere when there is none. */
function site(world: World, player: number, from: Vec, mind: Mind): { at: Vec; rough: boolean } | undefined {
  const step = 20;
  let rough: Vec | undefined;
  for (let ring = 0; ring <= 25; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]] as const) {
        const x = from.x + dx * step, z = from.z + dz * step;
        if (Math.max(Math.abs(x), Math.abs(z)) >= 400 || keepstoneAt(world, player, x, z).does !== 'build') continue;
        const at = { x, y: groundOf(world).surfaceAt(x, z), z };
        if (isEven(world, mind, at)) return { at, rough: false };
        rough ??= at;
      }
    }
  }
  return rough === undefined ? undefined : { at: rough, rough: true };
}

/** True when a wizard knows a spell, its level is open, it is ready and they can pay. */
export function canCast(world: World, e: Entity, id: string): boolean {
  const hands = world.need(e, Hands);
  if (!hands.knows.includes(id) || world.tick < readyAt(hands, id)) return false;
  const spell = contentOf(world).content.get(SpellKind, id);
  return spell.level <= spellLevel(world, e) && world.need(e, Caster).mana >= costOf(world, e, spell);
}

function planFor(world: World, e: Entity, player: number, at: Vec, mind: Mind): Plan {
  const home = castleOf(world, player), ground = groundOf(world);
  const life = world.get(e, Life), health = life?.points ?? 100, { mana } = world.need(e, Caster);
  const over = (p: { x: number; z: number }): Vec => ({ x: p.x, y: ground.surfaceAt(p.x, p.z), z: p.z });

  // Look after itself first.
  const foe = nearest(world, at, world.query(Wizard, Life).entities().filter((o) => o !== e && canHurt(world, o, player) && !isUnseen(world, o, player)), mind.fights);
  const threatened = foe !== 0 || (life !== undefined && health < 80 && !atHome(world, e));
  if (isHeld(world, e) && canCast(world, e, 'tailwind')) return { to: home?.at ?? over(at), spell: 'tailwind', within: Infinity, self: true };
  if (foe !== 0 && health < 45 && canCast(world, e, 'mirror')) return { to: placeOf(world, foe), spell: 'mirror', within: Infinity, self: true };
  if (threatened && health < 75 && canCast(world, e, 'ward')) return { to: foe === 0 ? over(at) : placeOf(world, foe), spell: 'ward', within: Infinity, self: true };
  if (health < 60 && !atHome(world, e) && canCast(world, e, 'mend')) return { to: home?.at ?? over(at), spell: 'mend', within: Infinity, self: true };
  // Stingers hurt only together. A wind leaves them behind, and then they come one at a time.
  if (health < 70 && chased(world, e, at) >= 3 && canCast(world, e, 'tailwind')) return { to: home?.at ?? over({ x: 0, z: 0 }), spell: 'tailwind', within: Infinity, self: true };
  if (home !== undefined && (health < mind.careful || (atHome(world, e) && health < 80))) {
    const flees = flat(at, home.at) <= 120 ? undefined : ['homeward', 'tailwind'].find((id) => canCast(world, e, id));
    return flees !== undefined ? { to: home.at, spell: flees, within: Infinity, self: true } : { to: home.at, spell: undefined, within: 0, circle: 24 };
  }

  if (home === undefined) {
    const place = site(world, player, at, mind);
    if (place !== undefined) return { to: place.at, spell: 'keepstone', within: 55, rough: place.rough };
  } else {
    const next = home.castle.level + 1;
    if (hasLevel(world, next) && world.need(home.e, Purse).mana >= manaFor(world, next)) {
      // It waits by the castle, where it recovers fastest, until it can pay.
      return { to: over(home.at), spell: 'keepstone', within: 55 };
    }
  }

  const attacker = home === undefined ? 0 : attackerOf(world, player, home.castle, home.at);
  if (home !== undefined && attacker !== 0 && mana > 20) {
    const away = flat(at, home.at);
    if (away > 60 && away < mind.defends) {
      return canCast(world, e, 'homeward') && away > 150 ? { to: home.at, spell: 'homeward', within: Infinity, self: true } : { to: over(home.at), spell: undefined, within: 0 };
    }
    if (away <= 60 && mind.defends > 0) return duelPlan(world, e, at, attacker, health, mana);
  }

  const raid = raidPlan(world, e, player, at, mind, home?.castle, health, mana);
  if (raid !== undefined) return raid;
  // It stands and fights near its castle. Elsewhere it breaks off now and then, or two of them would fight for ever while mana lies about.
  const guards = home !== undefined && foe !== 0 && flat(home.at, placeOf(world, foe)) < 100;
  const fights = guards || hash2(world.seed + 13 * player, Math.floor((world.tick * world.dt) / 12), 6) < 0.5;
  if (foe !== 0 && mana > 20 && fights) return duelPlan(world, e, at, foe, health, mana);
  if (mind.balloons > 0 && mana > 30) {
    const balloon = nearest(world, at, world.query(Balloon, Life).entities().filter((o) => canHurt(world, o, player)), mind.balloons);
    if (balloon !== 0) return { to: placeOf(world, balloon), spell: 'spark', within: 80 };
  }
  const stone = stonePlan(world, e, at, home?.castle);
  if (stone !== undefined) return stone;

  // Each stretch of 15 seconds is for hunting or for rest.
  if (home !== undefined && levelTime(world) < mind.hurries && hash2(world.seed + 7 * player, Math.floor((world.tick * world.dt) / 15), 4) >= mind.busy) {
    return { to: over(home.at), spell: undefined, within: 0, circle: 45 };
  }

  const loose = (o: Entity): boolean => {
    const { owner } = world.need(o, Globe);
    return owner < 0 || (owner !== player && flat(at, placeOf(world, o)) < mind.steals);
  };
  const free = nearest(world, at, world.query(Globe, Purse).entities().filter(loose));
  const worm = nearest(world, at, world.query(Creature, Life).entities().filter((o) => world.need(o, Creature).crushable && canHurt(world, o, player)), 60);
  if (worm !== 0) return { to: placeOf(world, worm), spell: canCast(world, e, 'keepstone') && mana > 60 && stays(world, worm) ? 'keepstone' : 'spark', within: 60, circle: 40 };
  const warden = health < 85 || mana < 60 || !canCast(world, e, 'arc') ? 0 : nearest(world, at, world.query(Warden, Life), 120);
  const angry = world.query(Warden).entities().find((o) => world.need(o, Warden).foe === e) ?? 0;
  if (warden !== 0 || (angry !== 0 && canCast(world, e, 'arc'))) return { to: placeOf(world, angry !== 0 ? angry : warden), spell: 'arc', within: 42, circle: 30 };
  const great = greatPlan(world, e, player, at, health, mana, home?.castle.level ?? 0);
  if (great !== undefined) return great;
  const prey = nearest(world, at, world.query(Creature, Life).entities().filter((o) => canHurt(world, o, player) && !isProof(world, o, false)
    && !world.has(o, Maw) && !world.has(o, Sleeper)
    && (leaderOf(world, o) === NOBODY || flat(at, placeOf(world, o)) < 90)));
  const toFree = free === 0 ? Infinity : flat(at, placeOf(world, free)), toPrey = prey === 0 ? Infinity : flat(at, placeOf(world, prey));
  const house = houseFor(world, at, player, mind);
  if (house !== 0 && flat(at, placeOf(world, house)) < Math.min(toFree, toPrey) + 20) {
    const { x, y, z } = placeOf(world, house);
    return { to: { x, y: y + world.need(house, House).middle, z }, spell: 'claim', within: 90 };
  }
  if (free !== 0 && toFree < toPrey - mind.hunts) {
    const eater = guardOf(world, placeOf(world, free));
    return eater === 0 ? { to: placeOf(world, free), spell: 'claim', within: 80 } : hoarderPlan(world, e, eater, health, mana);
  }
  if (prey !== 0) {
    const guard = guardOf(world, placeOf(world, prey));
    return guard !== 0 ? hoarderPlan(world, e, guard, health, mana) : { to: placeOf(world, prey), spell: 'spark', within: 70 };
  }
  // Creatures underground: it waits over the nearest for it to come up.
  const under = nearest(world, at, world.query(Creature, Life).entities().filter((o) => !isProof(world, o, false) && leaderOf(world, o) === NOBODY && !world.has(o, Maw) && !world.has(o, Sleeper)));
  if (under !== 0) return { to: over(placeOf(world, under)), spell: undefined, within: 0, circle: 30 };
  return wakePlan(world, e, at, health, mana, home?.castle.level ?? 0) ?? { to: home?.at ?? at, spell: undefined, within: 0, circle: 30 };
}

/** Metres from a hoarder within which it soon eats what falls. */
const EATS = 45;

/** The weakest hoarder near a place, or 0. It comes before any globe or egg there: it would eat the mana, and lay as many eggs again. */
function guardOf(world: World, to: Vec): Entity {
  let best = 0, least = Infinity;
  for (const o of world.query(Hoarder, Life)) {
    const { points } = world.need(o, Life);
    if (points > 0 && points < least && flat(to, placeOf(world, o)) < EATS) { best = o; least = points; }
  }
  return best;
}

/** Mana that it keeps back when it spends a siege spell on hoarders. */
const SPARE = 40;

/**
 * Hunts a hoarder. It sees less far than Spark reaches, so it is shot from outside its sight. In a pack, the others eat what one drops, so a pack gets
 * a burning rock or a storm, which hurt them all.
 */
function hoarderPlan(world: World, e: Entity, prey: Entity, health: number, mana: number): Plan {
  const to = placeOf(world, prey), { sees } = world.need(prey, Hoarder), pack = world.query(Hoarder).entities().filter((o) => flat(to, placeOf(world, o)) < 25).length;
  if (pack > 1 && health > 70) {
    const { content } = contentOf(world);
    const spell = ['firemount', 'skyfall', 'squall'].find((id) => canCast(world, e, id) && mana > costOf(world, e, content.get(SpellKind, id)) + SPARE);
    if (spell !== undefined) return { to, spell, within: 56, half: 8 };
  }
  return { to, spell: 'spark', within: sees + 20, circle: sees + 8 };
}

/** The castle level from which it takes on a sleeper: it then has the mana for so long a fight. */
const SLEEPER_LEVEL = 4;

/** Fights a harbour maw from medium range, on ground that it raises under it when it can, and a sleeper that is awake. */
function greatPlan(world: World, e: Entity, player: number, at: Vec, health: number, mana: number, level: number): Plan | undefined {
  // Once in a fight it stays longer than it would need to start one.
  const fit = (o: Entity): boolean => (world.need(o, Life).points < world.need(o, Life).most ? health > 50 && mana > 10 : health > 80 && mana > 80);
  const sleeper = nearest(world, at, world.query(Sleeper, Life).entities().filter((o) => canHurt(world, o, player) && level >= SLEEPER_LEVEL && fit(o)), 200);
  if (sleeper !== 0) return { to: placeOf(world, sleeper), spell: 'spark', within: 80, circle: 50 };
  const others = [...world.query(Creature, Life).entities().filter((o) => !world.has(o, Maw) && canHurt(world, o, player) && !isProof(world, o, false)),
    ...world.query(Globe).entities().filter((g) => world.need(g, Globe).owner !== player)];
  const maw = nearest(world, at, world.query(Maw, Life).entities().filter((o) => canHurt(world, o, player) && fit(o)));
  if (maw === 0 || nearest(world, at, others, flat(at, placeOf(world, maw)) - 20) !== 0) return undefined;
  const { x, y, z } = placeOf(world, maw);
  if (!isStranded(world, maw) && canCast(world, e, 'upheave') && flat(at, { x, z }) < 75) return { to: { x, y: 0, z }, spell: 'upheave', within: 75, circle: 55 };
  return { to: { x, y, z }, spell: 'spark', within: 80, circle: 55 };
}

/** With nothing else left, it wakes a sleeper, from as far as it can. */
function wakePlan(world: World, e: Entity, at: Vec, health: number, mana: number, level: number): Plan | undefined {
  const sleeper = nearest(world, at, world.query(Sleeper, Life).entities().filter((o) => isAsleep(world, o)));
  if (sleeper === 0 || level < SLEEPER_LEVEL || health < 90 || mana < 130) return undefined;
  const { x, z } = placeOf(world, sleeper), spell = ['upheave', 'furrow', 'skyfall'].find((id) => canCast(world, e, id));
  return spell === undefined ? undefined : { to: { x, y: groundOf(world).surfaceAt(x, z), z }, half: 30, spell, within: 75, circle: 55 };
}

/** The player that a creature fights for, when it is a soldier that one has raised. Such a soldier holds no mana. */
const leaderOf = (world: World, e: Entity): number => world.get(e, Soldier)?.owner ?? NOBODY;

/** How many stingers chase a wizard close by. */
const chased = (world: World, e: Entity, at: Vec): number => world.query(Stinger).entities()
  .filter((s) => world.get(world.need(s, Stinger).swarm, Swarm)?.prey === e && flat(at, placeOf(world, s)) < 25).length;

/** True when a creature will still be where it is once a keepstone lands. */
function stays(world: World, e: Entity): boolean {
  const mirage = world.get(e, Mirage);
  return mirage === undefined || standsFor(world, mirage) > 1.7;
}

/** The nearest house worth claiming: a free one, or a rival's that stands well away from their archers. */
function houseFor(world: World, at: Vec, player: number, mind: Mind): Entity {
  if (mind.villages === 0) return 0;
  return nearest(world, at, world.query(House, Purse).entities().filter((h) => {
    const { owner } = world.need(h, House), castle = owner === NOBODY ? undefined : castleOf(world, owner);
    return owner !== player && world.need(h, Purse).mana > 0 && (castle === undefined || flat(castle.at, placeOf(world, h)) > 110);
  }), mind.villages);
}

/** Fights another wizard: with the strongest spell that is ready, and Spark in between. */
function duelPlan(world: World, e: Entity, at: Vec, foe: Entity, health: number, mana: number): Plan {
  const to = placeOf(world, foe), d = flat(at, to);
  const spell = canCast(world, e, 'siphon') && d < 55 && mana < mostMana(world, e) - 40 ? 'siphon'
    : canCast(world, e, 'grapple') && d > 30 && health > 70 ? 'grapple'
    : canCast(world, e, 'arc') && d < 40 ? 'arc' : 'spark';
  return { to, spell, within: 80, circle: 35, strays: true };
}

/** Flies to the nearest stone that teaches a spell it does not know, once its castle is within a level of opening that spell. */
function stonePlan(world: World, e: Entity, at: Vec, castle: CastleData | undefined): Plan | undefined {
  if (castle === undefined) return undefined;
  const { content } = contentOf(world);
  const stone = nearest(world, at, world.query(Stone, Transform).entities().filter((s) => {
    const { gives, spell } = world.need(s, Stone);
    return gives === 'spell' && isUnvisited(world, s, e) && content.get(SpellKind, spell).level <= castle.level + 1;
  }));
  return stone === 0 ? undefined : { to: placeOf(world, stone), spell: undefined, within: 0 };
}

/** The other wizard who is attacking a player's castle now: one who stands near it while it is being hurt. 0 for none that the player can see. */
function attackerOf(world: World, player: number, castle: CastleData, at: Vec): Entity {
  if ((world.tick - castle.hurtAt) * world.dt > 8) return 0;
  return nearest(world, at, world.query(Wizard, Life).entities().filter((o) => canHurt(world, o, player) && !isUnseen(world, o, player)), 130);
}

/** The castle that a wizard means to raid now, or 0: in its time for raids one that it likes, and at any time one that is close to winning. */
export function raidTarget(world: World, player: number, at: { x: number; z: number }, mind: Mind, castle: CastleData | undefined): Entity {
  const now = levelTime(world), since = now - mind.raidAfter;
  if (castle === undefined || castle.level < mind.raidLevel) return 0;
  const others = world.query(Castle, Purse).entities().filter((c) => {
    const other = world.need(c, Castle);
    return other.owner !== player && world.tick >= other.guardUntil && world.need(c, Purse).mana > 0;
  });
  if (others.length === 0) return 0;
  const richest = others.reduce((a, b) => (world.need(b, Purse).mana > world.need(a, Purse).mana ? b : a));
  if (now < mind.hurries && world.need(richest, Purse).mana >= goalOf(world).target * mind.alarm) return richest;
  if (since < 0) return 0;
  // While all the mana lies in castles there is nothing else to do, and a raid goes on.
  const loose = world.query(Creature).entities().some((c) => !isProof(world, c, false) && leaderOf(world, c) === NOBODY) || world.query(Globe).entities().some((g) => world.need(g, Globe).owner !== player);
  if (since % mind.raidEvery >= mind.raidFor && loose) return 0;
  return mind.raids === 'rich' ? richest : nearest(world, at, others);
}

/** True when a wizard is fit to set out on a raid, or to stay when they are there. */
const isFit = (there: boolean, health: number, mana: number): boolean => (there ? mana >= 12 : health >= 85 && mana >= 95);

/** The castle that a computer wizard is on its way to raid, or 0. The page warns a player whose castle it is. */
export function raidOf(world: World, e: Entity): Entity {
  const { player } = world.need(e, Wizard), mind = mindOf(world, e), at = placeOf(world, e);
  if (isFallen(world, e)) return 0;
  const target = raidTarget(world, player, at, mind, castleOf(world, player)?.castle);
  return target !== 0 && isFit(flat(at, placeOf(world, target)) < 130, world.get(e, Life)?.points ?? 100, world.need(e, Caster).mana) ? target : 0;
}

/** Raids another's castle: a siege spell whenever one is ready, and circling out of the arrows' way until the next. */
function raidPlan(world: World, e: Entity, player: number, at: Vec, mind: Mind, castle: CastleData | undefined, health: number, mana: number): Plan | undefined {
  const target = raidTarget(world, player, at, mind, castle);
  if (target === 0) return undefined;
  const to = placeOf(world, target), d = flat(at, to);
  // It sets out only when it is ready, and stays while it has health and mana.
  const there = d < 130;
  if (!isFit(there, health, mana)) return undefined;
  const top = { x: to.x, y: to.y + 6, z: to.z };
  // Soldiers first: while the archers shoot at them, they shoot less at the wizard.
  const army = there && canCast(world, e, 'raise-the-dead') && mana > 110 ? armyPlan(world, player, at, to, halfOf(world, world.need(target, Castle))) : undefined;
  if (army !== undefined) return army;
  for (const spell of ['firemount', 'squall', 'skyfall']) {
    if (canCast(world, e, spell)) return { to: top, half: halfOf(world, world.need(target, Castle)), spell, within: 56, circle: 40, strays: true };
  }
  // Between two spells it takes the mana that lies about, and shoots at balloons with mana that the next spell does not need.
  const free = nearest(world, at, world.query(Globe, Purse).entities().filter((o) => world.need(o, Globe).owner !== player), there ? 70 : 0);
  if (free !== 0) return { to: placeOf(world, free), spell: 'claim', within: 80 };
  const balloon = nearest(world, at, world.query(Balloon, Life).entities().filter((o) => canHurt(world, o, player)), there && mana > 75 ? 50 : 0);
  if (balloon !== 0) return { to: placeOf(world, balloon), spell: 'spark', within: 80, circle: 45 };
  return { to: top, spell: undefined, within: 0, circle: 70 };
}

/** Raises soldiers a little way outside a castle's walls, on the wizard's side of it, when they have few left and the land there is dry. */
function armyPlan(world: World, player: number, at: Vec, castle: Vec, half: number): Plan | undefined {
  const spell = contentOf(world).content.get(SpellKind, 'raise-the-dead'), far = Math.max(1, flat(at, castle));
  if (soldiersOf(world, spell.undead, player).length > 4) return undefined;
  const x = castle.x + ((at.x - castle.x) / far) * (half + 30), z = castle.z + ((at.z - castle.z) / far) * (half + 30);
  return canRise(world, { x, z }) ? { to: { x, y: groundOf(world).surfaceAt(x, z), z }, spell: 'raise-the-dead', within: 56, circle: 25 } : undefined;
}

/** What a computer wizard does now. */
export function decide(world: World, e: Entity, mind: Mind): Decision {
  const { player } = world.need(e, Wizard), carpet = world.need(e, Carpet), hands = world.need(e, Hands);
  const at = placeOf(world, e);
  const plan = planFor(world, e, player, at, mind);
  const eye = { x: at.x, y: at.y + carpet.eye, z: at.z }, far = flat(plan.to, at);
  // The dice change a few times a second, so that a miss is a miss for a moment and not a blur.
  const dice = (n: number): number => hash2(world.seed + 31 * player, Math.floor(world.tick / 8), n);
  const stray = plan.strays === true ? mind.wobble : 0;
  const yaw = wrapAngle(sameAtan2(plan.to.x - eye.x, plan.to.z - eye.z) + (dice(1) * 2 - 1) * stray);
  const pitch = sameAtan2(plan.to.y - eye.y, far) + (dice(2) * 2 - 1) * stray * 0.6;

  const spell = plan.spell;
  let cast = spell !== undefined && (plan.self === true || far < plan.within) && dice(3) < mind.eager && !isFallen(world, e);
  if (cast && plan.self !== true) cast = lands(world, e, player, at, eye, yaw, pitch, spell!, plan, mind);
  const hand = spell === 'spark' ? 'left' : 'right';

  const circle = plan.circle ?? 0;
  let forward = far > plan.within * 0.6 ? 1 : 0.25, right = 0;
  if (circle > 0) {
    forward = far > circle + 12 ? 1 : far < circle - 8 ? -0.6 : 0.15;
    // Round it, first one way and then the other, which is what dodges shots.
    if (far < circle + 30) right = hash2(world.seed + player, Math.floor(world.tick / 75), 9) < 0.5 ? 1 : -1;
  }
  return {
    fly: {
      yaw, pitch,
      climb: Math.max(-1, Math.min(1, (mind.lift - carpet.lift) / 5)),
      forward: forward * mind.speed, right: right * mind.speed,
      leftHand: cast && hand === 'left',
      rightHand: cast && hand === 'right',
    },
    hold: spell !== undefined && hands[hand] !== spell ? { hand, spell } : undefined,
  };
}

/** True when a spell cast along this look does what the plan wants. */
function lands(world: World, e: Entity, player: number, at: Vec, eye: Vec, yaw: number, pitch: number, id: string, plan: Plan, mind: Mind): boolean {
  const spell = contentOf(world).content.get(SpellKind, id);
  if (aimOf(spell) === 'target') return (plan.strays === true && spell.does === 'bolt') || findTarget(world, spell, e, eye, yaw, pitch) !== 0;
  const aim = aimAt(groundOf(world), at, eye.y - at.y, yaw, pitch, spell.range);
  if (spell.does === 'keepstone') {
    const { does } = keepstoneAt(world, player, aim.x, aim.z);
    // On the way to its place, the look may cross a hill or water where a castle could stand but it does not want one.
    if (does === 'build') return plan.rough === true ? flat(aim, plan.to) < mind.plot / 2 : isEven(world, mind, aim);
    return does === 'grow' || does === 'crush';
  }
  // Land spells and siege spells: only when the look really lands near where it is meant to, since a hill may be in the way.
  if (spell.does === 'dead') return flat(aim, plan.to) < 14 && canRise(world, aim);
  if (spell.does === 'eruption') return Math.max(Math.abs(aim.x - plan.to.x), Math.abs(aim.z - plan.to.z)) < (plan.half ?? 0);
  return flat(aim, plan.to) < (spell.does === 'shape' ? 7 : (plan.half ?? 0) + 6);
}

/** Flies every wizard that has a `Rival` mind. */
export const rivalSystem = defineSystem({
  name: 'rivals',
  stage: 'before',
  after: ['steer', 'choose'],
  run(world, dt) {
    for (const e of world.query(Rival, Wizard, Carpet, Hands, Caster)) {
      const mind = mindOf(world, e);
      if (world.tick % Math.max(1, Math.round(mind.every / dt)) !== 0) continue;
      const { fly, hold } = decide(world, e, mind);
      const hands = world.need(e, Hands);
      if (hold !== undefined && hands.knows.includes(hold.spell)) {
        const other = hold.hand === 'left' ? 'right' : 'left';
        if (hands[other] === hold.spell) hands[other] = hands[hold.hand];
        hands[hold.hand] = hold.spell;
      }
      world.need(e, Carpet).want = fly;
    }
  },
});
