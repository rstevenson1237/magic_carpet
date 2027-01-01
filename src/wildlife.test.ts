// The creatures and villages of phase 5a in Node: how each behaves, its good answer, and that no mana is ever made or lost (docs/PLAN.md, "Creatures").

import { describe, expect, it } from 'vitest';
import { type Entity, type Sim, Transform } from 'display-engine/core';
import { arena, at, cast, castle, put, SECOND, wizard } from './arena.ts';
import { playAsBot } from './bot.ts';
import { createGameSim, headlessGame } from './headless.ts';
import { findTarget } from './sim/bolts.ts';
import { Crushed, groundOf, keepstoneAt } from './sim/castle.ts';
import { ArcStruck } from './sim/duel.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { Gulls } from './sim/gulls.ts';
import { blast, Creature, harm, Life, Shrugged } from './sim/harm.ts';
import { Eaten, Egg, EggHatched, Hoarder } from './sim/hoarder.ts';
import { landOf } from './sim/land.ts';
import { dropGlobe, Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { drained, Mirage, MirageCame, standsFor } from './sim/mirage.ts';
import { shapeLand } from './sim/shaping.ts';
import { fireShot, Shot } from './sim/shots.ts';
import { onCastle } from './sim/seek.ts';
import { Rock } from './sim/sky.ts';
import { Choose, SpellKind } from './sim/spells.ts';
import { Stinger } from './sim/stingers.ts';
import { claimHouse, House, HouseClaimed, HouseLost } from './sim/village.ts';
import { Warden } from './sim/warden.ts';
import { Body, Caster, isUnseen, Refused } from './sim/wizard.ts';
import { content } from './content.gen.ts';

/** Level 3 with its middle made flat and dry. */
async function plain(): Promise<Sim> {
  const sim = await arena();
  landOf(sim.world).level({ x: 0, z: 0, half: 140 }, 8, 0.8);
  put(sim, 0, 130);
  put(sim, 380, -380, 12, 1);
  sim.tick(1);
  return sim;
}
const spawn = (sim: Sim, prefab: string, x: number, z: number, mana?: number): Entity => sim.world.instantiate(prefab,
  Transform.with({ position: Transform.schema.position.create().set(x, landOf(sim.world).surfaceAt(x, z), z) }), ...(mana === undefined ? [] : [Purse.with({ mana })]));
const loose = (sim: Sim, x: number, z: number, mana: number, owner = NOBODY): Entity => {
  const e = dropGlobe(sim.world, { x, y: groundOf(sim.world).surfaceAt(x, z) + 1, z }, mana);
  sim.world.need(e, Globe).owner = owner;
  return e;
};
const life = (sim: Sim, e = wizard(sim)) => sim.world.need(e, Life);
const all = (sim: Sim, c: Parameters<Sim['world']['query']>[0]): Entity[] => [...sim.world.query(c).entities()];
const between = (sim: Sim, a: Entity, b: Entity): number => Math.hypot(at(sim, a).x - at(sim, b).x, at(sim, a).z - at(sim, b).z);
/** Ticks, and checks the mana after each. */
function run(sim: Sim, seconds: number, each?: () => void): void {
  const total = totalMana(sim.world);
  for (let i = 0; i < Math.round(seconds * SECOND); i++) {
    sim.tick();
    expect(totalMana(sim.world)).toBe(total);
    each?.();
  }
}
/** Holds a spell on a target until it is gone, and flies to one out of reach. Returns the seconds it took, or `most`. */
function shoot(sim: Sim, spell: string, target: () => Entity | undefined, most: number): number {
  sim.send(Choose, { hand: 'left', spell });
  for (let i = 0; i < most * SECOND; i++) {
    const e = target();
    if (e === undefined || !sim.world.isAlive(e)) return i / SECOND;
    const from = at(sim, wizard(sim)), to = at(sim, e), eye = sim.world.need(wizard(sim), Carpet).eye;
    sim.send(Fly, { yaw: Math.atan2(to.x - from.x, to.z - from.z), pitch: Math.atan2(to.y - from.y - eye, Math.hypot(to.x - from.x, to.z - from.z)),
      forward: between(sim, wizard(sim), e) > 70 ? 1 : 0, leftHand: true });
    sim.tick();
  }
  return most;
}

describe('gulls', () => {
  it('circle over loose mana, so following them leads to it, and leave it once it is claimed', async () => {
    const sim = await plain(), flock = spawn(sim, 'gulls', 0, 0);
    run(sim, 2);
    expect(between(sim, flock, flock)).toBe(0);
    const globe = loose(sim, -120, -60, 10);
    run(sim, 15);
    expect(between(sim, flock, globe)).toBeLessThan(15);
    sim.world.need(globe, Globe).owner = 0;
    run(sim, 15);
    expect(between(sim, flock, globe)).toBeGreaterThan(80);
  });
  it('each find mana of their own, hold none, and cannot be hit', async () => {
    const sim = await plain(), { world } = sim, flocks = [spawn(sim, 'gulls', 0, 0), spawn(sim, 'gulls', 10, 0)];
    loose(sim, -60, 0, 10);
    loose(sim, 90, 0, 10);
    sim.tick(2);
    expect(new Set(flocks.map((f) => world.need(f, Gulls).over)).size).toBe(2);
    expect(flocks.some((f) => world.has(f, Life) || world.has(f, Purse))).toBe(false);
  });
});

describe('stingers', () => {
  /** A swarm near the wizard, who stays or flies off for some seconds, with a Tailwind or without. */
  const flee = async (how: 'stay' | 'fly' | 'tailwind'): Promise<Sim> => {
    const sim = await plain();
    castle(sim, 0, 2, 200, 380, 380);
    put(sim, 0, 20);
    spawn(sim, 'stinger-swarm', 0, 60);
    sim.tick(2);
    expect(all(sim, Stinger).length).toBe(6);
    if (how !== 'stay') sim.send(Fly, { yaw: Math.PI, forward: 1 });
    if (how === 'tailwind') {
      sim.send(Choose, { hand: 'right', spell: 'tailwind' });
      sim.send(Fly, { yaw: Math.PI, forward: 1, rightHand: true });
      sim.tick(1);
      sim.send(Fly, { yaw: Math.PI, forward: 1 });
    }
    run(sim, how === 'tailwind' ? 2.5 : 6);
    return sim;
  };
  it('hurt a wizard who stays far more than any one of them could', async () => {
    const sim = await flee('stay');
    expect(100 - life(sim).points).toBeGreaterThan(40);
  });
  it('are outrun with Tailwind, string out behind, and are then shot one at a time', async () => {
    const sim = await flee('tailwind'), lost = 100 - life(sim).points, me = wizard(sim);
    expect(lost).toBeLessThan(15);
    const far = all(sim, Stinger).map((s) => between(sim, me, s)).sort((a, b) => a - b);
    expect(far[0]).toBeGreaterThan(40);
    expect(far[5]! - far[0]!).toBeGreaterThan(20);
    sim.send(Fly, { yaw: 0 });
    const nearest = () => all(sim, Stinger).sort((a, b) => between(sim, me, a) - between(sim, me, b))[0];
    expect(shoot(sim, 'spark', nearest, 20)).toBeLessThan(20);
    expect(100 - life(sim).points).toBeLessThan(35);
    sim.tick(2);
    expect(sim.world.query(Globe).entities().reduce((n, g) => n + sim.world.need(g, Purse).mana, 0)).toBe(30);
  });
  it('catch a wizard with no Tailwind, and go home when they are led too far', async () => {
    const sim = await flee('fly');
    expect(life(sim).points).toBeLessThan(90);
    put(sim, 0, -480);
    run(sim, 20);
    for (const s of all(sim, Stinger)) expect(Math.hypot(at(sim, s).x, at(sim, s).z - 60)).toBeLessThan(60);
  });
  it('do not see a wizard in a cloak', async () => {
    const sim = await plain();
    sim.world.need(wizard(sim), Body).cloakUntil = 1e9;
    spawn(sim, 'stinger-swarm', 0, 100);
    run(sim, 8);
    expect(life(sim).points).toBe(100);
  });
});

describe('the hoarder', () => {
  it('eats loose mana, free or claimed, grows with it, and drops it all when it dies', async () => {
    const sim = await plain(), { world } = sim, crab = spawn(sim, 'hoarder', 0, -60), eaten: number[] = [];
    put(sim, 380, 380);
    sim.on(Eaten, ({ owner }) => { eaten.push(owner); });
    loose(sim, 20, -60, 10);
    loose(sim, 20, -40, 10, 0);
    sim.tick(1);
    const small = { most: life(sim, crab).most, scale: world.need(crab, Transform).scale.x };
    run(sim, 15);
    expect(eaten).toEqual([NOBODY, 0]);
    expect(world.need(crab, Purse).mana).toBe(40);
    expect(life(sim, crab).most).toBe(small.most + 20);
    expect(world.need(crab, Transform).scale.x).toBeGreaterThan(small.scale);
    harm(world, crab, 1000, 0);
    sim.tick(2);
    expect(world.isAlive(crab)).toBe(false);
    expect(all(sim, Globe).map((g) => [world.need(g, Purse).mana, world.need(g, Globe).owner])).toEqual([[40, NOBODY]]);
  });
  it('spits fire at first, and learns lightning at 40 mana and meteors at 80', async () => {
    const seen: string[] = [];
    for (const mana of [20, 39, 40, 80]) {
      const sim = await plain();
      spawn(sim, 'hoarder', 0, 95, mana);
      const used = new Set<string>();
      sim.on(ArcStruck, () => { used.add('arc'); });
      run(sim, 7, () => {
        if (all(sim, Shot).length > 0) used.add('fire');
        if (all(sim, Rock).length > 0) used.add('rock');
      });
      seen.push([...used].sort().join(' '));
    }
    expect(seen).toEqual(['fire', 'fire', 'arc fire', 'arc fire rock']);
  });
  it('is best killed early: a grown one takes longer and does more harm', async () => {
    const fight = async (mana: number): Promise<{ took: number; hurt: number }> => {
      const sim = await plain(), crab = spawn(sim, 'hoarder', 0, 95, mana);
      let hurt = 0, last = 100;
      sim.tick(1);
      // Sparks start once it has seen the wizard.
      run(sim, 3, () => { hurt += Math.max(0, last - life(sim).points); last = life(sim).points; });
      return { took: shoot(sim, 'spark', () => crab, 20), hurt };
    };
    const young = await fight(20), grown = await fight(110);
    expect(young.took).toBeLessThan(3);
    expect(grown.took).toBeGreaterThan(young.took * 2);
    expect(grown.hurt).toBeGreaterThan(young.hurt);
  });
  it('lays two eggs at 120 mana out of its own, which hatch after a minute', async () => {
    const sim = await plain(), { world } = sim, crab = spawn(sim, 'hoarder', 0, 0, 119);
    put(sim, 380, 380);
    run(sim, 1);
    expect(all(sim, Egg)).toEqual([]);
    world.need(crab, Purse).mana = 120;
    run(sim, 1);
    expect(all(sim, Egg).map((e) => world.need(e, Purse).mana)).toEqual([20, 20]);
    expect(world.need(crab, Purse).mana).toBe(80);
    let hatched = 0;
    sim.on(EggHatched, () => { hatched += 1; });
    run(sim, 57);
    expect(hatched).toBe(0);
    run(sim, 5);
    expect(hatched).toBe(2);
    expect(all(sim, Hoarder).map((h) => world.need(h, Purse).mana)).toContain(80);
    expect(all(sim, Hoarder).reduce((n, h) => n + world.need(h, Purse).mana, 0)).toBe(120);
  });
  it('an egg that is broken in time gives its mana back', async () => {
    const sim = await plain(), { world } = sim, egg = spawn(sim, 'hoarder-egg', 0, 100, 20);
    expect(shoot(sim, 'spark', () => egg, 5)).toBeLessThan(2);
    sim.tick(1);
    expect(all(sim, Globe).map((g) => world.need(g, Purse).mana)).toEqual([20]);
  });
  it('stops at 12 in a level, eggs included, even when many could lay at once', async () => {
    const sim = await plain(), { world } = sim;
    put(sim, 380, 380);
    for (let i = 0; i < 7; i++) spawn(sim, 'hoarder', -120 + i * 40, 0, 400);
    let most = 0;
    run(sim, 130, () => { most = Math.max(most, all(sim, Hoarder).length + all(sim, Egg).length); });
    expect(most).toBe(12);
    expect(all(sim, Hoarder).length).toBe(12);
    expect(all(sim, Hoarder).some((h) => world.need(h, Purse).mana >= 120)).toBe(true);
  });
  it('goes round no castle and into no deep water for a meal', async () => {
    const sim = await plain(), { world } = sim;
    put(sim, 380, 380);
    castle(sim, 1, 1, 0, 0, 0);
    sim.tick(1);
    const crab = spawn(sim, 'hoarder', 60, 0);
    loose(sim, 0, 0, 10);
    loose(sim, 60, 300, 10);
    run(sim, 40, () => {
      const p = at(sim, crab);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(21);
      expect(landOf(world).groundAt(p.x, p.z)).toBeGreaterThan(-1.6);
    });
    expect(world.need(crab, Purse).mana).toBe(20);
  });
});

describe('the mirage', () => {
  /** A mirage that has just come to the wizard, who has a castle far off and so much spell mana. */
  const come = async (mana: number): Promise<{ sim: Sim; it: Entity }> => {
    const sim = await plain(), e = spawn(sim, 'mirage', 0, 90);
    castle(sim, 0, 1, 0, -380, 380);
    put(sim, 0, 60);
    let came = false;
    sim.on(MirageCame, () => { came = true; });
    for (let i = 0; i < 3 * SECOND && !came; i++) sim.tick();
    expect(came).toBe(true);
    sim.world.need(wizard(sim), Caster).mana = mana;
    return { sim, it: e };
  };
  it('drains 5 spell mana a second for 4 seconds, then throws fire, and comes again after 8', async () => {
    const { sim, it: m } = await come(50), { world } = sim, caster = world.need(wizard(sim), Caster), times: number[] = [];
    Object.assign(caster, { refill: 0, refillPerLevel: 0 });
    sim.on(MirageCame, () => { times.push(world.tick); });
    const from = at(sim, m).clone(), start = world.tick;
    let early = 0, late = 0;
    run(sim, 3.9, () => { early = Math.max(early, all(sim, Shot).length); expect(at(sim, m).x).toBe(from.x); });
    expect(caster.mana).toBeCloseTo(30.5, 1);
    run(sim, 3.5, () => { late = Math.max(late, all(sim, Shot).length); });
    expect([early, late > 0]).toEqual([0, true]);
    expect(caster.mana).toBeCloseTo(30, 0);
    run(sim, 1);
    expect((times[0]! - start) / SECOND).toBeCloseTo(8, 0);
  });
  it('is crushed while it drains by a wizard with half their spell mana left who casts Keepstone within 2 seconds', async () => {
    for (const waits of [0.3, 1, 1.8]) {
      const { sim, it: m } = await come(50), { world } = sim;
      let crushed = 0;
      sim.on(Crushed, () => { crushed += 1; });
      run(sim, waits);
      expect(drained(world, m)).toBe(wizard(sim));
      cast(sim, 'keepstone', at(sim, m));
      run(sim, 1.7);
      expect([crushed, world.isAlive(m)], `after ${waits} s`).toEqual([1, false]);
      expect(all(sim, Globe).map((g) => world.need(g, Purse).mana)).toEqual([30]);
    }
  });
  it('drains nobody who flies off, and nobody in a cloak', async () => {
    const { sim, it: m } = await come(50), { world } = sim;
    put(sim, 0, -100);
    sim.tick(1);
    expect(drained(world, m)).toBe(0);
    world.need(wizard(sim), Body).cloakUntil = 1e9;
    sim.tick(2);
    expect(world.need(m, Mirage).prey).toBe(0);
    expect(standsFor(world, world.need(m, Mirage))).toBe(0);
  });
  it('never comes where a castle would be in the way of the keepstone', async () => {
    const sim = await plain(), m = spawn(sim, 'mirage', 0, 90);
    castle(sim, 0, 1, 0, 0, 40);
    put(sim, 0, 66, 20);
    run(sim, 30, () => {
      const p = at(sim, m);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z - 40))).toBeGreaterThanOrEqual(32);
      life(sim).points = 100;
    });
    expect(keepstoneAt(sim.world, 0, at(sim, m).x, at(sim, m).z).does).toBe('crush');
  });
});

