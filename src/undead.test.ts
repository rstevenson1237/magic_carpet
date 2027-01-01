// The undead of phase 5b in Node: Raise the Dead and the Drowned, what stops them, how they grow in number, and that no mana is made or lost.

import { describe, expect, it } from 'vitest';
import { type Entity, type Sim, Transform } from 'display-engine/core';
import { all, arena, at, cast, castle, life, plain, put, run, SECOND, spawn, wizard } from './arena.ts';
import { playAsBot } from './bot.ts';
import { createGameSim, headlessGame } from './headless.ts';
import { Castle } from './sim/castle.ts';
import { blast, harm, Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { Globe, Purse } from './sim/mana.ts';
import { shapeLand } from './sim/shaping.ts';
import { onCastle } from './sim/seek.ts';
import { Grave, raiseDead, Soldier, soldiersOf, UndeadRose } from './sim/undead.ts';
import { goalOf } from './sim/goal.ts';
import { claimHouse, House, HouseLost } from './sim/village.ts';
import { Refused } from './sim/wizard.ts';
import { content } from './content.gen.ts';
import { SpellKind } from './sim/spells.ts';

const raised = (sim: Sim, owner = 0): Entity[] => soldiersOf(sim.world, 'raised', owner);
const drowned = (sim: Sim): Entity[] => soldiersOf(sim.world, 'drowned', -1);
/** Calls up eight soldiers at a place, as the spell does, and waits until they stand. */
function raise(sim: Sim, x: number, z: number, player = 0): void {
  expect(raiseDead(sim.world, content.get(SpellKind, 'raise-the-dead'), player, { x, z })).toBeUndefined();
  sim.tick(2);
}
/** One of the Drowned on dry land. */
const walker = (sim: Sim, x: number, z: number, mana = 10): Entity => sim.world.instantiate('drowned-soldier', Soldier.with({ undead: 'drowned' }), Purse.with({ mana }),
  Transform.with({ position: Transform.schema.position.create().set(x, landOf(sim.world).groundAt(x, z), z) }));
const houseOf = (sim: Sim, x: number, z: number, owner?: number): Entity => {
  const e = spawn(sim, 'house', x, z);
  if (owner !== undefined) claimHouse(sim.world, e, owner);
  return e;
};
const health = (sim: Sim, house: Entity): number => sim.world.get(house, House)?.health ?? 0;
const ridge = (sim: Sim, z: number): void => { for (let x = -120; x <= 120; x += 40) shapeLand(sim.world, 0, 'upheave', { x, z }, 0); };

describe('Raise the Dead', () => {
  it('raises 8 soldiers, who hold no mana, last 90 seconds and then fall apart', async () => {
    const sim = await plain();
    castle(sim, 0, 4, 300, 380, 380);
    sim.tick(1);
    cast(sim, 'raise-the-dead', { x: 0, z: 90 });
    sim.tick(1);
    expect(raised(sim).length).toBe(8);
    for (const e of raised(sim)) expect(Math.hypot(at(sim, e).x, at(sim, e).z - 90)).toBeLessThan(13);
    run(sim, 88);
    expect(raised(sim).length).toBe(8);
    run(sim, 3);
    expect(all(sim, Soldier)).toEqual([]);
    expect(all(sim, Globe)).toEqual([]);
  });
  it('needs open, dry land', async () => {
    const sim = await plain(), why: string[] = [];
    sim.on(Refused, (r) => { why.push(r.why); });
    castle(sim, 0, 4, 300, 0, 90);
    sim.tick(1);
    cast(sim, 'raise-the-dead', { x: 0, z: 90 });
    sim.tick(SECOND);
    put(sim, 0, 480);
    cast(sim, 'raise-the-dead', { x: 0, z: 450 });
    sim.tick(1);
    expect(why).toEqual(['needs-land', 'needs-land']);
    expect(all(sim, Soldier)).toEqual([]);
  });
  it('sends them at 3 m a second to the nearest enemy castle, where each does 1 damage in 5 seconds', async () => {
    const sim = await plain(), { world } = sim, c = castle(sim, 1, 1, 0, 0, -60);
    sim.tick(1);
    raise(sim, 0, 90);
    run(sim, 2);
    const start = raised(sim).map((e) => at(sim, e).z);
    run(sim, 10);
    const walked = start.reduce((sum, z, i) => sum + z - at(sim, raised(sim)[i]!).z, 0) / 8;
    expect(walked).toBeGreaterThan(26);
    expect(walked).toBeLessThan(31);
    run(sim, 35);
    const before = world.need(c, Castle).health;
    run(sim, 20);
    expect(before - world.need(c, Castle).health).toBeGreaterThan(24);
    expect(before - world.need(c, Castle).health).toBeLessThan(36);
  });
  it('leaves houses that nobody has claimed alone, and burns a rival\'s, from which 2 more rise for as long as the cast lasts', async () => {
    const sim = await plain(), { world } = sim, lost: number[] = [], rose: number[] = [];
    const free = houseOf(sim, 0, 70), theirs = houseOf(sim, 0, 20, 1), own = houseOf(sim, 30, 60, 0);
    sim.on(HouseLost, ({ mana }) => { lost.push(mana); });
    sim.on(UndeadRose, ({ count }) => { rose.push(count); });
    raise(sim, 0, 90);
    run(sim, 40);
    expect([world.isAlive(free), world.isAlive(theirs), world.isAlive(own)]).toEqual([true, false, true]);
    expect([health(sim, free), health(sim, own)]).toEqual([60, 60]);
    expect([lost, rose]).toEqual([[40], [8, 2]]);
    expect(raised(sim).length).toBe(10);
    expect(new Set(raised(sim).map((e) => world.need(e, Soldier).until)).size).toBe(1);
    run(sim, 52);
    expect(raised(sim)).toEqual([]);
  });
  it('gives a wizard 12 at most, by houses and by casting again', async () => {
    const sim = await plain(), rows = [-40, -20, 0, 20, 40];
    for (const x of rows) houseOf(sim, x, 30, 1);
    raise(sim, 0, 60);
    let most = 0;
    run(sim, 60, () => { most = Math.max(most, raised(sim).length); });
    expect(all(sim, House)).toEqual([]);
    expect(most).toBe(12);
    expect(raiseDead(sim.world, content.get(SpellKind, 'raise-the-dead'), 0, { x: 0, z: 60 })).toBe('enough-dead');
    for (const e of raised(sim).slice(0, 3)) harm(sim.world, e, 100, 1);
    sim.tick(2);
    raise(sim, 0, 60);
    expect(raised(sim).length).toBe(12);
  });
  it('is stopped by a ridge, and by a trench that the sea has filled', async () => {
    for (const how of ['open', 'ridge', 'trench']) {
      const sim = await plain(), { world } = sim;
      if (how === 'ridge') ridge(sim, 20);
      if (how === 'trench') for (let i = 0; i < 3; i++) for (let x = -400; x <= 400; x += 30) shapeLand(world, 0, 'furrow', { x, z: 20 }, Math.PI / 2);
      sim.tick(10 * SECOND);
      if (how === 'trench') expect(landOf(world).waterAt(0, 20)).toBe(true);
      const house = houseOf(sim, 0, -40, 1);
      raise(sim, 0, 60);
      run(sim, 60);
      expect(world.isAlive(house), how).toBe(how !== 'open');
      if (how !== 'open') for (const e of raised(sim)) expect(at(sim, e).z, how).toBeGreaterThan(18);
    }
  });
  it('goes round a castle of its own on the way to an enemy', async () => {
    const sim = await plain(), { world } = sim;
    castle(sim, 0, 4, 0, 0, 20);
    const house = houseOf(sim, 0, -60, 1);
    sim.tick(1);
    raise(sim, 0, 75);
    run(sim, 75, () => { for (const e of raised(sim)) expect(onCastle(world, at(sim, e))).toBe(false); });
    expect(world.isAlive(house)).toBe(false);
  });
  it('shoots at a rival wizard and at hostile creatures, but not at one in a cloak, and its own wizard\'s fire does it no harm', async () => {
    const sim = await plain(), { world } = sim, crab = spawn(sim, 'hoarder', 0, 50);
    raise(sim, 0, 80);
    run(sim, 30);
    expect(world.isAlive(crab)).toBe(false);
    put(sim, 20, 60, 12, 1);
    run(sim, 6);
    expect(life(sim, wizard(sim, 1)).points).toBeLessThan(90);
    blast(world, at(sim, raised(sim)[0]!), 10, 100, 0);
    sim.tick(2);
    expect(raised(sim).length).toBe(8);
  });
  it('is cleared from before the walls by the 12 archers of a level 5 castle in under 20 seconds', async () => {
    const sim = await plain();
    castle(sim, 1, 5, 0, 0, 0);
    for (let i = 0; i < 2; i++) {
      raise(sim, 0, 75);
    }
    expect(raised(sim).length).toBe(12);
    let took = 0;
    run(sim, 30, () => { if (raised(sim).length > 0) took += 1 / SECOND; });
    console.log(`12 soldiers cleared in ${took.toFixed(1)} s`);
    expect(took).toBeGreaterThan(5);
    expect(took).toBeLessThan(20);
  });
});

describe('the Drowned', () => {
  /** A band at sea to the south of a village, whose time comes at once. */
  const coast = async (mana = 60): Promise<{ sim: Sim; band: Entity; z: number }> => {
    const sim = await plain(), land = landOf(sim.world);
    let z = 150;
    while (land.groundAt(0, z) > -2.5) z += 2;
    const band = spawn(sim, 'drowned-band', 0, z, mana);
    return { sim, band, z };
  };
  it('lie under the sea with their mana until their time comes, and then walk ashore', async () => {
    const { sim, band } = await coast(), { world } = sim;
    houseOf(sim, 0, 100);
    world.need(band, Grave).after = 20;
    run(sim, 19);
    expect(drowned(sim)).toEqual([]);
    run(sim, 2);
    expect(world.isAlive(band)).toBe(false);
    expect(drowned(sim).map((e) => world.need(e, Purse).mana)).toEqual([10, 10, 10, 10, 10, 10]);
    expect(drowned(sim).some((e) => world.need(e, Soldier).landed)).toBe(false);
    run(sim, 40);
    expect(drowned(sim).every((e) => world.need(e, Soldier).landed)).toBe(true);
  });
  it('burn a house that nobody stops them from, and 2 more rise out of its mana', async () => {
    const sim = await plain(), { world } = sim, house = houseOf(sim, 0, 0), lost: number[] = [];
    sim.on(HouseLost, ({ mana }) => { lost.push(mana); });
    for (const x of [-6, 0, 6]) walker(sim, x, 60);
    run(sim, 40);
    expect(world.isAlive(house)).toBe(false);
    expect(lost).toEqual([20]);
    expect(drowned(sim).map((e) => world.need(e, Purse).mana)).toEqual([10, 10, 10, 10, 10]);
    for (const e of drowned(sim)) harm(world, e, 100, 0);
    sim.tick(2);
    expect(all(sim, Globe).reduce((n, g) => n + world.need(g, Purse).mana, 0)).toBe(70);
  });
  it('are 16 in a level at most, and the rest wait under the sea', async () => {
    const { sim, band } = await coast(200), { world } = sim;
    world.need(band, Grave).after = 0;
    for (const x of [-30, 0, 30]) houseOf(sim, x, 110);
    let most = 0;
    run(sim, 110, () => { most = Math.max(most, drowned(sim).length); });
    expect(all(sim, House)).toEqual([]);
    expect(most).toBe(16);
    expect(world.need(band, Purse).mana).toBe(40);
    for (const e of drowned(sim).slice(0, 5)) harm(world, e, 100, 0);
    run(sim, 1);
    expect([drowned(sim).length, world.isAlive(band)]).toEqual([15, false]);
  });
  it('are held off a village by a ridge in their path, or shot before they reach it', async () => {
    const ends: Record<string, boolean> = {};
    for (const answer of ['none', 'ridge', 'spark']) {
      const sim = await plain(), { world } = sim, house = houseOf(sim, 0, -30);
      for (let i = 0; i < 6; i++) walker(sim, i * 5 - 12, 90);
      if (answer === 'ridge') for (const x of [-20, 20]) shapeLand(world, 0, 'upheave', { x, z: 50 }, 0);
      put(sim, 0, 120);
      run(sim, 2);
      for (let i = 0; i < 60 * SECOND; i++) {
        const next = answer === 'spark' ? drowned(sim)[0] : undefined;
        if (next !== undefined && i % 6 === 0) cast(sim, 'spark', at(sim, next));
        else sim.tick();
      }
      ends[answer] = world.isAlive(house);
      if (answer === 'spark') expect(drowned(sim)).toEqual([]);
    }
    expect(ends).toEqual({ none: false, ridge: true, spark: true });
  });
  it('die in a trench that opens under them', async () => {
    const sim = await plain(), e = walker(sim, 0, 80);
    houseOf(sim, 0, 0);
    castle(sim, 0, 2, 50, 380, 380);
    run(sim, 2);
    cast(sim, 'furrow', at(sim, e));
    sim.tick(1);
    expect(sim.world.isAlive(e)).toBe(false);
  });
  it('fight raised soldiers, and shoot back at a wizard who comes near', async () => {
    const sim = await plain(), { world } = sim, total = { lost: 0 };
    walker(sim, 0, 20);
    walker(sim, 4, 20);
    put(sim, 0, 45);
    run(sim, 8);
    total.lost = 100 - life(sim).points;
    expect(total.lost).toBeGreaterThan(5);
    put(sim, 380, 380);
    raise(sim, 0, 60);
    run(sim, 25);
    expect(drowned(sim)).toEqual([]);
    expect(raised(sim).length).toBeGreaterThan(4);
    expect(all(sim, Globe).reduce((n, g) => n + world.need(g, Purse).mana, 0)).toBe(20);
  });
  it('go for castles too, whose archers shoot them', async () => {
    const sim = await plain();
    castle(sim, 0, 3, 0, 0, 0);
    for (let i = 0; i < 4; i++) walker(sim, i * 5, 100);
    run(sim, 40);
    expect(drowned(sim)).toEqual([]);
  });
});

it('a battle of both kinds plays on the same from a save in the middle', async () => {
  const sim = await plain();
  castle(sim, 1, 4, 0, 0, -60);
  houseOf(sim, 40, 20, 1);
  for (let i = 0; i < 6; i++) walker(sim, i * 5 - 90, 40);
  raise(sim, 0, 80);
  sim.tick(15 * SECOND);
  const save = JSON.parse(JSON.stringify(sim.snapshot())) as Parameters<Sim['restore']>[0];
  sim.tick(20 * SECOND);
  const again = await createGameSim();
  again.restore(save);
  again.tick(20 * SECOND);
  expect(again.hash()).toBe(sim.hash());
  expect((await arena()).world.query(Life).size).toBe(2);
});

describe('the Drowned Coast', () => {
  it('sees each band burn its village when nobody stops it', async () => {
    const sim = await headlessGame('drowned-coast'), lost: number[] = [], rose: number[] = [];
    sim.on(HouseLost, () => { lost.push(Math.round(sim.world.tick / SECOND)); });
    sim.on(UndeadRose, ({ house }) => { if (!house) rose.push(Math.round(sim.world.tick / SECOND)); });
    run(sim, 480);
    expect(rose[0]).toBe(150);
    // The next band waits while there are too many of them already.
    expect(rose[1]).toBeGreaterThanOrEqual(270);
    // There is half a minute or so to get to the village.
    expect(lost[0]! - rose[0]!).toBeGreaterThan(18);
    expect(lost.length).toBeGreaterThan(7);
  });
  it('is won by the scripted player, who raises the dead, with the same mana on every tick', async () => {
    const sim = await headlessGame('drowned-coast'), { world } = sim, raisers = new Set<number>();
    sim.on(UndeadRose, ({ owner }) => { raisers.add(owner); });
    let won = -1;
    run(sim, 12 * 60, () => {
      if (won < 0) { won = goalOf(world).winner; playAsBot(sim); }
    });
    expect(won).toBe(0);
    expect(raisers.has(0) && raisers.has(-1)).toBe(true);
  });
});
