// What sets the three temperaments apart (src/sim/mind.ts), one decision at a time. Whole matches are in balance.rivals.test.ts.

import { describe, expect, it } from 'vitest';
import { at, arena, castle, loose, plain, put, SECOND, spawn, wizard } from './arena.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { Castle } from './sim/castle.ts';
import { goalOf } from './sim/goal.ts';
import { Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { Purse } from './sim/mana.ts';
import { decide, MindKind, raidOf, raidTarget, Rival, type Mind } from './sim/mind.ts';
import { harmCastle } from './sim/siege.ts';
import { Caster } from './sim/wizard.ts';

const mind = (id: string): Mind => content.get(MindKind, id);

describe('raids', () => {
  /** Wizard 1 has a castle of level 4. One near it holds 300 mana and one far off holds 400. */
  async function three() {
    const sim = await arena(), { world } = sim;
    const own = castle(sim, 1, 4, 300, 0, -150), near = castle(sim, 0, 4, 300, 0, 50), rich = castle(sim, 2, 4, 400, 0, 250);
    put(sim, 0, -150, 12, 1);
    sim.tick(1);
    const target = (id: string, seconds: number): number => {
      world.tick = seconds * SECOND;
      return raidTarget(world, 1, at(sim, wizard(sim, 1)), mind(id), world.need(own, Castle));
    };
    // So that there is still something else to do.
    loose(sim, 200, 0, 10);
    sim.tick(1);
    return { sim, world, near, rich, target };
  }

  it('the raider takes the nearest castle, the hunter the richest and later, and the builder none', async () => {
    const { near, rich, target } = await three();
    expect(target('raider', 200)).toBe(0);
    expect(target('raider', 250)).toBe(near);
    expect(target('hunter', 250)).toBe(0);
    expect(target('hunter', 490)).toBe(rich);
    expect(target('builder', 490)).toBe(0);
  });

  it('all of them go for one who is about to win, until the match has run for 25 minutes', async () => {
    const { world, rich, target } = await three();
    world.need(rich, Purse).mana = Math.ceil(goalOf(world).target * 0.9);
    for (const id of ['raider', 'hunter', 'builder']) expect(target(id, 100), id).toBe(rich);
    expect(target('builder', 1510)).toBe(0);
  });

  it('are set out on only by a wizard who is fit for one', async () => {
    const { sim, world, near } = await three(), e = wizard(sim, 1);
    world.add(e, Rival, { mind: 'raider' });
    world.tick = 250 * SECOND;
    world.need(e, Caster).mana = 150;
    expect(raidOf(world, e)).toBe(near);
    world.need(e, Life).points = 50;
    expect(raidOf(world, e)).toBe(0);
  });
});

it('the builder turns back when its castle is attacked, and the raider leaves it to its archers', async () => {
  const sim = await arena(), { world } = sim, e = wizard(sim, 1);
  const home = castle(sim, 1, 3, 150, 0, -150);
  put(sim, 300, -150, 12, 1);
  put(sim, 0, -80, 12, 0);
  loose(sim, 380, -150, 10);
  sim.tick(1);
  // Toward its castle is toward -x.
  const homeward = (id: string): boolean => Math.sin(decide(world, e, mind(id)).fly.yaw) < 0;
  expect(homeward('builder')).toBe(false);
  harmCastle(world, home, 20, 0);
  expect(homeward('builder')).toBe(true);
  expect(homeward('raider')).toBe(false);
});

it('the hunter goes for a creature where the builder goes for a globe that is a little farther', async () => {
  const sim = await plain(), { world } = sim, e = wizard(sim, 1);
  castle(sim, 1, 1, 0, 0, -380);
  put(sim, 0, 0, 12, 1);
  put(sim, 0, 400, 12, 0);
  loose(sim, -60, 0, 10);
  spawn(sim, 'hoarder', 75, 0);
  sim.tick(1);
  const goes = (id: string): string => (Math.sin(decide(world, e, { ...mind(id), busy: 1 }).fly.yaw) > 0 ? 'creature' : 'globe');
  expect(goes('hunter')).toBe('creature');
  expect(goes('builder')).toBe('globe');
});

it('a hoarder is shot before the globe and the egg that it guards, and from where it cannot see', async () => {
  const sim = await plain(), { world } = sim, e = wizard(sim, 1);
  castle(sim, 1, 1, 0, 0, -380);
  put(sim, 0, 0, 12, 1);
  put(sim, 0, 400, 12, 0);
  loose(sim, 50, 0, 10);
  spawn(sim, 'hoarder-egg', 55, 0, 20);
  const hoarder = spawn(sim, 'hoarder', 62, 20);
  sim.tick(1);
  const { fly } = decide(world, e, { ...mind('builder'), busy: 1 }), from = at(sim, e), to = at(sim, hoarder);
  expect(fly.yaw).toBeCloseTo(Math.atan2(to.x - from.x, to.z - from.z), 1);
  // Well inside its sight, it backs off.
  put(sim, 30, 0, 12, 1);
  expect(decide(world, e, { ...mind('builder'), busy: 1 }).fly.forward).toBeLessThan(0);
});

it('Three Banners gives each of its three wizards the same land', async () => {
  const land = landOf((await headlessGame('three-banners')).world), third = (2 * Math.PI) / 3;
  for (const [far, angle] of [[60, 0.2], [150, 0.9], [220, -0.7], [280, 0], [330, 1.04]] as const) {
    const heights = [0, 1, 2].map((k) => land.groundAt(Math.sin(angle + k * third) * far, Math.cos(angle + k * third) * far));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  }
});