describe('the ridge warden', () => {
  /** A warden on its nest and the wizard 30 m from it, with a castle that opens Arc. */
  const meet = async (): Promise<{ sim: Sim; it: Entity }> => {
    const sim = await plain();
    castle(sim, 0, 3, 300, 380, 380);
    for (let i = 0; i < 2; i++) shapeLand(sim.world, 0, 'upheave', { x: 0, z: 0 }, 0);
    const e = spawn(sim, 'ridge-warden', 0, 20);
    sim.tick(2);
    put(sim, at(sim, e).x, at(sim, e).z + 30);
    return { sim, it: e };
  };
  const nestOf = (sim: Sim, e: Entity) => sim.world.need(e, Warden).nest;
  it('nests on the highest ridge near by, moves to a higher one, and leaves those alone who leave it alone', async () => {
    const { sim, it: w } = await meet();
    const before = nestOf(sim, w).clone();
    expect(landOf(sim.world).groundAt(before.x, before.z)).toBeGreaterThan(20);
    for (let i = 0; i < 4; i++) shapeLand(sim.world, 0, 'upheave', { x: 70, z: 0 }, 0);
    run(sim, 12);
    expect(nestOf(sim, w).x).toBeGreaterThan(40);
    expect(Math.hypot(at(sim, w).x - nestOf(sim, w).x, at(sim, w).z - nestOf(sim, w).z)).toBeLessThan(1);
    expect(life(sim).points).toBe(100);
  });
  it('does not notice sparks, fire or Skyfall, and archers do not waste arrows on it', async () => {
    const { sim, it: w } = await meet(), { world } = sim;
    let shrugs = 0;
    sim.on(Shrugged, () => { shrugs += 1; });
    shoot(sim, 'spark', () => w, 2);
    harm(world, w, 50, 0);
    blast(world, at(sim, w), 10, 100, 0);
    expect(shrugs).toBeGreaterThanOrEqual(1);
    expect(life(sim, w).points).toBe(150);
    sim.tick(2);
    expect(world.need(w, Creature).hostile).toBe(false);
    // Spark does not even turn to it, so it is no shield for prey behind it.
    const eye = { ...at(sim, wizard(sim)) }, to = at(sim, w), yaw = Math.atan2(to.x - eye.x, to.z - eye.z), pitch = Math.atan2(to.y - eye.y, 30);
    expect(findTarget(world, content.get(SpellKind, 'spark'), wizard(sim), eye, yaw, pitch)).toBe(0);
    expect(findTarget(world, content.get(SpellKind, 'arc'), wizard(sim), eye, yaw, pitch)).toBe(w);
  });
  it('is beaten with Arc, and strikes back with lightning until then', async () => {
    const { sim, it: w } = await meet(), { world } = sim;
    const took = shoot(sim, 'arc', () => w, 25);
    expect(took).toBeGreaterThan(4);
    expect(took).toBeLessThan(25);
    expect(life(sim).points).toBeGreaterThan(0);
    expect(life(sim).points).toBeLessThan(90);
    sim.tick(1);
    expect(all(sim, Globe).map((g) => world.need(g, Purse).mana)).toEqual([60]);
  });
  it('sees through a cloak, which hides a wizard from other creatures', async () => {
    const { sim, it: w } = await meet(), { world } = sim, me = wizard(sim);
    harm(world, w, 10, 0, true);
    world.need(me, Body).cloakUntil = 1e9;
    expect(isUnseen(world, me, NOBODY)).toBe(true);
    const swarm = spawn(sim, 'stinger-swarm', at(sim, me).x, at(sim, me).z);
    let struck = 0;
    sim.on(ArcStruck, () => { struck += 1; });
    run(sim, 6);
    expect(world.isAlive(swarm)).toBe(true);
    expect(struck).toBeGreaterThan(2);
    // Nothing but its lightning did any harm.
    expect(100 - life(sim).points).toBeCloseTo(struck * 10, 5);
  });
  it('forgives after 20 seconds without harm, and has its lightning sent back by a mirror', async () => {
    const { sim, it: w } = await meet(), { world } = sim;
    harm(world, w, 10, 0, true);
    world.need(wizard(sim), Body).mirrorUntil = world.tick + 4 * SECOND;
    run(sim, 3);
    expect(life(sim).points).toBe(100);
    expect(life(sim, w).points).toBeLessThan(140);
    world.need(wizard(sim), Body).mirrorUntil = 0;
    put(sim, 0, -400);
    run(sim, 24);
    expect(world.need(w, Warden).foe).toBe(0);
    expect([world.need(w, Creature).hostile, life(sim, w).points]).toEqual([false, 150]);
  });
});

