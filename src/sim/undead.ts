// The undead: soldiers on foot, who march on their nearest enemy and shoot burning arrows. Raise the Dead calls some up for a while, to fight
// for the wizard who cast it. The Drowned are the wild kind: they walk out of the sea, and go for any house or castle until they are
// destroyed. Both kinds grow in number when they burn a house down. Water and ridges stop them, and they never look for a way round either.

import {
  defineComponent, defineEvent, defineKind, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Castle, halfOf } from './castle.ts';
import { levelTime } from './clock.ts';
import { canHurt, Creature, isProof, Life } from './harm.ts';
import { landOf } from './land.ts';
import { NOBODY, Purse, takeMana } from './mana.ts';
import { flat, type Flat, onCastle } from './seek.ts';
import { aimPoint, fireShot } from './shots.ts';
import { type Spell } from './spells.ts';
import { House, isFoeHouse } from './village.ts';
import { isUnseen, Wizard } from './wizard.ts';

/** One kind of undead. */
export const UndeadKind = defineKind('undead', {
  prefab: t.ref('prefab', ''),
  /** The most of them that one side has at once. At that number no more rise. */
  most: t.int(12),
  /** Mana of the level that goes into each. */
  mana: t.int(0),
  /** How many rise, at the most, from a house that they burn down. */
  perHouse: t.int(2),
});

export const Soldier = defineComponent('Soldier', {
  undead: t.ref('undead', ''),
  /** Metres a second. */
  speed: t.num(3),
  /** Metres at which it shoots, from a castle's walls or from anything else's middle; what it shoots, and seconds between two. */
  reach: t.num(35),
  shot: t.ref('shot', ''),
  every: t.num(2.5),
  /** The deepest water that it walks into, and how steep a slope it climbs, in metres up for each metre along. */
  wades: t.num(1),
  climbs: t.num(1),
  /** Seconds that it takes to rise, and metres that it keeps from the others. */
  rises: t.num(1.5),
  apart: t.num(2.4),
  /** Metres from its feet to its middle, which is where its `Transform` is. */
  middle: t.num(1.4),

  /** The player it fights for, or -1. */
  owner: t.int(-1).state(),
  /** The tick in which it falls apart, or 0 when it lasts until it is destroyed. */
  until: t.int(0).state(),
  since: t.int(0).state(),
  /** True once it has stood on dry land. Until then it walks along the sea bed, and after that deep water stops it. */
  landed: t.bool(false).state(),
  /** What it marches on, or 0. */
  foe: t.entity(),
});
type SoldierData = DataOf<typeof Soldier.schema>;

/** A place where undead rise: where Raise the Dead was cast, or a band of the Drowned that waits under the sea. */
export const Grave = defineComponent('Grave', {
  undead: t.ref('undead', '').state(),
  /** Seconds from the start of the level until they rise, and metres from the middle over which they do. */
  after: t.num(0),
  spread: t.num(9),
  /** How many, for a kind that holds no mana. For a kind that does, the mana in the grave's purse says. */
  count: t.int(0).state(),
  owner: t.int(-1).state(),
  until: t.int(0).state(),
}, { args: ['undead'] });

/** Raised when undead rise, from a house or out of the ground or the sea. */
export const UndeadRose = defineEvent('undead-rose', { undead: t.str(), owner: t.int(), count: t.int(), house: t.bool(), at: t.vec3() });

/** Raised when one is destroyed or its time is up. */
export const UndeadFell = defineEvent('undead-fell', { owner: t.int(), at: t.vec3() });

/** Ticks between two looks for the nearest enemy, and metres ahead that a soldier looks at the ground. */
const LOOKS = 15, AHEAD = 1.5;
/** Metres from a castle's walls that soldiers keep, and metres from its walls of the corners by which they go round it. */
const CLEAR = 2, CORNER = 3.5;

const kindOf = (world: World, id: string) => contentOf(world).content.get(UndeadKind, id);

