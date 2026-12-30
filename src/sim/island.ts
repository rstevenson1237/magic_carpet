// The island generator: one island from a seed, on a square grid whose edges are always under the sea. Sea level is
// y = 0. It fills the engine's `Terrain`, which draws it. Phase 1 replaces that with land the game owns and can change.

import { defineGenerator, Origin, t, Transform } from 'display-engine/core';
import { Generated } from 'display-engine/content';
import { fbm, Grounds, Terrain, type TerrainResult } from 'display-engine/procgen/gen';
import { Vector3 } from 'three';

export const IslandGen = defineGenerator('island', {
  seed: t.maybe(t.int()),
  /** Metres along a side of the square. */
  size: t.num(1024),
  cells: t.int(256),
  /** Metres from the middle to the shore, on average. */
  radius: t.num(300),
  /** How far the shore wanders in and out, as a share of the radius. */
  ragged: t.num(0.4),
  /** Metres from sea level to the highest a hill can reach. */
  height: t.num(60),
  /** Metres from sea level down to the sea bed. */
  depth: t.num(12),
  /** Metres across the largest hills. */
  feature: t.num(180),
  octaves: t.int(5),
  roughness: t.num(0.5),
  colors: t.struct({ low: t.color('#2f6f73'), high: t.color('#c98f78') }),
}, {
  version: 1,
  /** Heights are metres above the sea bed, as `Terrain` needs, in whole centimetres. */
  generate(s, seed): TerrainResult {
    const cells = Math.max(1, Math.min(1024, s.cells));
    const n = cells + 1;
    const step = s.size / cells;
    const heights = new Float32Array(n * n);
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const wx = x * step - s.size / 2, wz = z * step - s.size / 2;
        const hill = fbm(seed, wx / s.feature, wz / s.feature, s.octaves, s.roughness);
        const shore = s.radius * (1 + s.ragged * (2 * fbm(seed + 7919, wx / s.radius, wz / s.radius, 3, 0.5) - 1));
        // 1 in the middle, 0 at the shore, and -1 from as far out again.
        const inland = Math.max(-1, 1 - Math.sqrt(wx * wx + wz * wz) / shore);
        const y = inland < 0 ? inland * s.depth : hill * s.height * inland * (2 - inland);
        heights[z * n + x] = Math.round((y + s.depth) * 100) / 100;
      }
    }
    return { cells, size: s.size, heights };
  },
  place(world, result, s, ctx) {
    world.spawn(
      Transform.with({ position: new Vector3(0, -s.depth, 0) }),
      Origin.with({ spawn: -1, seed: ctx.seed }),
      Terrain.with({ key: ctx.key, size: result.size, cells: result.cells, low: s.colors.low, high: s.colors.high }),
    );
  },
  // The engine's `heightAt` reads `Grounds`. Drop the last level's, as the engine's own terrain does.
  publish(world, result, s, ctx) {
    const grounds = world.resource(Grounds);
    const store = world.resource(Generated);
    for (const key of [...grounds.keys()]) if (!store.has(key)) grounds.delete(key);
    grounds.set(ctx.key, { at: new Vector3(0, -s.depth, 0), result });
  },
});