describe('village houses', () => {
  it('are won with one Claim, pay 2 mana a minute for 20 minutes, and take three Claims to win from a rival', async () => {
    const sim = await plain(), { world } = sim, house = spawn(sim, 'house', 0, 90), own = () => world.need(house, House).owner;
    const turned: number[][] = [];
    sim.on(HouseClaimed, ({ player, from }) => { turned.push([player, from]); });
    cast(sim, 'claim', { ...at(sim, house), y: at(sim, house).y + 4 });
    run(sim, 1);
    expect(own()).toBe(0);
    run(sim, 58);
    expect(all(sim, Globe)).toEqual([]);
    run(sim, 2);
    expect(all(sim, Globe).map((g) => [world.need(g, Purse).mana, world.need(g, Globe).owner])).toEqual([[2, 0]]);
    run(sim, 19 * 60);
    expect(world.need(house, Purse).mana).toBe(0);
    // Gifts that nobody fetches lie in one heap.
    expect(all(sim, Globe).map((g) => world.need(g, Purse).mana)).toEqual([40]);
    put(sim, 0, 130, 12, 1);
    for (let i = 0; i < 3; i++) {
      expect(own()).toBe(0);
      cast(sim, 'claim', { ...at(sim, house), y: at(sim, house).y + 4 }, {}, 1);
      run(sim, 1);
    }
    expect(own()).toBe(1);
    expect(turned).toEqual([[0, NOBODY], [1, 0]]);
  });
  it('forget a rival\'s Claims after 10 seconds', async () => {
    const sim = await plain(), { world } = sim, house = spawn(sim, 'house', 0, 0);
    claimHouse(world, house, 0);
    for (let i = 0; i < 4; i++) {
      claimHouse(world, house, 1);
      sim.tick(11 * SECOND);
    }
    expect(world.need(house, House).owner).toBe(0);
  });
  it('burn in Skyfall and under many sparks, and spill all they hold as free mana', async () => {
    for (const spell of ['skyfall', 'spark']) {
      const sim = await plain(), { world } = sim, house = spawn(sim, 'house', 0, 90), lost: number[] = [];
      castle(sim, 0, 3, 300, 380, 380);
      sim.on(HouseLost, ({ mana, flooded }) => { lost.push(mana, Number(flooded)); });
      const total = totalMana(world), roof = { ...at(sim, house), y: at(sim, house).y + 4 };
      if (spell === 'skyfall') cast(sim, spell, at(sim, house));
      else for (let i = 0; i < 12; i++) { cast(sim, spell, roof); sim.tick(6); }
      sim.tick(4 * SECOND);
      expect(lost, spell).toEqual([40, 0]);
      expect(totalMana(world)).toBe(total);
      expect(all(sim, Globe).map((g) => [world.need(g, Purse).mana, world.need(g, Globe).owner])).toEqual([[20, NOBODY], [20, NOBODY]]);
    }
  });
  it('are not hurt by their own wizard\'s fire, and mend', async () => {
    const sim = await plain(), { world } = sim, house = spawn(sim, 'house', 0, 0), { health } = world.need(house, House);
    claimHouse(world, house, 0);
    blast(world, at(sim, house), 10, 100, 0);
    expect(world.need(house, House).health).toBe(health);
    blast(world, at(sim, house), 10, 30, 1);
    expect(world.need(house, House).health).toBeLessThan(health);
    run(sim, 30);
    expect(world.need(house, House).health).toBe(health);
  });
  it('drown when Furrow brings the sea to them, and not in a dry trench', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    // A low shore: the sea lies to the south of it.
    let z = 150;
    while (!land.waterAt(0, z)) z += 2;
    land.level({ x: 0, z: z - 30, half: 24 }, 2, 0.8);
    sim.tick(1);
    const house = spawn(sim, 'house', 0, z - 40), total = totalMana(world);
    put(sim, 60, z - 40);
    shapeLand(world, 0, 'furrow', { x: 0, z: z - 40 }, Math.PI / 2);
    sim.tick(5 * SECOND);
    expect(world.isAlive(house)).toBe(true);
    for (let to = z - 40; to < z + 30; to += 15) shapeLand(world, 0, 'furrow', { x: 0, z: to }, 0);
    let drowned = false;
    sim.on(HouseLost, ({ flooded }) => { drowned = flooded; });
    sim.tick(12 * SECOND);
    expect(drowned).toBe(true);
    expect(totalMana(world)).toBe(total);
  });
  it('keep castles so far off that a full-grown one never reaches them', async () => {
    const sim = await plain(), { world } = sim, why: string[] = [];
    const house = spawn(sim, 'house', 0, 80);
    sim.on(Refused, (r) => { why.push(r.why); });
    // A new castle would fit at 30 m, but not one of level 6.
    expect(keepstoneAt(world, 0, 30, 80).does).toBe('on-village');
    cast(sim, 'keepstone', { x: 0, z: 80 });
    sim.tick(3 * SECOND);
    expect(why).toEqual(['on-village']);
    const near = [32, 36, 40, 44, 48, 52].find((x) => keepstoneAt(world, 0, x, 80).does === 'build')!;
    expect(near).toBeLessThanOrEqual(44);
    castle(sim, 0, 6, 0, near, 80);
    sim.tick(2 * SECOND);
    expect(onCastle(world, at(sim, house), world.need(house, House).size)).toBe(false);
    expect(world.need(house, House).health).toBe(world.need(house, House).most);
  });
});

