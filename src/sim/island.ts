// The island generator: one island from a seed, on a square grid whose edges are always under the sea. Sea level is
// y = 0. It gives the game its starting land, which land.ts then lets spells change.

import { defineComponent, defineGenerator, sameAtan2, sameCos, sameSin, t } from 'display-engine/core';
import { fbm } from 'display-engine/procgen/gen';
import { startClock } from './clock.ts';
import { LandEdits, LandGrid, LandRef, type LandResult } from './land.ts';

/** Draws the level's land: its colours by height. The heights are in `LandRef`, which `generate "island"` fills. */
export const Land = defineComponent('Land', {
  /** Colours by metres above the sea, lowest first. Heights between two bands blend them. */
  bands: t.list(t.struct({ at: t.num(), color: t.color() }, { args: ['at', 'color'] }), { each: 'band' }),
  /** Steep ground is rock, in beds of these two colours. */
  rock: t.color('#c9764f'),
  bed: t.color('#e3ab7c'),
  /** How much scrub grows, from 0 to 1. */
  scrub: t.num(1),
  /** Seconds for a change to the land to show in full. */
  settle: t.num(0.35),
});

/** Repeats the land of the part toward +z round the middle. In the half of a part nearest its neighbours it fades into theirs, so that no seam shows. */
function inParts(parts: number, x: number, z: number, of: (x: number, z: number) => number): number {
  if (parts <= 1) return of(x, z);
  const width = (2 * Math.PI) / parts, angle = sameAtan2(x, z), off = angle - Math.round(angle / width) * width, far = Math.sqrt(x * x + z * z);
  const at = (a: number): number => of(far * sameSin(a), far * sameCos(a));
  const other = Math.max(0, Math.abs(off) / width - 0.25) * 2;
  return other === 0 ? at(off) : at(off) * (1 - other) + at(off - Math.sign(off) * width) * other;
}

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
  /** How many like parts the island has round its middle, so that as many wizards start with the same land. The first part lies toward +z. */
  parts: t.int(1),
}, {
  version: 2,
  generate(s, seed): LandResult {
    const cells = Math.max(1, Math.min(1024, s.cells));
    const n = cells + 1;
    const step = s.size / cells;
    const heights = new Int16Array(n * n);
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const wx = x * step - s.size / 2, wz = z * step - s.size / 2;
        const hill = inParts(s.parts, wx, wz, (px, pz) => fbm(seed, px / s.feature, pz / s.feature, s.octaves, s.roughness));
        const shore = s.radius * (1 + s.ragged * (2 * inParts(s.parts, wx, wz, (px, pz) => fbm(seed + 7919, px / s.radius, pz / s.radius, 3, 0.5)) - 1));
        // 1 in the middle, 0 at the shore, and -1 from as far out again.
        const inland = Math.max(-1, 1 - Math.sqrt(wx * wx + wz * wz) / shore);
        const y = inland < 0 ? inland * s.depth : hill * s.height * inland * (2 - inland);
        heights[z * n + x] = Math.round(y * 100);
      }
    }
    return { cells, size: s.size, heights };
  },
  // Runs when a level starts, not when a save is loaded: the land starts as generated.
  place(world) {
    Object.assign(world.resource(LandEdits), { sea: 0, chunks: [] });
    startClock(world);
  },
  // Runs for both: after a restore, `LandEdits` already holds the save's chunks.
  publish(world, result) {
    const grid = new LandGrid(result);
    const { sea, chunks } = world.resource(LandEdits);
    if (sea > 0 || chunks.length > 0) grid.restore(chunks, sea);
    world.resource(LandRef).grid = grid;
  },
});
