// Land that changes: saving it, flooding it, and what it costs (docs/PLAN.md, phase 1).

import { describe, expect, it } from 'vitest';
import { type Sim, type Snapshot, Transform } from 'display-engine/core';
import { hash2 } from 'display-engine/procgen/gen';
import { headlessGame, createGameSim } from './headless.ts';
import { LandEdits, landOf, type LandGrid, type Stroke } from './sim/land.ts';

const EDITS = 1000;

/** Digs and raises all over the map, a few strokes to a tick, so that water runs between them. */
function editAtRandom(sim: Sim, edits = EDITS): void {
  const land = landOf(sim.world);
  const dice = (i: number, n: number): number => hash2(99, i, n);
  for (let i = 0; i < edits; i++) {
    const ax = (dice(i, 0) - 0.5) * land.size, az = (dice(i, 1) - 0.5) * land.size;
    land.shape(stroke(ax, az, {
      bx: ax + (dice(i, 2) - 0.5) * 60, bz: az + (dice(i, 3) - 0.5) * 60, radius: 5 + dice(i, 4) * 20, change: (dice(i, 5) - 0.55) * 24,
    }));
    if (i % 4 === 3) sim.tick();
  }
  sim.tick();
}

const stroke = (ax: number, az: number, over: Partial<Stroke> = {}): Stroke =>
  ({ ax, az, bx: ax, bz: az, radius: 10, flat: 0.5, change: -4, lowest: -12, highest: 120, ...over });

/** As a save file holds it: written out as text and read back. */
const written = (s: Snapshot): Snapshot => JSON.parse(JSON.stringify(s)) as Snapshot;

/** What the work costs in milliseconds. Other programs on the machine can only make a run slower, so the fastest is the nearest to it. */
const fastest = (runs: number, work: () => void): number =>
  Math.min(...Array.from({ length: runs }, () => { const t = performance.now(); work(); return performance.now() - t; }));

/** Where the shore is, going from the middle of the island toward +z. */
function shoreAlongZ(land: LandGrid): number {
  for (let z = 0; z < land.size / 2; z += 1) if (land.groundAt(0, z) < 0) return z;
  throw new Error('no shore');
}

describe('saving changed land', () => {
  it('gives the same hash, heights and water after 1,000 random edits, a save and a load, and plays on the same', async () => {
    const a = await headlessGame('empty-island');
    editAtRandom(a);
    const b = await createGameSim();
    b.restore(written(a.snapshot()));
    const la = landOf(a.world), lb = landOf(b.world);
    expect(b.hash()).toBe(a.hash());
    expect(Buffer.compare(Buffer.from(lb.heights.buffer), Buffer.from(la.heights.buffer))).toBe(0);
    expect(Buffer.compare(lb.wet, la.wet)).toBe(0);
    expect(lb.flooding).toBe(la.flooding);
    // The edits reach most of the map, so this is not passing on land that never changed.
    expect(a.world.resource(LandEdits).chunks.length).toBeGreaterThan(50);

    // The same when water is still running at the moment of the save.
    la.shape(stroke(0, 0, { radius: 300, flat: 0.9, change: -300 }));
    a.tick(6);
    b.restore(written(a.snapshot()));
    expect(la.flooding).toBeGreaterThan(0);
    expect(landOf(b.world).flooding).toBe(la.flooding);
    for (const sim of [a, b]) sim.tick(200);
    expect(b.hash()).toBe(a.hash());
  });

  it('keeps nothing for land that is back as it was generated, and starts a level afresh', async () => {
    const sim = await headlessGame('empty-island');
    const before = sim.world.resource(LandEdits).chunks.length;
    expect(before).toBe(0);
    const land = landOf(sim.world);
    land.shape(stroke(0, 0, { flat: 1, change: 5 }));
    sim.tick();
    expect(sim.world.resource(LandEdits).chunks.length).toBeGreaterThan(0);
    land.shape(stroke(0, 0, { flat: 1, change: -5 }));
    sim.tick();
    expect(sim.world.resource(LandEdits).chunks).toEqual([]);
  });
});

describe('water', () => {
  it('fills a trench from the shore, and leaves a pit inland dry', async () => {
    const sim = await headlessGame('empty-island');
    const land = landOf(sim.world);
    const shore = shoreAlongZ(land);
    land.shape(stroke(0, 0, { change: -200 }));
    sim.tick(120);
    expect(land.groundAt(0, 0)).toBe(-12);
    expect(land.waterAt(0, 0)).toBe(false);
    expect(land.surfaceAt(0, 0)).toBe(-12);

    // Out to sea, but stopping short of the pit: the trench floods and the pit does not.
    land.shape(stroke(0, 60, { bz: shore + 20, change: -200 }));
    sim.tick(120);
    expect(land.waterAt(0, 70)).toBe(true);
    expect(land.waterAt(0, 0)).toBe(false);
    // Joined up, the pit floods too.
    land.shape(stroke(0, 0, { bz: 60, change: -200 }));
    sim.tick(120);
    expect(land.waterAt(0, 0)).toBe(true);
    expect(land.surfaceAt(0, 0)).toBe(0);
  });

  it('stays in a bay that a ridge cuts off, and leaves ground that is raised above it', async () => {
    const sim = await headlessGame('empty-island');
    const land = landOf(sim.world);
    const shore = shoreAlongZ(land);
    land.shape(stroke(0, 0, { bz: shore + 20, change: -200 }));
    sim.tick(200);
    land.shape(stroke(-40, 80, { bx: 40, change: 30 }));
    sim.tick(200);
    expect(land.waterAt(0, 80)).toBe(false);
    expect(land.waterAt(0, 0)).toBe(true);
  });

  it('never reaches past the rim, which never changes', async () => {
    const sim = await headlessGame('empty-island');
    const land = landOf(sim.world);
    const rim = (): number[] => Array.from({ length: land.posts }, (_, k) => land.heights[k]!);
    const before = rim();
    land.shape(stroke(0, -land.size / 2, { radius: 60, change: 100 }));
    expect(rim()).toEqual(before);
  });
});

describe('what it costs', () => {
  it('hashes in under 8 ms with every chunk changed and 800 things alive', async () => {
    const sim = await headlessGame('empty-island');
    editAtRandom(sim, 4000);
    expect(sim.world.resource(LandEdits).chunks.length).toBe(64);
    for (let i = 0; i < 800; i++) sim.world.spawn(Transform);
    sim.hash();
    const ms = fastest(15, () => { sim.hash(); });
    console.log(`state hash: ${ms.toFixed(1)} ms, ${(JSON.stringify(sim.snapshot()).length / 1024).toFixed(0)} KB`);
    expect(ms).toBeLessThan(8);
  });

  it('floods and saves in under 1 ms a tick', async () => {
    const sim = await headlessGame('empty-island');
    editAtRandom(sim, 400);
    const land = landOf(sim.world);
    // The whole island dug below the sea: the largest flood there can be.
    land.shape(stroke(0, 0, { radius: 400, flat: 0.99, change: -300 }));
    let ticks = 0, worst = 0;
    const start = performance.now();
    while (land.flooding > 0) {
      const t = performance.now();
      sim.tick();
      worst = Math.max(worst, performance.now() - t);
      ticks += 1;
    }
    const mean = (performance.now() - start) / ticks;
    console.log(`largest flood: ${ticks} ticks, ${mean.toFixed(2)} ms a tick, worst ${worst.toFixed(1)} ms`);
    expect(mean).toBeLessThan(1);
  });
});
