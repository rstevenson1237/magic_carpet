// The textures that the game paints, the cloth of the carpet, and the palms: all for show, but a seam, a torn carpet or a palm in the sea would be seen.

import { describe, expect, it } from 'vitest';
import { content } from '../content.gen.ts';
import { headlessGame } from '../headless.ts';
import { LandRef } from '../sim/land.ts';
import { ClothKind, Groves, SurfaceKind } from '../sim/looks.ts';
import { Cloth } from './cloth.ts';
import { plant } from './groves.ts';
import { paintSurface, type Painting } from './patterns.ts';

const SIDE = 96;

/** The mean difference between two rows of a picture, or two columns. */
function apart({ data }: Painting, a: number, b: number, rows: boolean): number {
  let sum = 0;
  for (let i = 0; i < SIDE; i++) {
    for (let c = 0; c < 4; c++) sum += Math.abs(data[(rows ? a * SIDE + i : i * SIDE + a) * 4 + c]! - data[(rows ? b * SIDE + i : i * SIDE + b) * 4 + c]!);
  }
  return sum / SIDE / 4;
}

describe('painted surfaces', () => {
  it.each(content.ids(SurfaceKind))('%s repeats without a seam, and is painted the same each time', (id) => {
    const surface = content.get(SurfaceKind, id), picture = paintSurface(surface, SIDE);
    expect(paintSurface(surface, SIDE).data).toEqual(picture.data);
    for (const rows of [true, false]) {
      let most = 0;
      for (let i = 1; i < SIDE; i++) most = Math.max(most, apart(picture, i - 1, i, rows));
      // The step over the edge is no greater than the greatest step inside.
      expect(apart(picture, SIDE - 1, 0, rows)).toBeLessThanOrEqual(most * 1.1 + 1);
    }
  });
});

describe('the cloth of the carpet', () => {
  const ACROSS = 9, ROWS = 13, WIDTH = 2, LENGTH = 3;
  const sheet = (): Cloth => new Cloth(content.get(ClothKind, 'carpet'), ACROSS, ROWS, (u, v) => ({ x: (u - 0.5) * WIDTH, y: 0, z: (v - 0.5) * LENGTH }), (u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.2 ? 1 : 0));
  /** Flies for some seconds at a speed, and says how much the loose back corner moved about in the last half. */
  function flown(cloth: Cloth, speed: number, seconds = 4): number {
    let sum = 0, last = cloth.points[1]!;
    for (let frame = 0; frame < seconds * 60; frame++) {
      cloth.move(1 / 60, { x: 0, y: 0, z: -speed }, { x: 0, y: 0, z: 0 });
      if (frame > seconds * 30) sum += Math.abs(cloth.points[1]! - last);
      last = cloth.points[1]!;
    }
    return sum;
  }

  it('flutters more the faster it flies', () => {
    const still = flown(sheet(), 0), fast = flown(sheet(), 24);
    expect(still).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(still * 1.5);
  });

  it('keeps its size through a gale, hard turns and long frames', () => {
    const cloth = sheet(), { points } = cloth;
    for (let frame = 0; frame < 400; frame++) {
      cloth.move(frame % 50 === 0 ? 2 : 1 / 60, { x: 20 * Math.sin(frame / 9), y: 8, z: -45 }, { x: 60 * Math.cos(frame / 7), y: -30, z: 40 });
      for (let k = 0; k < ACROSS * ROWS; k++) {
        if (k % ACROSS === 0) continue;
        const long = Math.hypot(points[k * 3]! - points[k * 3 - 3]!, points[k * 3 + 1]! - points[k * 3 - 2]!, points[k * 3 + 2]! - points[k * 3 - 1]!);
        expect(Math.abs(long / (WIDTH / (ACROSS - 1)) - 1)).toBeLessThan(0.5);
      }
    }
  });

  it('moves the same in the same wind, and not at all while the game is paused', () => {
    const a = sheet(), b = sheet();
    flown(a, 12, 1);
    flown(b, 12, 1);
    expect(a.points).toEqual(b.points);
    a.move(0, { x: 0, y: 0, z: -30 }, { x: 0, y: 0, z: 0 });
    expect(a.points).toEqual(b.points);
  });
});

describe('palms', () => {
  it('stand on low dry ground, no more than the level allows', async () => {
    const { world } = await headlessGame('first-flight'), look = world.need(world.query(Groves).first(), Groves), land = world.resource(LandRef).grid!;
    const palms = plant(land, look);
    expect(palms.length).toBeGreaterThan(50);
    expect(palms.length).toBeLessThanOrEqual(look.most);
    for (const p of palms) {
      expect(p.y).toBeGreaterThanOrEqual(look.lowest);
      expect(p.y).toBeLessThanOrEqual(look.highest);
    }
  });
});
