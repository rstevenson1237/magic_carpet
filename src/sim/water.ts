// Mana in water. A globe that a wizard has claimed floats to their castle by the shortest way over water, and the castle takes it in once
// the water comes near its walls. A globe with no way home washes ashore after a while (docs/PLAN.md, "Water").

import { defineKind, defineResource, defineSystem, t, Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Banked } from './balloons.ts';
import { Castle, castleOf, castleRules } from './castle.ts';
import { landOf, type LandGrid } from './land.ts';
import { Globe, NOBODY, Purse, takeMana } from './mana.ts';

/** How mana moves on water. The game reads the record `default`. */
export const WaterRulesKind = defineKind('water-rules', {
  /** Metres a second. */
  speed: t.num(4),
  /** The longest way home over water, in metres, and the metres from its walls at which a castle takes a globe in. */
  reach: t.num(300),
  intake: t.num(20),
  /** Seconds after which a globe with no way home washes ashore. */
  ashore: t.num(60),
});

/** Path costs in fifths of the metres between posts: 5 along a side, 7 across a corner. */
const ALONG = 5, ACROSS = 7;
const FAR = 0xffff;

/** How far every post is from a castle over water. */
export interface DriftField {
  /** What it was worked out from. When this no longer fits, it is worked out again. */
  key: string;
  land: LandGrid;
  /** Fifths of a step for each post, or `FAR`. */
  cost: Uint16Array;
}

/** The fields, by castle. Not saved: each is worked out again from the land and the castle, and always comes out the same. */
export const DriftFields = defineResource('DriftFields', (): { byCastle: Map<Entity, DriftField> } => ({ byCastle: new Map() }));

export const waterRules = (world: World) => contentOf(world).content.get(WaterRulesKind, 'default');

/** Works out the way over water from every post within `reach` metres to the water within `near` metres of a place's middle. */
export function driftField(land: LandGrid, x: number, z: number, near: number, reach: number): Uint16Array {
  const { posts, wet, step } = land;
  const cost = new Uint16Array(posts * posts).fill(FAR);
  const limit = Math.floor((reach / step) * ALONG);
  // Posts to look at next, by their cost.
  const rings: number[][] = Array.from({ length: limit + ACROSS + 1 }, () => []);
  const post = (v: number): number => (v + land.size / 2) / step;
  const x0 = Math.max(0, Math.ceil(post(x - near))), x1 = Math.min(posts - 1, Math.floor(post(x + near)));
  const z0 = Math.max(0, Math.ceil(post(z - near))), z1 = Math.min(posts - 1, Math.floor(post(z + near)));
  for (let pz = z0; pz <= z1; pz++) {
    for (let px = x0; px <= x1; px++) {
      const i = pz * posts + px;
      if (wet[i] === 1) { cost[i] = 0; rings[0]!.push(i); }
    }
  }
  for (let c = 0; c <= limit; c++) {
    for (const i of rings[c]!) {
      if (cost[i] !== c) continue;
      const px = i % posts, pz = (i - px) / posts;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, nz = pz + dz;
          if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= posts || nz >= posts) continue;
          const n = nz * posts + nx, corner = dx !== 0 && dz !== 0;
          // Across a corner only when both posts beside it are wet, so that nothing drifts through a ridge.
          if (wet[n] !== 1 || (corner && (wet[pz * posts + nx] !== 1 || wet[nz * posts + px] !== 1))) continue;
          const next = c + (corner ? ACROSS : ALONG);
          if (next <= limit && next < cost[n]!) { cost[n] = next; rings[next]!.push(n); }
        }
      }
    }
  }
  return cost;
}

/** The field of a player's castle, or undefined when they have none. */
export function fieldOf(world: World, player: number): DriftField | undefined {
  const home = castleOf(world, player);
  if (home === undefined) return undefined;
  const land = landOf(world), { byCastle } = world.resource(DriftFields);
  const key = `${land.revision}|${home.at.x}|${home.at.z}`;
  const known = byCastle.get(home.e);
  if (known !== undefined && known.key === key && known.land === land) return known;
  for (const e of byCastle.keys()) if (!world.isAlive(e)) byCastle.delete(e);
  const { reach, intake } = waterRules(world);
  const field = { key, land, cost: driftField(land, home.at.x, home.at.z, castleRules(world).side / 2 + intake, reach) };
  byCastle.set(home.e, field);
  return field;
}

