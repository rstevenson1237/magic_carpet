// Castles. Keepstone levels a square of land, or raises one out of the water, and builds a castle on it. It holds the mana that balloons bring, and cast on it again
// once it holds enough, Keepstone makes it grow. Its ground is fixed: no spell that shapes land can move it.

import {
  defineComponent, defineEvent, defineKind, defineSystem, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { goalOf } from './goal.ts';
import { Creature, Life } from './harm.ts';
import { landOf, type LandGrid, type Square } from './land.ts';
import { Purse } from './mana.ts';
import { House } from './village.ts';

/** How castles stand on the land. The game reads the record `default`. */
export const CastleRulesKind = defineKind('castle-rules', {
  /** Metres along a side of the square that Keepstone levels. */
  side: t.num(40),
  /** The least metres above the sea of the levelled ground. In water, the ground rises to this. */
  aboveSea: t.num(2),
  /** How steep the banks round the square are at most, in metres up or down for each metre along. */
  bank: t.num(0.8),
  /** Metres of a castle of level 1 above its ground, and how much higher each level makes it. Carpets rise over it. */
  height: t.num(14),
  heightPerLevel: t.num(3),
  /** Metres in from the edge of the square over which carpets rise to that height. */
  approach: t.num(14),
  /** Seconds that a new level takes to rise. */
  rise: t.num(1.5),
  /** Metres that the middles of two castles must be apart. */
  apart: t.num(120),
  /** Seconds without a hit after which a castle mends itself, and the health it gets back in a second. */
  repairAfter: t.num(10),
  repair: t.num(5),
  /** The most mana in each globe that a broken castle spills. */
  spillGlobe: t.int(20),
  /** Seconds after a spill in which the castle cannot be hurt, and in which its wizard keeps the spells of the lost level. */
  guard: t.num(30),
  keepSpells: t.num(60),
  /** Seconds until the castle sends a new balloon for one that was shot down. */
  newBalloon: t.num(30),
  /** Archers: seconds between two arrows of one archer, the metres they reach, and what they shoot. */
  archerEvery: t.num(2),
  archerReach: t.num(80),
  archerShot: t.ref('shot', ''),
  /** Metres from its walls within which a castle draws in its owner's globes, and the metres a second at which they roll to it. */
  intake: t.num(20),
  intakeSpeed: t.num(8),
  /** Metres from where a falling keepstone lands within which it crushes a creature. */
  crush: t.num(9),
});

/** One castle level, by its number: "1" to "6". */
export const CastleLevelKind = defineKind('castle-level', {
  /** The share of the level's target that the castle must hold to grow to this level. */
  share: t.num(0),
  balloons: t.int(1),
  /** Metres from its middle within which its wizard recovers faster. */
  reach: t.num(30),
  health: t.num(200),
  archers: t.int(0),
});

export const Castle = defineComponent('Castle', {
  owner: t.int(0).state(),
  level: t.int(1).state(),
  /** The tick in which it was built or last grew. */
  raised: t.int(0).state(),
  health: t.num(200).state(),
  /** The tick of the last hit. */
  hurtAt: t.int(-100000).state(),
  /** Until this tick it cannot be hurt. */
  guardUntil: t.int(0).state(),
  /** For each balloon that was shot down, the tick in which a new one can go. */
  waiting: t.list(t.int()).state(),
});
export type CastleData = DataOf<typeof Castle.schema>;

/** A keepstone on its way down. It lands where its `Transform` is over. */
export const Keepstone = defineComponent('Keepstone', {
  owner: t.int(0).state(),
  /** Personal mana to give back if it cannot land. */
  cost: t.num(0).state(),
  /** Metres a second. */
  speed: t.num(40).state(),
  /** True when it was cast to crush a creature, not to build. */
  crushes: t.bool(false).state(),
});

/** Raised when a castle is built or grows. */
export const CastleRaised = defineEvent('castle-raised', { owner: t.int(), level: t.int(), at: t.vec3() });

/** Raised when a keepstone could not land, for `why`: see `KeepstoneRefusal`. */
export const KeepstoneLost = defineEvent('keepstone-lost', { owner: t.int(), cost: t.num(), why: t.str() });

/** Raised when a keepstone crushes a creature. */
export const Crushed = defineEvent('creature-crushed', { owner: t.int(), at: t.vec3() });

export type KeepstoneRefusal = 'edge' | 'near-castle' | 'on-village' | 'have-castle' | 'needs-mana' | 'full-grown';

export const castleRules = (world: World) => contentOf(world).content.get(CastleRulesKind, 'default');

export const levelRecord = (world: World, level: number) => contentOf(world).content.get(CastleLevelKind, String(level));

export const hasLevel = (world: World, level: number): boolean => contentOf(world).content.has(CastleLevelKind, String(level));

/** The mana a castle must hold to grow to `level`. */
export const manaFor = (world: World, level: number): number => Math.ceil(levelRecord(world, level).share * goalOf(world).target);

/** A player's castle and where it stands. */
export function castleOf(world: World, player: number): { e: Entity; castle: CastleData; at: { x: number; y: number; z: number } } | undefined {
  for (const e of world.query(Castle)) {
    const castle = world.need(e, Castle);
    if (castle.owner === player) return { e, castle, at: world.need(e, Transform).position };
  }
  return undefined;
}

/** The castle whose square a place is on, or 0. */
export function castleAt(world: World, x: number, z: number): Entity {
  const half = castleRules(world).side / 2;
  return world.query(Castle, Transform).entities().find((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(x - position.x), Math.abs(z - position.z)) <= half;
  }) ?? 0;
}