/** The soldiers of a kind that a side has now. */
export const soldiersOf = (world: World, undead: string, owner: number): Entity[] => world.query(Soldier, Life).entities().filter((e) => {
  const s = world.need(e, Soldier);
  return s.undead === undead && s.owner === owner && world.need(e, Life).points > 0;
});

/** True where undead can rise out of the ground: on dry land with no castle on it. */
export function canRise(world: World, at: Flat): boolean {
  const land = landOf(world);
  return land.groundAt(at.x, at.z) > 0.3 && !land.waterAt(at.x, at.z) && !onCastle(world, at, CLEAR);
}

/** Casts Raise the Dead at a place. Returns why it could not, if it could not. */
export function raiseDead(world: World, spell: Spell, player: number, at: Flat): string | undefined {
  if (!canRise(world, at)) return 'needs-land';
  if (soldiersOf(world, spell.undead, player).length >= kindOf(world, spell.undead).most) return 'enough-dead';
  const position = Transform.schema.position.create().set(at.x, landOf(world).groundAt(at.x, at.z), at.z);
  world.instantiate('grave', Transform.with({ position }),
    Grave.with({ undead: spell.undead, count: Math.round(spell.amount), owner: player, until: world.tick + Math.round(spell.lasts / world.dt) }));
  return undefined;
}

/** Brings undead up out of graves and burned houses, as many as each side may have. Only here, so that no two places overstep the limit in one tick. */
export const riseSystem = defineSystem({
  name: 'rising',
  stage: 'step',
  after: ['cast', 'bolts', 'shots'],
  run(world, dt) {
    const numbers = new Map<string, number>();
    const rise = (undead: string, owner: number, until: number, want: number, from: Entity, spread: number): void => {
      const kind = kindOf(world, undead), key = `${undead} ${owner}`, at = world.need(from, Transform).position, house = world.has(from, House);
      const has = numbers.get(key) ?? soldiersOf(world, undead, owner).length;
      const count = Math.min(want, kind.most - has, kind.mana > 0 ? Math.floor((world.get(from, Purse)?.mana ?? 0) / kind.mana) : want);
      if (count <= 0) return;
      numbers.set(key, has + count);
      const turn = world.random();
      for (let i = 0; i < count; i++) {
        const angle = ((i + turn) / count) * 2 * Math.PI;
        let far = spread * (0.5 + world.random() * 0.5);
        const spot = (): Flat => ({ x: at.x + sameSin(angle) * far, z: at.z + sameCos(angle) * far });
        // Nearer to the middle where the land ends.
        const dry = canRise(world, at);
        for (let tries = 0; dry && tries < 3 && !canRise(world, spot()); tries++) far /= 2;
        const { x, z } = dry && !canRise(world, spot()) ? at : spot();
        const position = Transform.schema.position.create().set(x, landOf(world).groundAt(x, z), z);
        world.instantiate(kind.prefab, Transform.with({ position }), Soldier.with({ undead, owner, until, since: world.tick, landed: dry }),
          ...(kind.mana > 0 ? [Purse.with({ mana: takeMana(world, from, kind.mana) })] : []));
      }
      world.emit(UndeadRose, { undead, owner, count, house, at: at.clone() });
    };
    for (const e of world.query(Grave)) {
      const grave = world.need(e, Grave), { mana, most } = kindOf(world, grave.undead), purse = world.get(e, Purse);
      if (levelTime(world) < grave.after) continue;
      const band = mana > 0 ? Math.min(most, Math.floor((purse?.mana ?? 0) / mana)) : 0;
      // A band of the Drowned comes together: it waits under the sea until there is room for all of it, or for as many as there can ever be.
      if (band > most - soldiersOf(world, grave.undead, grave.owner).length) continue;
      rise(grave.undead, grave.owner, grave.until, mana > 0 ? band : grave.count, e, grave.spread);
      if (mana === 0 || purse === undefined || purse.mana < mana) world.despawn(e);
    }
    for (const e of world.query(House, Purse)) {
      const house = world.need(e, House);
      if (house.health <= 0 && house.raises !== '') rise(house.raises, house.raisesFor, house.raisesUntil, kindOf(world, house.raises).perHouse, e, 5);
    }
  },
});

