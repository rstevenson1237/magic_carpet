// Castles. Keepstone levels a square of land, or raises one out of the water, and builds a castle on it. It holds the mana that balloons bring, and cast on it again
// once it holds enough, Keepstone makes it grow: first a lone tower, then rings of towers round it, each walled in at the next level, on ground
// that widens with them. No spell that shapes land can move that ground while the castle covers it: a rival's harms the castle instead.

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
  /** The least metres above the sea of the levelled ground. In water, the ground rises to this. */
  aboveSea: t.num(2),
  /** How steep the banks round the square are at most, in metres up or down for each metre along. */
  bank: t.num(0.8),
  /** Metres of a castle of level 1 above its ground, and how much higher each level makes it. Carpets rise over it. */
  height: t.num(14),
  heightPerLevel: t.num(3),
  /** Metres from its middle within which it is that high, at the most. Carpets rise evenly from the edge of its square to there. */
  keep: t.num(6),
  /** Seconds that a new level takes to rise. */
  rise: t.num(1.5),
  /** Metres that its middle must be from the edge of the map. */
  room: t.num(50),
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
  /** Archers stand on the walls and towers of a `castle-ring`: seconds between two arrows of one archer, the metres they reach, and what they shoot. */
  archerEvery: t.num(2),
  archerReach: t.num(80),
  archerShot: t.ref('shot', ''),
  /** Metres from its walls within which a castle draws in its owner's globes, and the metres a second at which they roll to it. */
  intake: t.num(20),
  intakeSpeed: t.num(8),
  /** How much more mana a castle can hold than its next level needs, as a share. What is over waits outside until it grows. */
  grace: t.num(0.25),
  /** Metres from where a falling keepstone lands within which it crushes a creature. */
  crush: t.num(9),
});

/** One castle level, by its number: "1" to "6". */
export const CastleLevelKind = defineKind('castle-level', {
  balloons: t.int(1),
  /** Metres from its middle within which its wizard recovers faster. */
  reach: t.num(30),
  health: t.num(200),
  /** Metres along a side of its square of level ground, which widens as it grows. */
  side: t.num(40),
  /** How many rings of four corner towers stand round its keep, and how many of those rings have walls between their towers. */
  rings: t.int(0),
  walls: t.int(0),
});

/** One ring round the keep, by its number from the inside: "1" to "3". */
export const CastleRingKind = defineKind('castle-ring', {
  /** Metres from the castle's middle to each of its walls. Its towers stand where the walls meet. */
  at: t.num(16),
  /** Metres from the ground to the top of a tower and of a wall. */
  towerHeight: t.num(9),
  wallHeight: t.num(5),
  /** Archers on each tower, and on each wall once it is built. */
  towerArchers: t.int(0),
  wallArchers: t.int(0),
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

/** Metres from a castle's middle to the edge of its square. */
export const halfOf = (world: World, castle: { level: number }): number => levelRecord(world, castle.level).side / 2;

/** Metres from a castle's middle to the edge of its square at its widest level. */
function widestHalf(world: World): number {
  let half = 0;
  for (let level = 1; hasLevel(world, level); level++) half = Math.max(half, halfOf(world, { level }));
  return half;
}

/** The rings that stand round a castle of a level, from the inside out. */
export function ringsOf(world: World, level: number): { ring: DataOf<typeof CastleRingKind.schema>; walled: boolean }[] {
  const { rings, walls } = levelRecord(world, level);
  return Array.from({ length: rings }, (_, i) => ({ ring: contentOf(world).content.get(CastleRingKind, String(i + 1)), walled: i < walls }));
}

/** Where the archers of a castle of a level stand, in metres from its middle and its ground. */
export function archerPosts(world: World, level: number): { x: number; y: number; z: number }[] {
  const posts: { x: number; y: number; z: number }[] = [];
  for (const { ring, walled } of ringsOf(world, level)) {
    for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
      for (let i = 0; i < ring.towerArchers; i++) posts.push({ x: x * ring.at, y: ring.towerHeight, z: z * ring.at });
      // The wall that runs from this tower to the next, with its archers spread evenly along it.
      for (let i = 0; walled && i < ring.wallArchers; i++) {
        const along = ring.at * (1 - (2 * (i + 1)) / (ring.wallArchers + 1));
        posts.push(x === z ? { x: x * ring.at, y: ring.wallHeight, z: z * along } : { x: x * along, y: ring.wallHeight, z: z * ring.at });
      }
    }
  }
  return posts;
}

/** The mana a castle must hold to grow to `level`. It doubles from each level to the next. */
export function manaFor(world: World, level: number): number {
  let needs = level < 2 ? 0 : goalOf(world).first;
  for (let l = 2; l < level; l++) needs *= 2;
  return needs;
}

/** The most mana that a castle of `level` can hold: a little more than the next level needs, so that its wizard has some time to make it grow. */
export const mostFor = (world: World, level: number): number => Math.ceil(manaFor(world, level + 1) * (1 + castleRules(world).grace));

/** How much more mana a castle can take in before it must grow. */
export const roomIn = (world: World, e: Entity): number => Math.max(0, mostFor(world, world.need(e, Castle).level) - world.need(e, Purse).mana);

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
  return world.query(Castle, Transform).entities().find((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(x - position.x), Math.abs(z - position.z)) <= halfOf(world, world.need(e, Castle));
  }) ?? 0;
}