/** The squares that no spell may move. */
export function fixedSquares(world: World): Square[] {
  const half = castleRules(world).side / 2;
  return world.query(Castle).entities().map((e) => {
    const { x, z } = world.need(e, Transform).position;
    return { x, z, half };
  });
}

/** Metres that a castle stands above its ground now. It rises for a moment after it is raised. */
export function castleHeight(world: World, castle: CastleData): number {
  const { height, heightPerLevel, rise } = castleRules(world);
  const done = rise > 0 ? Math.min(1, ((world.tick - castle.raised) * world.dt) / rise) : 1;
  const step = castle.level === 1 ? height : heightPerLevel;
  return height + heightPerLevel * (castle.level - 1) - step * (1 - done);
}

/** What things fly over, rest on and aim at. */
export interface Ground {
  /** Metres along a side of the map. */
  readonly size: number;
  surfaceAt(x: number, z: number): number;
}

/** The land and water, with the castles that stand on it. A castle counts as a hill, so that carpets rise over it smoothly. */
export function groundOf(world: World): Ground {
  const land = landOf(world);
  const castles = world.query(Castle).entities();
  if (castles.length === 0) return land;
  const rules = castleRules(world);
  const hills = castles.map((e) => {
    const { x, y, z } = world.need(e, Transform).position;
    return { x, y, z, height: castleHeight(world, world.need(e, Castle)) };
  });
  return {
    size: land.size,
    surfaceAt(x, z) {
      let top = land.surfaceAt(x, z);
      for (const h of hills) {
        const out = Math.max(Math.abs(x - h.x), Math.abs(z - h.z)) - (rules.side / 2 - rules.approach);
        if (out < rules.approach) top = Math.max(top, h.y + h.height * Math.min(1, 1 - out / rules.approach));
      }
      return top;
    },
  };
}

/** The square that a keepstone aimed at a place would level, and what is wrong with it. */
export function siteAt(world: World, land: LandGrid, x: number, z: number): { square: Square; wrong: KeepstoneRefusal | undefined } {
  const rules = castleRules(world);
  const square = land.snap(x, z, rules.side / 2);
  const near = world.query(Castle).entities().some((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(position.x - square.x), Math.abs(position.z - square.z)) < rules.apart;
  });
  // Half a side is left for the banks, because the rim of the map never moves.
  // Nobody builds on top of a village.
  const village = world.query(House).entities().some((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(position.x - square.x), Math.abs(position.z - square.z)) < rules.side / 2 + world.need(e, House).size;
  });
  const edge = Math.max(Math.abs(square.x), Math.abs(square.z)) + rules.side > land.size / 2;
  return { square, wrong: near ? 'near-castle' : edge ? 'edge' : village ? 'on-village' : undefined };
}

