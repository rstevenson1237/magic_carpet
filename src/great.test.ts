// The great creatures of phase 5c in Node: how each behaves, its good answer, and that no mana is ever made or lost (docs/PLAN.md, "Creatures").

import { describe, expect, it } from 'vitest';
import { type Entity, type Sim } from 'display-engine/core';
import { all, arena, at, between, cast, castle, life, plain, put, run, SECOND, spawn, wizard } from './arena.ts';
import { playAsBot } from './bot.ts';
import { createGameSim, headlessGame } from './headless.ts';
import { Balloon } from './sim/balloons.ts';
import { Castle } from './sim/castle.ts';
import { Cinderwing, CinderwingLost, isSearching } from './sim/cinderwing.ts';
import { BalloonLost } from './sim/death.ts';
import { ArcStruck, Grappled } from './sim/duel.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { goalOf } from './sim/goal.ts';
import { Creature, harm, Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { isStranded, Maw, MawGathers } from './sim/maw.ts';
import { shapeLand } from './sim/shaping.ts';
import { Shot } from './sim/shots.ts';
import { isAsleep, Sleeper, SleeperSettled, SleeperWoke } from './sim/sleeper.ts';
import { Choose } from './sim/spells.ts';
import { Body, Caster, isHeld } from './sim/wizard.ts';

/** Looks at a thing, and flies as `over` says. */
function face(sim: Sim, e: Entity, over: { forward?: number; right?: number; leftHand?: boolean } = {}): void {
  const from = at(sim, wizard(sim)), to = at(sim, e), eye = sim.world.need(wizard(sim), Carpet).eye;
  sim.send(Fly, { yaw: Math.atan2(to.x - from.x, to.z - from.z), pitch: Math.atan2(to.y - from.y - eye, Math.hypot(to.x - from.x, to.z - from.z)), ...over });
}
const looseMana = (sim: Sim): number[] => all(sim, Globe).filter((g) => sim.world.need(g, Globe).owner === NOBODY).map((g) => sim.world.need(g, Purse).mana);

describe('the harbour maw', () => {
  /** A maw in water 8 m deep, and the wizard so many metres from it. */
  const meet = async (far: number): Promise<{ sim: Sim; it: Entity }> => {
    const sim = await arena(), land = landOf(sim.world);
    land.level({ x: 0, z: 400, half: 90 }, -8, 4, [], -8);
    put(sim, -380, -300);
    sim.tick(SECOND * 20);
    const e = spawn(sim, 'harbour-maw', 0, 400);
    sim.tick(1);
    expect(isStranded(sim.world, e)).toBe(false);
    castle(sim, 0, 3, 300, -380, -380);
    put(sim, 0, 400 - far);
    return { sim, it: e };
  };
  it('hurts a wizard who hangs still at medium range, and misses one who circles', async () => {
    const lost: number[] = [];
    for (const right of [0, 1]) {
      const { sim, it: m } = await meet(60);
      // Kept where it is, so that only the wizard's way of flying differs.
      sim.world.need(m, Maw).speed = 0;
      run(sim, 2, () => face(sim, m, { right }));
      const before = life(sim).points;
      run(sim, 12, () => face(sim, m, { right, forward: right === 1 && between(sim, wizard(sim), m) > 62 ? 0.5 : 0 }));
      expect(between(sim, wizard(sim), m)).toBeGreaterThan(40);
      lost.push(before - life(sim).points);
    }
    expect(lost[0]).toBeGreaterThan(60);
    expect(lost[1]).toBe(0);
  });
  it('seizes who comes close and drags them in, until a Tailwind tears them loose', async () => {
    const { sim, it: m } = await meet(34), { world } = sim, me = wizard(sim), by: number[] = [];
    sim.on(Grappled, (g) => { by.push(g.by); });
    sim.send(Fly, { yaw: Math.PI, forward: 1 });
    run(sim, 1.5);
    expect(by).toEqual([NOBODY]);
    expect(isHeld(world, me)).toBe(true);
    expect(between(sim, me, m)).toBeLessThan(34);
    cast(sim, 'tailwind', undefined, { forward: 1 });
    expect(isHeld(world, me)).toBe(false);
    run(sim, 2);
    expect(between(sim, me, m)).toBeGreaterThan(60);
  });
  it('is stranded when Upheave raises the seabed under it: it lets go, and can neither strike nor seize until it is back in the water', async () => {
    const { sim, it: m } = await meet(30), { world } = sim;
    run(sim, 0.5);
    expect(isHeld(world, wizard(sim))).toBe(true);
    shapeLand(world, 0, 'upheave', at(sim, m), 0);
    sim.tick(1);
    expect(isStranded(world, m)).toBe(true);
    expect(isHeld(world, wizard(sim))).toBe(false);
    const before = life(sim).points;
    let gathers = 0, free = 0;
    sim.on(MawGathers, () => { gathers += 1; });
    run(sim, 30, () => {
      if (isStranded(world, m)) expect([gathers, life(sim).points]).toEqual([0, before]);
      else if (free === 0) free = world.tick;
    });
    expect(free).toBeGreaterThan(0);
    expect(gathers).toBeGreaterThan(0);
  });
  it('is beaten on the ground that a cast of Upheave raises, and its 200 mana lies free', async () => {
    const { sim, it: m } = await meet(60), { world } = sim;
    cast(sim, 'upheave', { x: at(sim, m).x, z: at(sim, m).z });
    sim.tick(1);
    expect(isStranded(world, m)).toBe(true);
    sim.send(Choose, { hand: 'left', spell: 'spark' });
    const before = life(sim).points;
    let took = 0;
    run(sim, 25, () => { if (world.isAlive(m)) { took += 1 / SECOND; face(sim, m, { leftHand: true }); } });
    expect(world.isAlive(m)).toBe(false);
    expect(took).toBeGreaterThan(7);
    expect(life(sim).points).toBeGreaterThan(before - 50);
    expect(looseMana(sim)).toEqual([200]);
  });
  it('never leaves deep water by itself, and does not see a cloak', async () => {
    const { sim, it: m } = await meet(60), { world } = sim;
    world.need(wizard(sim), Body).cloakUntil = 1e9;
    let struck = 0;
    sim.on(ArcStruck, () => { struck += 1; });
    run(sim, 60, () => expect(isStranded(world, m)).toBe(false));
    expect([struck, world.need(m, Creature).hostile]).toEqual([0, false]);
  });
});

describe('the cinderwing', () => {
  /** One that has seen the wizard, who flies low in the middle of the plain. */
  const meet = async (): Promise<{ sim: Sim; it: Entity }> => {
    const sim = await plain();
    castle(sim, 0, 3, 300, 380, 380);
    put(sim, 0, 0, 3);
    const e = spawn(sim, 'cinderwing', 0, 45);
    sim.tick(2);
    expect(sim.world.need(e, Cinderwing).prey).toBe(wizard(sim));
    return { sim, it: e };
  };
  it('hunts down a balloon, which drops its whole cargo as free mana, and then rests', async () => {
    const sim = await plain(), { world } = sim, lost: number[] = [];
    put(sim, 380, 380);
    const home = castle(sim, 0, 1, 0, 0, 100);
    sim.tick(2);
    const b = all(sim, Balloon)[0]!;
    at(sim, b).set(-60, 30, -40);
    world.need(b, Purse).mana = 37;
    const wing = spawn(sim, 'cinderwing', 60, -100);
    sim.on(BalloonLost, ({ mana }) => { lost.push(mana); });
    for (let i = 0; i < 20 && lost.length === 0; i++) run(sim, 1);
    expect(lost).toEqual([37]);
    sim.tick(1);
    expect(looseMana(sim)).toEqual([37]);
    expect(world.need(home, Castle).waiting.length).toBe(1);
    run(sim, 1);
    expect([world.need(wing, Cinderwing).prey, world.need(wing, Creature).hostile]).toEqual([0, false]);
  });
  it('a full balloon drops all 40, whoever shoots it', async () => {
    const sim = await plain(), { world } = sim;
    castle(sim, 1, 1, 0, 0, -100);
    sim.tick(2);
    const b = all(sim, Balloon)[0]!;
    world.need(b, Purse).mana = 40;
    harm(world, b, 100, 0);
    run(sim, 0.1);
    expect(looseMana(sim)).toEqual([40]);
  });
  it('burns a wizard in the open, and much less one who stays low behind a ridge', async () => {
    const lost: number[] = [];
    let searches = 0;
    for (const ridge of [false, true]) {
      const { sim } = await meet();
      sim.on(CinderwingLost, () => { searches += 1; });
      if (ridge) shapeLand(sim.world, 0, 'upheave', { x: 0, z: 14 }, 0);
      run(sim, 8);
      lost.push(100 - life(sim).points);
      if (!ridge) expect(searches).toBe(0);
    }
    expect(searches).toBeGreaterThan(0);
    expect(lost[0]).toBeGreaterThan(25);
    expect(lost[1]).toBeLessThan(lost[0]! / 2);
  });
  it('hangs still once it has lost its prey, and is then beaten before it breathes again', async () => {
    const { sim, it: w } = await meet(), { world } = sim;
    cast(sim, 'upheave', { x: 0, z: 14 });
    for (let i = 0; i < 20 * SECOND && !isSearching(world, w); i++) sim.tick();
    expect(isSearching(world, w)).toBe(true);
    const there = { x: at(sim, w).x, z: at(sim, w).z };
    // Over the ridge, to see it.
    put(sim, 0, 0, 20);
    world.need(wizard(sim), Caster).mana = 100;
    sim.send(Choose, { hand: 'left', spell: 'spark' });
    run(sim, 1);
    const before = life(sim).points;
    run(sim, 4.5, () => { if (world.isAlive(w)) { face(sim, w, { leftHand: true }); expect([at(sim, w).x, at(sim, w).z]).toEqual([there.x, there.z]); } });
    expect(life(sim).points).toBe(before);
    expect(all(sim, Shot)).toEqual([]);
    run(sim, 2.5, () => { if (world.isAlive(w)) face(sim, w, { leftHand: true }); });
    expect(world.isAlive(w)).toBe(false);
    expect(looseMana(sim)).toEqual([150]);
  });
  it('turns on a wizard who hurts it, and lets go of one who flies far off', async () => {
    const sim = await plain(), { world } = sim, w = spawn(sim, 'cinderwing', 0, 0);
    put(sim, 0, 85);
    run(sim, 1);
    expect(world.need(w, Cinderwing).prey).toBe(0);
    harm(world, w, 5, 0);
    sim.tick(2);
    expect(world.need(w, Cinderwing).prey).toBe(wizard(sim));
    put(sim, 400, 400);
    sim.tick(2);
    expect(world.need(w, Cinderwing).prey).toBe(0);
  });
});

describe('the mountain sleeper', () => {
  /** One in a hill in the middle of the plain, and the wizard 80 m off. */
  const meet = async (): Promise<{ sim: Sim; it: Entity; woke: () => number }> => {
    const sim = await plain();
    castle(sim, 0, 3, 300, 380, 380);
    for (let i = 0; i < 2; i++) shapeLand(sim.world, 0, 'upheave', { x: 0, z: 0 }, 0);
    sim.tick(2);
    const e = spawn(sim, 'mountain-sleeper', 20, 20);
    sim.tick(2);
    put(sim, 0, 80);
    let woke = 0;
    sim.on(SleeperWoke, () => { woke += 1; });
    return { sim, it: e, woke: () => woke };
  };
  it('sleeps in the highest hill, out of reach, through fights, flight and work further off', async () => {
    const { sim, it: s, woke } = await meet(), { world } = sim, den = world.need(s, Sleeper).home;
    expect(Math.hypot(den.x, den.z)).toBeLessThan(25);
    expect(at(sim, s).y).toBeLessThan(landOf(world).groundAt(den.x, den.z) - 10);
    put(sim, 0, 20);
    cast(sim, 'spark', { x: 0, z: 0 });
    run(sim, 1);
    cast(sim, 'arc', { x: 0, z: 0 });
    shapeLand(world, 0, 'furrow', { x: 0, z: 120 }, 0);
    // A burrower's tunnel is no wizard's work.
    shapeLand(world, spawn(sim, 'burrower', 10, 40), 'tunnel', { x: 10, z: 40 }, 0);
    run(sim, 3);
    expect([woke(), isAsleep(world, s), life(sim, s).points, life(sim).points]).toEqual([0, true, 800, 100]);
  });
  it('wakes when a wizard changes the land near it, rises for 4 seconds, and burns them if nobody else is there', async () => {
    const { sim, it: s, woke } = await meet(), { world } = sim;
    cast(sim, 'furrow', { x: 0, z: 30 });
    run(sim, 1);
    expect(woke()).toBe(1);
    run(sim, 2);
    expect(life(sim).points).toBe(100);
    run(sim, 8);
    expect(life(sim).points).toBeLessThan(75);
    expect(world.need(s, Creature).hostile).toBe(true);
  });
  it('woken near a rival, it burns the rival and their castle, and not the wizard who woke it from afar', async () => {
    const { sim } = await meet(), { world } = sim;
    const theirs = castle(sim, 1, 2, 100, 0, -90), before = world.need(theirs, Castle).health;
    put(sim, 20, -60, 12, 1);
    put(sim, 0, 120);
    cast(sim, 'furrow', { x: 0, z: 70 });
    // The wizard leaves at once, as anybody would.
    sim.send(Fly, { yaw: 0, forward: 1 });
    let hurt = 0;
    run(sim, 30, () => { hurt = Math.max(hurt, 100 - life(sim, wizard(sim, 1)).points); });
    expect(hurt).toBeGreaterThan(20);
    expect(world.need(theirs, Castle).health).toBeLessThan(before - 30);
    expect(life(sim).points).toBe(100);
  });
  it('goes back to sleep, well again, once nobody is near', async () => {
    const { sim, it: s } = await meet(), { world } = sim;
    cast(sim, 'furrow', { x: 0, z: 30 });
    run(sim, 6);
    harm(world, s, 200, 0);
    let settled = 0;
    sim.on(SleeperSettled, () => { settled += 1; });
    put(sim, 0, -400);
    run(sim, 40);
    expect([settled, isAsleep(world, s), life(sim, s).points, world.need(s, Creature).hidden]).toEqual([1, true, 800, true]);
  });
  it('drops all its 400 mana when it is beaten', async () => {
    const { sim, it: s } = await meet(), { world } = sim;
    cast(sim, 'furrow', { x: 0, z: 30 });
    run(sim, 6);
    harm(world, s, 800, 0);
    run(sim, 0.2);
    expect(looseMana(sim)).toEqual([400]);
  });
});

describe('the Smoking Isle', () => {
  it('is won by the scripted player, who beats great creatures on the way, with the same mana on every tick', async () => {
    const sim = await headlessGame('smoking-isle'), { world } = sim;
    sim.tick(1);
    expect(totalMana(world)).toBe(1740);
    const greats = (): number => all(sim, Maw).length + all(sim, Cinderwing).length + all(sim, Sleeper).length;
    expect(greats()).toBe(5);
    let won = -1;
    run(sim, 25 * 60, () => {
      if (won < 0) { won = goalOf(world).winner; playAsBot(sim); }
    });
    expect(won).toBe(0);
    expect(greats()).toBeLessThan(5);
  });
  it('plays on the same from a save in the middle', async () => {
    const sim = await headlessGame('smoking-isle');
    const play = (s: Sim, ticks: number): string => {
      for (let i = 0; i < ticks; i++) {
        playAsBot(s, 0, 'duelist');
        if (i === 200) shapeLand(s.world, 0, 'furrow', { x: 0, z: 0 }, 0);
        s.tick();
      }
      return s.hash();
    };
    play(sim, 3000);
    const save = JSON.parse(JSON.stringify(sim.snapshot())) as Parameters<Sim['restore']>[0], end = play(sim, 1500);
    const again = await createGameSim();
    again.restore(save);
    expect(play(again, 1500)).toBe(end);
    expect(sim.world.query(Life).size).toBeGreaterThan(0);
  });
});
