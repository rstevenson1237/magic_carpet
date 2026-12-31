// Castles. Keepstone levels a square of dry ground and raises one there. It holds the mana that balloons bring, and cast on it again
// once it holds enough, Keepstone makes it grow. Its ground is fixed: no spell that shapes land can move it.

import {
  defineComponent, defineEvent, defineKind, defineSystem, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { goalOf } from './goal.ts';
import { landOf, type LandGrid, type Square } from './land.ts';
import { Purse } from './mana.ts';

/** How castles stand on the land. The game reads the record `default`. */
export const CastleRulesKind = defineKind('castle-rules', {
  /** Metres along a side of the square, the most its ground may differ in height, and the metres that ease it into the land round it. */
  side: t.num(40),
  slope: t.num(4),
  skirt: t.num(8),
  /** Metres of a castle of level 1 above its ground, and how much higher each level makes it. Carpets rise over it. */
  height: t.num(14),
  heightPerLevel: t.num(3),
  /** Metres in from the edge of the square over which carpets rise to that height. */
  approach: t.num(14),
  /** Seconds that a new level takes to rise. */
  rise: t.num(1.5),
});

/** One castle level, by its number: "1" to "6". */
export const CastleLevelKind = defineKind('castle-level', {
  /** The share of the level's target that the castle must hold to grow to this level. */
  share: t.num(0),
  balloons: t.int(1),
  /** Metres from its middle within which its wizard recovers faster. */
  reach: t.num(30),
});

export const Castle = defineComponent('Castle', {
  owner: t.int(0).state(),
  level: t.int(1).state(),
  /** The tick in which it was built or last grew. */
  raised: t.int(0).state(),
});
export type CastleData = DataOf<typeof Castle.schema>;

/** A keepstone on its way down. It lands where its `Transform` is over. */
export const Keepstone = defineComponent('Keepstone', {
  owner: t.int(0).state(),
  /** Personal mana to give back if it cannot land. */
  cost: t.num(0).state(),
  /** Metres a second. */
  speed: t.num(40).state(),
});

/** Raised when a castle is built or grows. */
export const CastleRaised = defineEvent('castle-raised', { owner: t.int(), level: t.int(), at: t.vec3() });

/** Raised when a keepstone could not land, for `why`: see `KeepstoneRefusal`. */
export const KeepstoneLost = defineEvent('keepstone-lost', { owner: t.int(), cost: t.num(), why: t.str() });

export type KeepstoneRefusal = 'steep' | 'wet' | 'have-castle' | 'needs-mana' | 'full-grown';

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
  const { lowest, highest, wet } = land.survey(square);
  return { square, wrong: wet || lowest < 0 ? 'wet' : highest - lowest > rules.slope ? 'steep' : undefined };
}

/** What a keepstone aimed at a place would do for a player: build, grow, or nothing and why. */
export function keepstoneAt(world: World, player: number, x: number, z: number):
{ square: Square; does: 'build' | 'grow' | KeepstoneRefusal } {
  const home = castleOf(world, player);
  if (home === undefined) {
    const { square, wrong } = siteAt(world, landOf(world), x, z);
    return { square, does: wrong ?? 'build' };
  }
  const half = castleRules(world).side / 2;
  if (Math.max(Math.abs(x - home.at.x), Math.abs(z - home.at.z)) > half) {
    return { square: landOf(world).snap(x, z, half), does: 'have-castle' };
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
      const at = Transform.schema.position.create().set(square.x, 0, square.z);
      if (does === 'build' && !built.has(stone.owner)) {
        // The castle appears when this system ends, so a second stone in the same tick would not see it.
        built.add(stone.owner);
        const { skirt } = castleRules(world);
        at.y = land.level(square, skirt);
        world.instantiate('castle', Transform.with({ position: at }), Castle.with({ owner: stone.owner, level: 1, raised: world.tick }));
        world.emit(CastleRaised, { owner: stone.owner, level: 1, at });
      } else if (does === 'grow') {
        const { castle } = castleOf(world, stone.owner)!;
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