/** Metres along the ground to a thing, or to the walls of a castle. */
function gapTo(world: World, at: Flat, e: Entity): number {
  const p = world.need(e, Transform).position, castle = world.get(e, Castle);
  if (castle === undefined) return flat(at, p);
  const half = halfOf(world, castle), x = Math.max(0, Math.abs(at.x - p.x) - half), z = Math.max(0, Math.abs(at.z - p.z) - half);
  return Math.sqrt(x * x + z * z);
}

/** The living that a soldier fights: rival wizards whom it can see, hostile creatures and other soldiers. The Drowned leave creatures alone. */
function* livingFoes(world: World, owner: number): Generator<Entity> {
  for (const e of world.query(Life, Transform)) {
    if (!canHurt(world, e, owner) || isProof(world, e, false)) continue;
    if (world.has(e, Wizard) ? !isUnseen(world, e, owner) : world.has(e, Soldier) || (owner !== NOBODY && world.get(e, Creature)?.hostile === true)) yield e;
  }
}

/** The buildings that a soldier fights: others' castles, and the houses that they have claimed. The Drowned attack every one. */
function* buildingFoes(world: World, owner: number): Generator<Entity> {
  for (const e of world.query(Castle)) if (world.need(e, Castle).owner !== owner) yield e;
  for (const e of world.query(House)) {
    const house = world.need(e, House);
    if (isFoeHouse(house, owner) && (owner === NOBODY || house.owner !== NOBODY)) yield e;
  }
}

function nearest(world: World, at: Flat, among: Iterable<Entity>, within = Infinity): Entity {
  let best = 0, least = within;
  for (const e of among) {
    const d = gapTo(world, at, e);
    if (d < least) { best = e; least = d; }
  }
  return best;
}

/** What a soldier marches on. The Drowned have eyes only for buildings. */
function foeFor(world: World, s: SoldierData, at: Flat): Entity {
  const building = nearest(world, at, buildingFoes(world, s.owner));
  if (s.owner === NOBODY) return building;
  const other = nearest(world, at, livingFoes(world, s.owner), building === 0 ? Infinity : gapTo(world, at, building));
  return other !== 0 ? other : building;
}

export const soldierSystem = defineSystem({
  name: 'soldiers',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Soldier).size === 0) return;
    const land = landOf(world), all = world.query(Soldier, Life).entities();
    for (const e of all) {
      const s = world.need(e, Soldier), place = world.need(e, Transform), at = place.position;
      if (world.need(e, Life).points <= 0) continue;
      if (s.until > 0 && world.tick >= s.until) {
        world.emit(UndeadFell, { owner: s.owner, at: at.clone() });
        world.despawn(e);
        continue;
      }
      const creature = world.need(e, Creature), v = creature.velocity.set(0, 0, 0);
      const up = s.rises > 0 ? Math.min(1, ((world.tick - s.since) * dt) / s.rises) : 1;
      if (up === 1) {
        if (!world.isAlive(s.foe) || (world.tick + e) % LOOKS === 0) s.foe = foeFor(world, s, at);
        if (s.foe !== 0) {
          // They stop one behind another, not all in one row.
          march(world, s, e, at, v, gapTo(world, at, s.foe) > s.reach - (e % 4) * 2, all, dt);
          const to = world.need(s.foe, Transform).position;
          const way = v.x !== 0 || v.z !== 0 ? v : { x: to.x - at.x, z: to.z - at.z };
          setYaw(place.rotation, sameAtan2(way.x, way.z));
        }
      }
      const ground = land.groundAt(at.x, at.z);
      const depth = land.depthAt(at.x, at.z);
      s.landed ||= ground > 0.3 && depth === 0;
      creature.hidden = !s.landed && depth > 2 * s.middle;
      at.y = ground + s.middle - 2 * s.middle * (1 - up);
      if (up === 1 && s.landed && (world.tick + e * 7) % Math.max(1, Math.round(s.every / dt)) === 0) shoot(world, e, s, at);
    }
  },
});