/** The squares that no spell may move. A castle that is breaking in this tick already gives up the ground of the level it loses. */
export function fixedSquares(world: World): Square[] {
  return world.query(Castle).entities().flatMap((e) => {
    const { x, z } = world.need(e, Transform).position, castle = world.need(e, Castle);
    const level = castle.health > 0 ? castle.level : castle.level - 1;
    return level === 0 ? [] : [{ x, z, half: halfOf(world, { level }) }];
  });
}

/** How much of its newest level stands, from 0 to 1. */
export function risen(world: World, castle: CastleData): number {
  const { rise } = castleRules(world);
  return rise > 0 ? Math.min(1, ((world.tick - castle.raised) * world.dt) / rise) : 1;
}

/** Metres that a castle stands above its ground now. It rises for a moment after it is raised. */
export function castleHeight(world: World, castle: CastleData): number {
  const { height, heightPerLevel } = castleRules(world), done = risen(world, castle);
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
  const { keep } = castleRules(world);
  const hills = castles.map((e) => {
    const { x, y, z } = world.need(e, Transform).position;
    const castle = world.need(e, Castle), half = halfOf(world, castle);
    return { x, y, z, half, slope: half - Math.min(keep, half / 2), height: castleHeight(world, castle) };
  });
  return {
    size: land.size,
    surfaceAt(x, z) {
      let top = land.surfaceAt(x, z);
      for (const h of hills) {
        const inside = h.half - Math.max(Math.abs(x - h.x), Math.abs(z - h.z));
        if (inside > 0) top = Math.max(top, h.y + h.height * Math.min(1, inside / h.slope));
      }
      return top;
    },
  };
}

/** The square that a keepstone aimed at a place would level, and what is wrong with it. */
export function siteAt(world: World, land: LandGrid, x: number, z: number): { square: Square; wrong: KeepstoneRefusal | undefined } {
  const rules = castleRules(world);
  const square = land.snap(x, z, levelRecord(world, 1).side / 2);
  const near = world.query(Castle).entities().some((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(position.x - square.x), Math.abs(position.z - square.z)) < rules.apart;
  });
  // Nobody builds where the castle, once full-grown, would stand on a house. Houses stay where they are, so a castle never grows over one.
  const widest = widestHalf(world);
  const village = world.query(House).entities().some((e) => {
    const { position } = world.need(e, Transform);
    return Math.max(Math.abs(position.x - square.x), Math.abs(position.z - square.z)) < widest + world.need(e, House).size;
  });
  // There must be room for it at its widest and for the banks round it, because the rim of the map never moves.
  const edge = Math.max(Math.abs(square.x), Math.abs(square.z)) + rules.room > land.size / 2;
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
  // The square that it has, or that its next level would have.
  const next = home.castle.level + 1, half = halfOf(world, hasLevel(world, next) ? { level: next } : home.castle);
  if (Math.max(Math.abs(x - home.at.x), Math.abs(z - home.at.z)) > half) {
    const crush = underKeepstone(world, x, z).next().done !== true;
    return { square: landOf(world).snap(x, z, half), does: crush ? 'crush' : 'have-castle' };
  }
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
      // What it lands on is crushed, whatever else it does. A castle that is built or grows crushes everything under its new square.
      const { aboveSea, bank, crush } = castleRules(world), raises = does === 'build' || (does === 'grow' && !stone.crushes);
      const crushed = [...(raises ? underKeepstone(world, square.x, square.z, square.half) : underKeepstone(world, position.x, position.z, crush))];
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
        at.y = land.level(square, aboveSea, bank, fixedSquares(world));
        world.instantiate('castle', Transform.with({ position: at }), Castle.with({
          owner: stone.owner, level: 1, raised: world.tick, health: levelRecord(world, 1).health,
        }));
        world.emit(CastleRaised, { owner: stone.owner, level: 1, at });
      } else if (does === 'grow') {
        const { castle, at: stands } = castleOf(world, stone.owner)!;
        // The ground that it has does not move. The land round it is levelled to the same height.
        land.level(square, aboveSea, bank, fixedSquares(world), stands.y);
        castle.health += levelRecord(world, castle.level + 1).health - levelRecord(world, castle.level).health;
        castle.level += 1;
        castle.raised = world.tick;
        at.y = stands.y;
        world.emit(CastleRaised, { owner: stone.owner, level: castle.level, at });
      } else {
        world.emit(KeepstoneLost, { owner: stone.owner, cost: stone.cost, why: does === 'build' ? 'have-castle' : does });
      }
    }
  },
});
