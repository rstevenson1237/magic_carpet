// The rising tide (docs/PLAN.md, phase 7): the water that comes, what holds it back, what it does to castles and houses, and saves while it rises.

import { describe, expect, it } from 'vitest';
import { type Sim, Transform } from 'display-engine/core';
import { headlessGame } from './headless.ts';
import { castle, SECOND, wizard } from './arena.ts';
import { CastleRaised } from './sim/castle.ts';
import { Difficulty, SetDifficulty } from './sim/difficulty.ts';
import { Creature, harm, Life } from './sim/harm.ts';
import { LandEdits, LandGrid, landOf, type LandResult, type Stroke } from './sim/land.ts';
import { totalMana } from './sim/mana.ts';
import { mindOf, Rival } from './sim/mind.ts';
import { CastleBroken } from './sim/siege.ts';
import { nextRise, Tide, TideRises, TideStands, tideTop, waterline, willFloodAt } from './sim/tide.ts';
import { Grave } from './sim/undead.ts';
import { House, HouseLost } from './sim/village.ts';
import { Wizard } from './sim/wizard.ts';

/** A slope that runs up out of the sea toward +x: 10 cm for each metre, with its shore at x = 0. */
function slope(): LandGrid {
  const cells = 64, size = 256, n = cells + 1, heights = new Int16Array(n * n);
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) heights[z * n + x] = x === 0 || z === 0 || x === cells || z === cells ? -800 : Math.round((x * 4 - 128) * 10) - 5;
  return new LandGrid({ cells, size, heights } satisfies LandResult);
}
const settle = (land: LandGrid): void => { while (land.flooding > 0) land.flood(512); };
const ridge = (ax: number, az: number, bx: number, bz: number): Stroke => ({ ax, az, bx, bz, radius: 9, flat: 0.5, change: 12, lowest: -12, highest: 120 });
/** Walls in the slope's rim as well, so that the sea comes only from the low side. */
function walled(): LandGrid {
  const land = slope();
  land.shape(ridge(20, -128, 20, 128));
  land.shape(ridge(20, -116, 128, -116));
  land.shape(ridge(20, 116, 128, 116));
  land.shape(ridge(116, -128, 116, 128));
  return land;
}

describe('water that rises', () => {
  it('comes up the shore to its new level, with everything that is joined to it', () => {
    const land = slope();
    expect(land.waterAt(20, 0)).toBe(false);
    land.raiseSea(400);
    settle(land);
    expect(land.waterAt(20, 0)).toBe(true);
    expect(land.surfaceAt(20, 0)).toBe(4);
    expect(land.surfaceAt(-60, 0)).toBe(4);
    expect(land.depthAt(20, 0)).toBeCloseTo(4 - land.groundAt(20, 0), 6);
    expect(land.waterAt(60, 0)).toBe(false);
  });

  it('is held back by a ridge, until the ridge is dug through', () => {
    const land = walled();
    land.raiseSea(600);
    settle(land);
    expect(land.waterAt(0, 0)).toBe(true);
    // 4 m above the first sea, so 2 m under this one, and dry.
    expect(land.groundAt(40, 0)).toBeLessThan(6);
    expect(land.waterAt(40, 0)).toBe(false);
    land.shape({ ...ridge(0, 0, 40, 0), change: -14 });
    settle(land);
    expect(land.surfaceAt(40, 0)).toBe(6);
  });

  it('leaves a lake behind a ridge at its old level, until the two are joined', () => {
    const land = slope();
    for (const s of [ridge(-60, -60, -60, 60), ridge(-60, 60, 60, 60), ridge(-60, -60, 60, -60), ridge(60, -60, 60, 60)]) land.shape(s);
    expect(land.waterAt(-30, 0)).toBe(true);
    land.raiseSea(500);
    settle(land);
    expect(land.surfaceAt(-30, 0)).toBe(0);
    expect(land.surfaceAt(-100, 0)).toBe(5);
    land.shape({ ...ridge(-90, 0, -30, 0), change: -16 });
    settle(land);
    expect(land.surfaceAt(-30, 0)).toBe(5);
  });

  it('comes exactly to the line that was forecast', () => {
    for (const land of [slope(), walled()]) {
      const line = land.forecast(600).slice();
      for (let level = 10; level <= 600; level += 10) {
        land.raiseSea(level);
        land.flood(512);
      }
      settle(land);
      expect(land.wet).toEqual(line);
    }
  });

  it('is the same after a save, with lakes and half-filled land', () => {
    const land = slope();
    for (const s of [ridge(-60, -60, -60, 60), ridge(-60, 60, 60, 60), ridge(-60, -60, 60, -60), ridge(60, -60, 60, 60)]) land.shape(s);
    const saved = new Map<number, string>();
    const save = (): void => { for (const [c, data] of land.takeUnsaved()) if (data === '') saved.delete(c); else saved.set(c, data); };
    for (let level = 100; level <= 500; level += 100) {
      land.raiseSea(level);
      land.flood(40);
      save();
    }
    land.shape({ ...ridge(-90, 0, -30, 0), change: -16 });
    land.flood(30);
    save();
    const again = slope();
    again.restore([...saved].map(([chunk, data]) => ({ chunk, data })), land.sea);
    for (let i = 0; i < 400; i++) {
      expect(again.flooding).toBe(land.flooding);
      land.flood(20);
      again.flood(20);
    }
    expect(again.wet).toEqual(land.wet);
    expect(Array.from(again.wet, (_, i) => again.levelAt(i))).toEqual(Array.from(land.wet, (_, i) => land.levelAt(i)));
  });
});

