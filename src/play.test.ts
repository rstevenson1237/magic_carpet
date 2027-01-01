// The game played in Node: no browser, the same rules. Run with `npm test`.

import { describe, expect, it } from 'vitest';
import { type DataOf, type Sim, Transform } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { playMatch } from './match.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { landOf } from './sim/land.ts';
import { LandShaped } from './sim/shaping.ts';
import { aimAt } from './sim/spells.ts';

const HALF = 512;

/** The carpet's place and state. */
function carpetOf(sim: Sim) {
  const e = findByName(sim.world, 'player');
  return { at: sim.world.need(e, Transform).position, carpet: sim.world.need(e, Carpet) };
}
/** Level, still and looking toward -z, where the island is, with some of it changed. */
const wish = (over: Partial<DataOf<typeof Fly.schema>> = {}) => ({ yaw: Math.PI, pitch: 0, ...over });

describe('the practice island', () => {
  it('has land in the middle and sea all round', async () => {
    const land = landOf((await headlessGame('empty-island')).world);
    expect(land.groundAt(0, 0)).toBeGreaterThan(5);
    let above = 0, points = 0;
    for (let d = -HALF; d <= HALF; d += 16) {
      for (const [x, z] of [[d, -HALF], [d, HALF], [-HALF, d], [HALF, d]] as const) expect(land.waterAt(x, z)).toBe(true);
      for (let e = -HALF; e <= HALF; e += 16) {
        points += 1;
        if (land.groundAt(d, e) > 0) above += 1;
      }
    }
    expect(above / points).toBeGreaterThan(0.1);
    expect(above / points).toBeLessThan(0.6);
  });

  it('runs at the 30 ticks a second that the plan sets', () => {
    expect(content.game.tickRate).toBe(30);
  });
});

describe('flying', () => {
  it('goes where the player looks, up to its speed, and stops when they let go', async () => {
    const sim = await headlessGame('empty-island');
    const z = carpetOf(sim).at.z;
    sim.send(Fly, wish({ forward: 1 }));
    sim.tick(90);
    const { at, carpet } = carpetOf(sim);
    expect(at.z).toBeLessThan(z - 50);
    expect(Math.abs(at.x)).toBeLessThan(0.01);
    expect(-carpet.velocity.z).toBeGreaterThan(carpet.speed * 0.98);
    expect(-carpet.velocity.z).toBeLessThanOrEqual(carpet.speed);
    sim.send(Fly, wish());
    sim.tick(120);
    expect(Math.abs(carpetOf(sim).carpet.velocity.z)).toBeLessThan(0.05);
  });

  it('turns and slides to the side it is told', async () => {
    const right = await headlessGame('empty-island');
    right.send(Fly, wish({ right: 1 }));
    right.tick(60);
    // Facing -z, right is +x.
    expect(carpetOf(right).at.x).toBeGreaterThan(10);
    const turned = await headlessGame('empty-island');
    turned.send(Fly, wish({ yaw: Math.PI / 2, forward: 1 }));
    turned.tick(90);
    expect(carpetOf(turned).at.x).toBeGreaterThan(30);
    expect(carpetOf(turned).carpet.yaw).toBeCloseTo(Math.PI / 2, 2);
  });

  it('crosses the whole island at full speed, nose down, and never touches it or leaves the map', async () => {
    const sim = await headlessGame('empty-island');
    const land = landOf(sim.world);
    sim.send(Fly, wish({ forward: 1, climb: -1, pitch: -0.6 }));
    let highest = 0;
    for (let i = 0; i < 1200; i++) {
      sim.tick();
      const { at, carpet } = carpetOf(sim);
      expect(at.y - land.surfaceAt(at.x, at.z)).toBeGreaterThan(carpet.lowest - 1e-9);
      highest = Math.max(highest, at.y);
    }
    const { at, carpet } = carpetOf(sim);
    expect(highest).toBeGreaterThan(20);
    expect(at.z).toBe(-(HALF - carpet.margin));
    expect(at.y).toBeCloseTo(carpet.lowest, 1);
  });

  it('climbs only while it moves', async () => {
    const sim = await headlessGame('empty-island');
    sim.send(Fly, wish({ climb: 1 }));
    sim.tick(60);
    expect(carpetOf(sim).at.y).toBeCloseTo(12, 1);
    sim.send(Fly, wish({ climb: 1, forward: 1 }));
    sim.tick(60);
    expect(carpetOf(sim).at.y).toBeGreaterThan(25);
  });

  it('listens only to its own player', async () => {
    const sim = await headlessGame('empty-island');
    sim.send(Fly, wish({ forward: 1 }), { player: 1 });
    sim.tick(30);
    expect(carpetOf(sim).at.z).toBe(330);
  });
});

describe('shaping land', () => {
  it('digs and raises where the wizard looks, and waits between the two uses of a hand', async () => {
    const sim = await headlessGame('empty-island');
    const land = landOf(sim.world);
    const shaped: { tool: string; x: number; z: number }[] = [];
    sim.on(LandShaped, (e) => { shaped.push({ tool: e.tool, x: e.at.x, z: e.at.z }); });
    sim.send(Fly, wish({ forward: 1 }));
    sim.tick(200);
    sim.send(Fly, wish({ pitch: -0.5 }));
    sim.tick(90);
    const { at, carpet } = carpetOf(sim);
    const aim = aimAt(land, at, carpet.eye, Math.PI, -0.5, 90);
    const before = land.groundAt(aim.x, aim.z);
    sim.send(Fly, wish({ pitch: -0.5, leftHand: true }));
    sim.tick(1);
    expect(shaped.map((s) => s.tool)).toEqual(['dig']);
    expect(shaped[0]!.z).toBeCloseTo(aim.z, 0);
    expect(land.groundAt(aim.x, aim.z)).toBeCloseTo(before - 4, 1);
    // Held for a second, it digs twice more: half a second apart.
    sim.tick(30);
    expect(shaped.length).toBe(3);
    sim.send(Fly, wish({ pitch: -0.5, rightHand: true }));
    sim.tick(1);
    expect(shaped.at(-1)!.tool).toBe('raise');
  });
});

describe('the scripted match', () => {
  it('repeats exactly, and changes land as it goes', { timeout: 120_000 }, async () => {
    const first = await playMatch();
    expect(await playMatch()).toEqual(first);
    expect(new Set(first).size).toBe(first.length);
  });
});
