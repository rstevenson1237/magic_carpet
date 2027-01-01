// Drawing changed land: only what changed, and within the plan's 4 ms a frame.

import { describe, expect, it } from 'vitest';
import { type Mesh } from 'three';
import { type World } from 'display-engine/core';
import { type FrameInfo, type ViewContext } from 'display-engine/render';
import { headlessGame } from '../headless.ts';
import { Land } from '../sim/island.ts';
import { landOf } from '../sim/land.ts';
import { content } from '../content.gen.ts';
import { landView } from './land.ts';
import { Surfaces } from './surfaces.ts';

/** A view of the land with nothing else round it, and a way to draw its next frame. */
function drawing(world: World) {
  const ctx = { world } as unknown as ViewContext;
  const e = world.query(Land).first();
  const type = landView(new Surfaces(content));
  const view = type.create(ctx, e) as ReturnType<typeof type.create> & { redrawn: number };
  let frame = 0;
  const draw = (): number => {
    const start = performance.now();
    view.update!(ctx, e, { tick: Math.floor(frame / 2), alpha: (frame % 2) / 2, dt: 1 / 30 } as FrameInfo);
    frame += 1;
    return performance.now() - start;
  };
  draw();
  return { view, draw };
}

const dig = (x: number, z: number) => ({ ax: x, az: z - 14, bx: x, bz: z + 14, radius: 10, flat: 0.5, change: -4, lowest: -12, highest: 120 });

describe('drawing the land', () => {
  it('redraws the chunks a change touches, then stops', async () => {
    const { world } = await headlessGame('empty-island');
    const { view, draw } = drawing(world);
    expect(view.object!.children.length).toBe(64);
    // In the middle of a chunk, then across the corner where four meet.
    for (const [x, z, chunks] of [[64, 64, 1], [0, 0, 4]] as const) {
      const before = view.redrawn;
      landOf(world).shape(dig(x, z));
      draw();
      expect(view.redrawn - before).toBe(chunks);
      for (let i = 0; i < 90; i++) draw();
      const settled = view.redrawn;
      draw();
      expect(view.redrawn).toBe(settled);
    }
    // Drawn where the rules say the land is.
    const land = landOf(world);
    for (const mesh of view.object!.children as Mesh[]) {
      const p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i += 7) expect(Math.abs(p.getY(i) - land.groundAt(p.getX(i), p.getZ(i)))).toBeLessThan(0.021);
    }
    view.dispose();
    expect(view.object!.children.length).toBe(0);
  });

  it('takes under 4 ms a frame while two spells settle', async () => {
    const { world } = await headlessGame('empty-island');
    const { draw } = drawing(world);
    const times: number[] = [];
    for (let i = 0; i < 40; i++) {
      // Four chunks each, which is the most that one stroke of a spell touches.
      if (i % 10 === 0) { landOf(world).shape(dig(0, 0)); landOf(world).shape(dig(256, 0)); }
      times.push(draw());
    }
    const median = times.sort((a, b) => a - b)[20]!;
    console.log(`drawing two changes: ${median.toFixed(2)} ms a frame`);
    expect(median).toBeLessThan(4);
  });
});