function shoot(world: World, e: Entity, s: SoldierData, at: { x: number; y: number; z: number }): void {
  let target = s.foe !== 0 && world.isAlive(s.foe) && gapTo(world, at, s.foe) <= s.reach ? s.foe : 0;
  // The Drowned shoot back at who comes near while no building is.
  if (target === 0 && s.owner === NOBODY) target = nearest(world, at, livingFoes(world, NOBODY), s.reach);
  if (target !== 0) fireShot(world, s.shot, s.owner, e, { x: at.x, y: at.y + 0.8, z: at.z }, target, s.until);
}

/** One step toward its foe when it is to go on, and away from others that stand too close. */
function march(world: World, s: SoldierData, e: Entity, at: Flat, v: Flat, on: boolean, all: readonly Entity[], dt: number): void {
  let x = 0, z = 0;
  if (on) {
    const foe = aimPoint(world, s.foe, at), to = round(world, at, foe, s.foe), far = Math.max(0.001, flat(at, to));
    x = (to.x - at.x) / far;
    z = (to.z - at.z) / far;
  }
  for (const other of all) {
    if (other === e) continue;
    const p = world.need(other, Transform).position, far = flat(at, p);
    if (far >= s.apart) continue;
    const push = (1 - far / s.apart) * 1.5;
    // Two in one place part by their numbers.
    x += far > 0.01 ? ((at.x - p.x) / far) * push : sameSin(e);
    z += far > 0.01 ? ((at.z - p.z) / far) * push : sameCos(e);
  }
  const length = Math.sqrt(x * x + z * z);
  if (length < 0.15 || !canStep(world, s, at, x / length, z / length)) return;
  const pace = s.speed * Math.min(1, length);
  v.x = (x / length) * pace;
  v.z = (z / length) * pace;
  at.x += v.x * dt;
  at.z += v.z * dt;
}

/** True when nothing stops a soldier on its way: deep water, a slope too steep to climb, or a castle. */
function canStep(world: World, s: SoldierData, at: Flat, x: number, z: number): boolean {
  const land = landOf(world), to = { x: at.x + x * AHEAD, z: at.z + z * AHEAD };
  if (Math.max(Math.abs(to.x), Math.abs(to.z)) > land.size / 2 - 4) return false;
  const here = land.groundAt(at.x, at.z), there = land.groundAt(to.x, to.z);
  if (there - here > s.climbs * AHEAD) return false;
  // One that a flood came over may wade out.
  if (s.landed && there < here && land.depthAt(to.x, to.z) > s.wades) return false;
  return !onCastle(world, to, CLEAR - AHEAD) || onCastle(world, at, CLEAR - AHEAD);
}

/** Where to go first on the way to a place: to the place itself, or to a corner of a castle that stands close ahead. */
function round(world: World, at: Flat, to: Flat, foe: Entity): Flat {
  const far = Math.max(0.001, flat(at, to)), next = { x: at.x + ((to.x - at.x) / far) * AHEAD, z: at.z + ((to.z - at.z) / far) * AHEAD };
  for (const c of world.query(Castle)) {
    if (c === foe) continue;
    const { x, z } = world.need(c, Transform).position, half = halfOf(world, world.need(c, Castle));
    const inside = (p: Flat): boolean => Math.max(Math.abs(p.x - x), Math.abs(p.z - z)) < half + CLEAR;
    if (!inside(next) || inside(at)) continue;
    let best: Flat = to, least = Infinity;
    for (const [u, v] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
      const corner = { x: x + u * (half + CORNER), z: z + v * (half + CORNER) };
      // Only the corners at the ends of the wall in front of it.
      if ((at.x - x) * u < half + CLEAR && (at.z - z) * v < half + CLEAR) continue;
      const way = flat(at, corner);
      if (way < 1.5 || way + flat(corner, to) >= least) continue;
      best = corner;
      least = way + flat(corner, to);
    }
    return best;
  }
  return to;
}
