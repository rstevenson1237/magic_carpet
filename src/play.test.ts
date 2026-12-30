// The game played in Node: no browser, the same rules. Run with `npm test`.

import { describe, expect, it } from 'vitest';
import { heightAt } from 'display-engine/procgen/gen';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';

const HALF = 512;

describe('the empty island', () => {
  it('has land in the middle and sea all round', async () => {
    const { world } = await headlessGame();
    expect(heightAt(world, 0, 0)!).toBeGreaterThan(5);
    let land = 0, points = 0;
    for (let d = -HALF; d <= HALF; d += 16) {
      for (const [x, z] of [[d, -HALF], [d, HALF], [-HALF, d], [HALF, d]] as const) expect(heightAt(world, x, z)!).toBeLessThan(0);
      for (let e = -HALF; e <= HALF; e += 16) {
        points += 1;
        if (heightAt(world, d, e)! > 0) land += 1;
      }
    }
    expect(land / points).toBeGreaterThan(0.1);
    expect(land / points).toBeLessThan(0.6);
  });

  it('runs at the 30 ticks a second that the plan sets', () => {
    expect(content.game.tickRate).toBe(30);
  });

  it('repeats exactly: the same seed gives the same state hash', async () => {
    const a = await headlessGame();
    const b = await headlessGame();
    a.tick(60);
    b.tick(60);
    expect(a.hash()).toBe(b.hash());
  });
});