/** Spring Tide with nobody at the rivals' controls, no Drowned, and its rises close together, so that a test is soon done. */
async function tide(): Promise<Sim> {
  const sim = await headlessGame('spring-tide'), { world } = sim;
  for (const e of world.query(Rival).entities()) world.remove(e, Rival);
  for (const e of [...world.query(Grave).entities(), ...world.query(Creature).entities()]) world.despawn(e);
  const { rises } = world.need(world.query(Tide).first(), Tide);
  world.need(world.query(Tide).first(), Tide).rises = rises.map((r, i) => ({ ...r, at: 10 + i * 50, over: 20 }));
  sim.tick(1);
  return sim;
}
const risesOf = (sim: Sim) => sim.world.need(sim.world.query(Tide).first(), Tide).rises;
/** Runs until so many seconds of play. */
const until = (sim: Sim, seconds: number): void => { sim.tick(Math.max(1, Math.round(seconds * SECOND) - sim.world.tick)); };

describe('Spring Tide', () => {
  it('raises the sea three times, as it says, to the line that the map shows, and holds its mana', { timeout: 60_000 }, async () => {
    const sim = await tide(), { world } = sim, rises = risesOf(sim), total = totalMana(world), told: string[] = [];
    sim.on(TideRises, ({ to, left }) => { told.push(`rises ${to} ${left}`); });
    sim.on(TideStands, ({ to, left }) => { told.push(`stands ${to} ${left}`); });
    expect(rises.length).toBe(3);
    expect(tideTop(world)).toBe(rises[2]!.to);
    expect(nextRise(world)!.starts).toBeCloseTo(rises[0]!.at - 1 / SECOND, 3);
    const line = waterline(world)!.slice();
    for (const r of rises) {
      until(sim, r.at + r.over + 20);
      expect(landOf(world).sea).toBe(r.to * 100);
      expect(totalMana(world)).toBe(total);
    }
    expect(told).toEqual(rises.flatMap((r, i) => [`rises ${r.to} ${2 - i}`, `stands ${r.to} ${2 - i}`]));
    expect(landOf(world).wet).toEqual(line);
    expect(nextRise(world)).toBeUndefined();
    expect(waterline(world)).toBeUndefined();
  });

  it('drowns the low villages, and their mana comes loose', { timeout: 60_000 }, async () => {
    const sim = await tide(), { world } = sim, lost: boolean[] = [], houses = world.query(House).size, last = risesOf(sim)[2]!;
    sim.on(HouseLost, ({ flooded }) => { lost.push(flooded); });
    until(sim, last.at + last.over + 30);
    expect(lost.filter(Boolean).length).toBeGreaterThanOrEqual(6);
    expect(world.query(House).size).toBeGreaterThan(0);
    expect(world.query(House).size).toBe(houses - lost.length);
  });

  it('breaks a castle that stands too low, and the marker knew', { timeout: 60_000 }, async () => {
    const sim = await tide(), { world } = sim;
    const low = { x: 0, z: 320 }, high = { x: 0, z: 0 };
    expect(willFloodAt(world, low)).toBe(true);
    expect(willFloodAt(world, high)).toBe(false);
    castle(sim, 0, 1, 50, low.x, low.z);
    castle(sim, 1, 1, 50, high.x, high.z);
    const fell: number[] = [];
    sim.on(CastleBroken, ({ owner }) => { fell.push(owner); });
    until(sim, risesOf(sim)[2]!.at + 60);
    expect(fell).toEqual([0]);
  });

  it('goes on the same after a save in the middle of a rise', { timeout: 60_000 }, async () => {
    const sim = await tide(), [first] = risesOf(sim);
    until(sim, first!.at + first!.over / 2);
    const snapshot = sim.snapshot(), copy = await headlessGame('spring-tide');
    copy.restore(snapshot);
    expect(copy.hash()).toBe(sim.hash());
    expect(copy.world.resource(LandEdits).sea).toBeGreaterThan(0);
    for (const s of [sim, copy]) s.tick(40 * SECOND);
    expect(copy.hash()).toBe(sim.hash());
  });

  it('has rivals who build where the tide never comes', { timeout: 60_000 }, async () => {
    const sim = await headlessGame('spring-tide'), { world } = sim, built: number[] = [];
    sim.on(CastleRaised, ({ owner, at, level }) => { if (level === 1) built.push(owner); expect(landOf(world).forecast(600)[postAt(world, at)]).toBe(0); });
    until(sim, 60);
    expect(built.sort()).toEqual([1, 2]);
  });
});
const postAt = (world: Sim['world'], { x, z }: { x: number; z: number }): number => {
  const { posts, size, step } = landOf(world);
  return Math.round((z + size / 2) / step) * posts + Math.round((x + size / 2) / step);
};

describe('difficulty', () => {
  it('changes how rivals play and how much harm a person takes, and not a rival', async () => {
    const sim = await headlessGame('two-banners'), { world } = sim;
    const rival = world.query(Rival, Wizard).first(), me = wizard(sim);
    const taken = (e: number): number => {
      const life = world.need(e, Life);
      life.points = 100;
      harm(world, e, 20, -1);
      return 100 - life.points;
    };
    const fair = mindOf(world, rival);
    expect(taken(me)).toBe(20);
    sim.send(SetDifficulty, { difficulty: 'gentle' });
    sim.tick(1);
    expect(world.resource(Difficulty).id).toBe('gentle');
    expect(mindOf(world, rival).busy).toBeLessThan(fair.busy);
    expect(mindOf(world, rival).raidAfter).toBeGreaterThan(fair.raidAfter);
    expect(taken(me)).toBeLessThan(20);
    expect(taken(rival)).toBe(20);
    sim.send(SetDifficulty, { difficulty: 'hard' });
    sim.tick(1);
    expect(mindOf(world, rival).busy).toBeGreaterThan(fair.busy);
    expect(taken(me)).toBeGreaterThan(20);
  });
});