/** The creatures on the ground that a keepstone landing at a place would crush. */
export function* underKeepstone(world: World, x: number, z: number, within = castleRules(world).crush): Generator<Entity> {
  for (const e of world.query(Creature, Life)) {
    const creature = world.need(e, Creature);
    if (!creature.crushable || creature.hidden || world.need(e, Life).points <= 0) continue;
    const { position } = world.need(e, Transform);
    const dx = position.x - x, dz = position.z - z;
    if (dx * dx + dz * dz <= within * within) yield e;
  }
}

/** What a keepstone aimed at a place would do for a player: build, grow, crush, or nothing and why. */
export function keepstoneAt(world: World, player: number, x: number, z: number):
{ square: Square; does: 'build' | 'grow' | 'crush' | KeepstoneRefusal } {
  const home = castleOf(world, player);
  if (home === undefined) {
    const { square, wrong } = siteAt(world, landOf(world), x, z);
    const crush = wrong !== undefined && underKeepstone(world, x, z).next().done !== true;
    return { square, does: crush ? 'crush' : wrong ?? 'build' };
  }
  const half = castleRules(world).side / 2;
  if (Math.max(Math.abs(x - home.at.x), Math.abs(z - home.at.z)) > half) {
    const crush = underKeepstone(world, x, z).next().done !== true;
    return { square: landOf(world).snap(x, z, half), does: crush ? 'crush' : 'have-castle' };
  }
  const next = home.castle.level + 1;
  const does = !hasLevel(world, next) ? 'full-grown' : world.need(home.e, Purse).mana < manaFor(world, next) ? 'needs-mana' : 'grow';
  return { square: { x: home.at.x, z: home.at.z, half }, does };
}

/** Brings keepstones down. What one does is decided again as it lands, because the land or the castle may have changed. */
export const keepstoneSystem = defineSystem({
  name: 'keepstone',
  stage: 'step',
  after: ['cast'],
  run(world, dt) {
    const land = landOf(world);
    const built = new Set<number>();
    for (const e of world.query(Keepstone)) {
      const stone = world.need(e, Keepstone), { position } = world.need(e, Transform);
      position.y -= stone.speed * dt;
      if (position.y > land.surfaceAt(position.x, position.z) + 1e-6) continue;
      world.despawn(e);
      const { square, does } = keepstoneAt(world, stone.owner, position.x, position.z);
      // What it lands on is crushed, whatever else it does. A new castle crushes everything under its square.
      const { side, crush } = castleRules(world);
      const crushed = [...underKeepstone(world, position.x, position.z, does === 'build' ? side / 2 : crush)];
      for (const under of crushed) {
        world.need(under, Life).points = 0;
        world.emit(Crushed, { owner: stone.owner, at: world.need(under, Transform).position.clone() });
      }
      if (stone.crushes) {
        // It costs the same whether it hits or not.
        if (crushed.length === 0) world.emit(KeepstoneLost, { owner: stone.owner, cost: 0, why: 'missed' });
        continue;
      }
      const at = Transform.schema.position.create().set(square.x, 0, square.z);
      if (does === 'build' && !built.has(stone.owner)) {
        // The castle appears when this system ends, so a second stone in the same tick would not see it.
        built.add(stone.owner);
        const { aboveSea, bank } = castleRules(world);
        at.y = land.level(square, aboveSea, bank, fixedSquares(world));
        world.instantiate('castle', Transform.with({ position: at }), Castle.with({
          owner: stone.owner, level: 1, raised: world.tick, health: levelRecord(world, 1).health,
        }));
        world.emit(CastleRaised, { owner: stone.owner, level: 1, at });
      } else if (does === 'grow') {
        const { castle } = castleOf(world, stone.owner)!;
        castle.health += levelRecord(world, castle.level + 1).health - levelRecord(world, castle.level).health;
        castle.level += 1;
        castle.raised = world.tick;
        at.y = land.surfaceAt(at.x, at.z);
        world.emit(CastleRaised, { owner: stone.owner, level: castle.level, at });
      } else {
        world.emit(KeepstoneLost, { owner: stone.owner, cost: stone.cost, why: does === 'build' ? 'have-castle' : does });
      }
    }
  },
});
