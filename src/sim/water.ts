// Mana at sea. A globe lies where it falls, on land or water. One that lies on water for long washes ashore (docs/PLAN.md, "Mana").

import { defineKind, defineSystem, t, Transform } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { landOf, type LandGrid } from './land.ts';
import { Globe, Purse } from './mana.ts';

/** How mana washes ashore. The game reads the record `default`. */
export const WaterRulesKind = defineKind('water-rules', {
  /** Metres a second. */
  speed: t.num(4),
  /** Seconds on the water after which a globe washes ashore. */
  ashore: t.num(60),
});

export const washSystem = defineSystem({
  name: 'wash',
  stage: 'after',
  after: ['globes', 'balloons', 'intake'],
  run(world, dt) {
    const land = landOf(world), rules = contentOf(world).content.get(WaterRulesKind, 'default');
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), at = world.need(e, Transform).position;
      // A balloon may have emptied it in this tick, and Gather may be pulling it.
      if (world.need(e, Purse).mana === 0 || world.tick < globe.pulledUntil) continue;
      if (globe.drawn || globe.fall > 0 || !land.waterAt(at.x, at.z)) {
        globe.adrift = 0;
        globe.ashore = false;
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
  const { posts, heights, step, size, sea } = land;
  const cx = Math.round((x + size / 2) / step), cz = Math.round((z + size / 2) / step);
  let best: { x: number; z: number } | undefined, least = Infinity;
  for (let ring = 1; ring < posts && ring * step <= least; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [px, pz] of [[cx + i, cz - ring], [cx + i, cz + ring], [cx - ring, cz + i], [cx + ring, cz + i]] as const) {
        if (px < 0 || pz < 0 || px >= posts || pz >= posts || heights[pz * posts + px]! < sea + 50) continue;
        const wx = px * step - size / 2, wz = pz * step - size / 2;
        const d = Math.sqrt((wx - x) * (wx - x) + (wz - z) * (wz - z));
        if (d < least) { best = { x: wx, z: wz }; least = d; }
      }
    }
  }
  return best;
}