/** The next place on the way home from a place on the water, or undefined when there is no way. `home` is true near the castle. */
export function wayHome(field: DriftField, x: number, z: number): { x: number; z: number; home: boolean } | undefined {
  const { land: { posts, step, size }, cost } = field;
  const gx = (x + size / 2) / step, gz = (z + size / 2) / step;
  const cx = Math.round(gx), cz = Math.round(gz);
  let best = Infinity, to: { x: number; z: number; home: boolean } | undefined;
  for (let pz = Math.max(0, cz - 1); pz <= Math.min(posts - 1, cz + 1); pz++) {
    for (let px = Math.max(0, cx - 1); px <= Math.min(posts - 1, cx + 1); px++) {
      const c = cost[pz * posts + px]!;
      if (c === FAR) continue;
      // The way to a post counts a little less than the way from it, so that a globe on one post goes on to the next.
      const total = c / ALONG + 0.9 * Math.sqrt((px - gx) * (px - gx) + (pz - gz) * (pz - gz));
      if (total < best) { best = total; to = { x: px * step - size / 2, z: pz * step - size / 2, home: c === 0 }; }
    }
  }
  return to;
}

/** True when a globe lies on water. */
export const afloat = (land: LandGrid, globe: DataOf<typeof Globe.schema>, at: { x: number; z: number }): boolean =>
  globe.fall === 0 && land.waterAt(at.x, at.z);

export const driftSystem = defineSystem({
  name: 'drift',
  stage: 'after',
  after: ['globes', 'balloons'],
  run(world, dt) {
    const land = landOf(world), rules = waterRules(world);
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), at = world.need(e, Transform).position;
      // A balloon may have emptied it in this tick.
      if (world.need(e, Purse).mana === 0 || world.tick < globe.pulledUntil) continue;
      if (!afloat(land, globe, at)) {
        globe.adrift = 0;
        globe.ashore = globe.drifting = false;
        continue;
      }
      const field = globe.owner === NOBODY ? undefined : fieldOf(world, globe.owner);
      const next = field === undefined ? undefined : wayHome(field, at.x, at.z);
      globe.drifting = next !== undefined;
      if (next !== undefined) {
        globe.adrift = 0;
        globe.ashore = false;
        const home = castleOf(world, globe.owner)!;
        const within = castleRules(world).side / 2 + rules.intake;
        if (Math.max(Math.abs(at.x - home.at.x), Math.abs(at.z - home.at.z)) <= within) {
          const mana = takeMana(world, e, Infinity);
          world.need(home.e, Purse).mana += mana;
          world.emit(Banked, { owner: globe.owner, mana, by: 'water', at: at.clone() });
          world.despawn(e);
        } else {
          // Straight on for the last metres, since the nearest wet post may lie just inside the castle's reach.
          move(at, next, rules.speed * dt);
        }
        continue;
      }
      globe.adrift += 1;
      if (globe.adrift < rules.ashore / dt) continue;
      if (!globe.ashore) {
        const shore = nearestLand(land, at.x, at.z);
        if (shore === undefined) continue;
        globe.ashore = true;
        globe.shore.set(shore.x, 0, shore.z);
      }
      if (move(at, globe.shore, rules.speed * dt)) globe.ashore = false;
    }
  },
});

/** Moves a place toward another. Returns true once it is there. */
function move(at: { x: number; z: number }, to: { x: number; z: number }, far: number): boolean {
  const x = to.x - at.x, z = to.z - at.z, d = Math.sqrt(x * x + z * z);
  const k = d <= far ? 1 : far / d;
  at.x += x * k;
  at.z += z * k;
  return k === 1;
}

/** The nearest post well above the water, looking out square by square. */
function nearestLand(land: LandGrid, x: number, z: number): { x: number; z: number } | undefined {
  const { posts, heights, step, size } = land;
  const cx = Math.round((x + size / 2) / step), cz = Math.round((z + size / 2) / step);
  let best: { x: number; z: number } | undefined, least = Infinity;
  for (let ring = 1; ring < posts && ring * step <= least; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [px, pz] of [[cx + i, cz - ring], [cx + i, cz + ring], [cx - ring, cz + i], [cx + ring, cz + i]] as const) {
        if (px < 0 || pz < 0 || px >= posts || pz >= posts || heights[pz * posts + px]! < 50) continue;
        const wx = px * step - size / 2, wz = pz * step - size / 2;
        const d = Math.sqrt((wx - x) * (wx - x) + (wz - z) * (wz - z));
        if (d < least) { best = { x: wx, z: wz }; least = d; }
      }
    }
  }
  return best;
}