describe('a castle that grows over a creature', () => {
  it('lets a hoarder walk out, and sends a ridge warden to another nest', async () => {
    const sim = await plain(), { world } = sim;
    const hoarder = spawn(sim, 'hoarder', 10, 0), warden = spawn(sim, 'ridge-warden', 0, -10);
    sim.tick(1);
    // Level 2 has no archers to shoot the hoarder first.
    castle(sim, 0, 2, 0, 0, 0);
    let out = false;
    run(sim, 60, () => { out ||= !onCastle(world, at(sim, hoarder)); });
    expect(out).toBe(true);
    expect(onCastle(world, world.need(warden, Warden).nest)).toBe(false);
  });
});

describe('the Wild Shore', () => {
  it('is won by the scripted player, with the same mana on every tick', async () => {
    const sim = await headlessGame('wild-shore'), { world } = sim;
    sim.tick(1);
    const claimed = [0, 0];
    sim.on(HouseClaimed, ({ player }) => { claimed[player]! += 1; });
    let won = -1;
    const { goalOf } = await import('./sim/goal.ts');
    run(sim, 20 * 60, () => {
      if (won >= 0) return;
      won = goalOf(world).winner;
      playAsBot(sim);
    });
    expect(won).toBe(0);
    expect(Math.min(...claimed)).toBeGreaterThan(2);
  });
  it('plays on the same from a save in the middle', async () => {
    const sim = await headlessGame('wild-shore');
    const play = (s: Sim, ticks: number): string => {
      for (let i = 0; i < ticks; i++) { playAsBot(s, 0, 'duelist'); s.tick(); }
      return s.hash();
    };
    play(sim, 3000);
    const save = JSON.parse(JSON.stringify(sim.snapshot())) as Parameters<Sim['restore']>[0], end = play(sim, 1500);
    const again = await createGameSim();
    again.restore(save);
    expect(play(again, 1500)).toBe(end);
  });
});
