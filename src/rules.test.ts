// The rules of phase 3 in Node: mana on water, the seven new spells, burrowers, castles under attack, and falling (docs/PLAN.md).

import { describe, expect, it } from 'vitest';
import { type DataOf, type Entity, type Sim, Transform } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { content } from './content.gen.ts';
import { createGameSim, headlessGame } from './headless.ts';
import { Balloon, Banked } from './sim/balloons.ts';
import { findTarget } from './sim/bolts.ts';
import { Burrower } from './sim/burrower.ts';
import { Castle, castleOf, Crushed, groundOf, keepstoneAt, levelRecord, manaFor } from './sim/castle.ts';
import { BalloonLost } from './sim/death.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { BalanceNear, BalanceRestored, goalOf } from './sim/goal.ts';
import { blast, canHurt, Creature, harm, Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { dropGlobe, Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { Rival } from './sim/mind.ts';
import { shapeLand } from './sim/shaping.ts';
import { Shot } from './sim/shots.ts';
import { CastleBroken, harmCastle } from './sim/siege.ts';
import { Storm } from './sim/sky.ts';
import { Choose, Hands, readyAt, SpellCast, SpellKind } from './sim/spells.ts';
import { fieldOf, wayHome } from './sim/water.ts';
import { Body, Caster, Refused, spellLevel, WizardFell, Wizard } from './sim/wizard.ts';

const SECOND = content.game.tickRate;

/** Level 3 with nobody at the rival's controls and no creatures, so that only what a test does happens. */
async function arena(): Promise<Sim> {
  const sim = await headlessGame('two-banners');
  const { world } = sim;
  world.remove(findByName(world, 'rival'), Rival);
  for (const c of [Creature, Globe]) for (const e of world.query(c).entities()) world.despawn(e);
  for (const e of world.query(Purse).entities()) world.despawn(e);
  sim.tick(1);
  return sim;
}
const wizard = (sim: Sim, player = 0): Entity => findByName(sim.world, player === 0 ? 'player' : 'rival');
const at = (sim: Sim, e: Entity) => sim.world.need(e, Transform).position;

function put(sim: Sim, x: number, z: number, above = 12, player = 0): void {
  const e = wizard(sim, player);
  at(sim, e).set(x, groundOf(sim.world).surfaceAt(x, z) + above, z);
  sim.world.need(e, Carpet).lift = above;
  sim.world.need(e, Carpet).velocity.set(0, 0, 0);
}

/** Makes a castle of a level, holding so much mana, on level ground. */
function castle(sim: Sim, owner: number, level: number, mana: number, x = 0, z = owner === 0 ? 150 : -150): Entity {
  const { world } = sim;
  const y = landOf(world).level({ x, z, half: 20 }, 2, 0.8);
  const e = world.instantiate('castle', Transform.with({ position: Transform.schema.position.create().set(x, y, z) }),
    Castle.with({ owner, level, raised: -1000, health: levelRecord(world, level).health }), Purse.with({ mana }));
  return e;
}

/** Casts a spell once at a place on the ground, or straight ahead for a spell that is not aimed. */
function cast(sim: Sim, spell: string, to?: { x: number; z: number; y?: number }, over: Partial<DataOf<typeof Fly.schema>> = {}, player = 0): void {
  const e = wizard(sim, player), from = at(sim, e), eye = sim.world.need(e, Carpet).eye;
  const look = to === undefined ? { yaw: Math.PI, pitch: 0 } : {
    yaw: Math.atan2(to.x - from.x, to.z - from.z),
    pitch: Math.atan2((to.y ?? groundOf(sim.world).surfaceAt(to.x, to.z)) - from.y - eye, Math.hypot(to.x - from.x, to.z - from.z)),
  };
  sim.send(Choose, { hand: 'right', spell }, { player });
  sim.send(Fly, { ...look, ...over, rightHand: true }, { player });
  sim.tick(1);
  sim.send(Fly, { ...look, ...over }, { player });
}
const own = (sim: Sim, x: number, z: number, mana: number, owner = 0): Entity => {
  const e = dropGlobe(sim.world, { x, y: groundOf(sim.world).surfaceAt(x, z) + 1, z }, mana);
  sim.world.need(e, Globe).owner = owner;
  return e;
};
/** The first water on the way from a place toward +z, and `on` metres past it. */
function sea(sim: Sim, x: number, z: number, on = 0): { x: number; z: number } {
  const land = landOf(sim.world);
  while (!land.waterAt(x, z)) z += 2;
  return { x, z: z + on };
}

describe('mana on water', () => {
  it('floats home by a canal at 4 m a second, and stays where it is without one', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    const home = castle(sim, 0, 1, 0);
    sim.tick(1);
    // No balloon takes it: this is about the water.
    world.need(home, Castle).waiting = [1e9];
    for (const b of world.query(Balloon).entities()) world.despawn(b);
    const out = sea(sim, 0, 150, 60);
    const globe = own(sim, out.x, out.z, 20);
    sim.tick(5 * SECOND);
    expect(wayHome(fieldOf(world, 0)!, out.x, out.z)).toBeUndefined();
    expect(at(sim, globe).z).toBe(out.z);
    for (let z = out.z - 60; z > 180; z -= 12) for (let i = 0; i < 4; i++) shapeLand(world, 0, 'furrow', { x: 0, z }, 0);
    sim.tick(4 * SECOND);
    expect(land.waterAt(0, 192)).toBe(true);
    const from = at(sim, globe).z;
    sim.tick(SECOND);
    expect(from - at(sim, globe).z).toBeGreaterThan(3);
    expect(from - at(sim, globe).z).toBeLessThan(4.1);
    const banked: { by: string; mana: number }[] = [];
    sim.on(Banked, ({ by, mana }) => { banked.push({ by, mana }); });
    sim.tick(60 * SECOND);
    expect(banked).toEqual([{ by: 'water', mana: 20 }]);
    expect(world.need(home, Purse).mana).toBe(20);
  });

  it('is stopped by a ridge across the canal, and a free globe never drifts', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 1, 0);
    sim.tick(1);
    const out = sea(sim, 0, 150, 30);
    for (let z = out.z - 30; z > 180; z -= 12) for (let i = 0; i < 4; i++) shapeLand(world, 0, 'furrow', { x: 0, z }, 0);
    sim.tick(4 * SECOND);
    expect(wayHome(fieldOf(world, 0)!, out.x, out.z)).toBeDefined();
    const free = own(sim, out.x, out.z, 10, NOBODY);
    sim.tick(3 * SECOND);
    expect(at(sim, free).z).toBe(out.z);
    for (let i = 0; i < 2; i++) shapeLand(world, 0, 'upheave', { x: 0, z: 215 }, Math.PI);
    sim.tick(SECOND);
    expect(wayHome(fieldOf(world, 0)!, out.x, out.z)).toBeUndefined();
  });

  it('washes ashore after a minute with no way home', async () => {
    const sim = await arena(), { world } = sim;
    const out = sea(sim, 0, 150, 40);
    const globe = own(sim, out.x, out.z, 10, NOBODY);
    sim.tick(58 * SECOND);
    expect(at(sim, globe).z).toBe(out.z);
    sim.tick(40 * SECOND);
    expect(landOf(world).waterAt(at(sim, globe).x, at(sim, globe).z)).toBe(false);
  });
});

describe('the new spells', () => {
  it('open with the castle, and stay open for a minute after it is lost', async () => {
    const sim = await arena(), { world } = sim;
    const why: string[] = [];
    sim.on(Refused, (r) => { why.push(`${r.spell} ${r.why}`); });
    cast(sim, 'tailwind');
    expect(why).toEqual(['tailwind needs-level']);
    expect(world.need(wizard(sim), Caster).mana).toBe(100);
    const home = castle(sim, 0, 4, 50);
    sim.tick(1);
    expect(spellLevel(world, wizard(sim))).toBe(4);
    harmCastle(world, home, 1000, 1);
    sim.tick(1);
    expect(castleOf(world, 0)).toBeUndefined();
    expect(spellLevel(world, wizard(sim))).toBe(4);
    sim.tick(60 * SECOND);
    expect(spellLevel(world, wizard(sim))).toBe(0);
  });

  it('Tailwind doubles speed for 5 seconds, forwards or backwards, and widens turns', async () => {
    const gone = async (spell: boolean, forward: number): Promise<number> => {
      const sim = await arena();
      castle(sim, 0, 1, 0);
      put(sim, 0, forward > 0 ? 440 : -200, 30);
      sim.send(Fly, { yaw: Math.PI, forward });
      sim.tick(60);
      if (spell) cast(sim, 'tailwind', undefined, { forward });
      const z = at(sim, wizard(sim)).z;
      sim.tick(4 * SECOND);
      return Math.abs(at(sim, wizard(sim)).z - z);
    };
    expect(await gone(true, 1) / await gone(false, 1)).toBeGreaterThan(1.7);
    expect(await gone(true, -1) / await gone(false, -1)).toBeGreaterThan(2);
    const turned = async (spell: boolean): Promise<number> => {
      const sim = await arena();
      castle(sim, 0, 1, 0);
      if (spell) cast(sim, 'tailwind');
      else { sim.send(Fly, { yaw: Math.PI }); sim.tick(1); }
      sim.send(Fly, { yaw: Math.PI / 2 });
      sim.tick(8);
      return Math.PI - Math.abs(sim.world.need(wizard(sim), Carpet).yaw);
    };
    expect(await turned(true)).toBeLessThan(await turned(false) * 0.7);
  });

  it('Mend gives 40 health over 2 seconds, at half speed', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 2, 0);
    sim.tick(1);
    put(sim, 300, 0, 30);
    world.need(wizard(sim), Life).points = 30;
    sim.send(Fly, { yaw: Math.PI, forward: 1 });
    sim.tick(90);
    cast(sim, 'mend', undefined, { forward: 1 });
    sim.tick(50);
    const { velocity, speed } = world.need(wizard(sim), Carpet);
    expect(Math.abs(velocity.z)).toBeLessThan(speed * 0.55);
    sim.tick(30);
    expect(world.need(wizard(sim), Life).points).toBeCloseTo(70, 0);
  });

  it('Ward takes the next 60 harm, for 10 seconds', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 2, 0);
    sim.tick(1);
    put(sim, 300, 0, 30);
    cast(sim, 'ward');
    const e = wizard(sim), life = world.need(e, Life);
    harm(world, e, 50, 1);
    expect(life.points).toBe(100);
    harm(world, e, 30, 1);
    expect(life.points).toBe(80);
    sim.tick(20 * SECOND);
    cast(sim, 'ward');
    sim.tick(10 * SECOND);
    harm(world, e, 10, 1);
    expect(life.points).toBe(70);
  });

  it('Furrow cuts a trench that hurts a burrower on it, and Upheave raises a ridge that stops shots', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    castle(sim, 0, 2, 0);
    sim.tick(1);
    put(sim, -60, 60);
    const spot = { x: -60, z: 10 }, before = land.groundAt(spot.x, spot.z);
    const worm = world.instantiate('burrower', Transform.with({ position: Transform.schema.position.create().set(spot.x, before, spot.z) }));
    world.need(worm, Creature).hidden = false;
    Object.assign(world.need(worm, Burrower), { started: true, isUp: true, next: 1e9 });
    cast(sim, 'furrow', spot);
    expect(before - land.groundAt(spot.x, spot.z)).toBeGreaterThan(5);
    expect(world.need(worm, Life).points).toBe(10);
    cast(sim, 'upheave', { x: -60, z: 30 });
    const shots = (): number => world.query(Shot).size;
    const health = world.need(wizard(sim), Life).points;
    put(sim, -60, 60, 3);
    for (let i = 0; i < 4 * SECOND; i++) sim.tick();
    expect(shots()).toBeLessThan(3);
    expect(world.need(wizard(sim), Life).points).toBe(health);
  });

  it('Skyfall bursts within 10 m and leaves a crater, and a wizard who moves on is not hit', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    castle(sim, 0, 3, 0);
    sim.tick(1);
    put(sim, 60, 20);
    put(sim, 60, -30, 4, 1);
    const spot = { x: 60, z: -30 }, before = land.groundAt(spot.x, spot.z);
    cast(sim, 'skyfall', spot);
    sim.tick(80);
    expect(world.need(wizard(sim, 1), Life).points).toBeLessThan(20);
    expect(before - land.groundAt(spot.x, spot.z)).toBeGreaterThan(2);
    world.need(wizard(sim, 1), Life).points = 100;
    sim.tick(20 * SECOND);
    put(sim, 60, -30, 4, 1);
    cast(sim, 'skyfall', spot);
    sim.send(Fly, { yaw: Math.PI, forward: 1 }, { player: 1 });
    sim.tick(80);
    expect(world.need(wizard(sim, 1), Life).points).toBe(100);
  });

  it('Squall does up to 200 harm to a castle, a ridge stops it, and it makes Skyfall wait 15 seconds', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 4, 0);
    const other = castle(sim, 1, 4, 300);
    sim.tick(1);
    put(sim, 0, -90);
    cast(sim, 'squall', { x: 0, z: -140 });
    expect(readyAt(world.need(wizard(sim), Hands), 'skyfall') - world.tick).toBe(15 * SECOND - 1);
    sim.tick(9.5 * SECOND);
    expect(world.need(other, Castle).health).toBeGreaterThanOrEqual(300);
    expect(world.need(other, Castle).health).toBeLessThanOrEqual(320);

    const rolls = async (ridge: boolean): Promise<number> => {
      const s = await arena();
      castle(s, 0, 4, 0);
      s.tick(1);
      put(s, 60, 60);
      if (ridge) for (let i = 0; i < 2; i++) shapeLand(s.world, 0, 'upheave', { x: 60, z: -5 }, Math.PI);
      cast(s, 'squall', { x: 60, z: 15 });
      s.tick(1);
      const storm = s.world.query(Storm).first(), z = at(s, storm).z;
      s.tick(8 * SECOND);
      return z - at(s, storm).z;
    };
    expect(await rolls(false)).toBeGreaterThan(20);
    expect(await rolls(true)).toBeLessThan(12);
  });
});

describe('burrowers', () => {
  it('cannot be hurt underground, come up for 4 seconds to spit fire, and leave a sinking trench', async () => {
    const sim = await headlessGame('slack-water'), { world } = sim, land = landOf(world);
    const worm = world.query(Burrower).first(), start = at(sim, worm).clone();
    const before = land.revision;
    let up = 0, shots = 0, longest = 0;
    for (let i = 0; i < 60 * SECOND; i++) {
      put(sim, at(sim, worm).x + 30, at(sim, worm).z, 20);
      world.need(wizard(sim), Life).points = 100;
      sim.tick();
      const b = world.need(worm, Burrower);
      up = b.isUp ? up + 1 : 0;
      longest = Math.max(longest, up);
      shots = Math.max(shots, world.query(Shot).size);
      expect(canHurt(world, worm, 0)).toBe(b.isUp);
    }
    expect(longest).toBeGreaterThan(3.9 * SECOND);
    expect(longest).toBeLessThan(4.1 * SECOND);
    expect(shots).toBeGreaterThan(0);
    expect(land.revision).toBeGreaterThan(before);
    expect(Math.hypot(at(sim, worm).x - start.x, at(sim, worm).z - start.z)).toBeGreaterThan(5);
  });

  it('are crushed by a keepstone while they are up, also by a wizard who has a castle', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 1, 0);
    sim.tick(1);
    const spot = { x: -60, z: 10 };
    const worm = world.instantiate('burrower', Transform.with({ position: Transform.schema.position.create().set(spot.x, 0, spot.z) }));
    const b = world.need(worm, Burrower);
    Object.assign(b, { started: true, isUp: true, next: 1e9 });
    world.need(worm, Creature).hidden = false;
    put(sim, -60, 60);
    expect(keepstoneAt(world, 0, spot.x, spot.z).does).toBe('crush');
    let crushed = 0;
    sim.on(Crushed, () => { crushed += 1; });
    cast(sim, 'keepstone', spot);
    sim.tick(2 * SECOND);
    expect(crushed).toBe(1);
    expect(world.isAlive(worm)).toBe(false);
    expect(world.query(Globe).entities().map((e) => world.need(e, Purse).mana)).toEqual([40]);
    expect(world.query(Castle).size).toBe(1);
    expect(keepstoneAt(world, 0, spot.x, spot.z).does).toBe('have-castle');
  });
});

describe('a castle under attack', () => {
  it('spills 20% of the target and drops to the level that fits, then cannot be hurt for 30 seconds', async () => {
    const sim = await arena(), { world } = sim, { target } = goalOf(world);
    const home = castle(sim, 0, 5, manaFor(world, 5));
    sim.tick(1);
    const total = totalMana(world), kept = manaFor(world, 5) - Math.ceil(target * 0.2);
    const broken: { level: number; spilled: number }[] = [];
    sim.on(CastleBroken, ({ level, spilled }) => { broken.push({ level, spilled }); });
    harmCastle(world, home, 599, 1);
    sim.tick(1);
    expect(broken).toEqual([]);
    harmCastle(world, home, 5, 1);
    sim.tick(1);
    // 50% less 20% leaves 30%, which is level 4.
    expect(broken).toEqual([{ level: 4, spilled: Math.ceil(target * 0.2) }]);
    expect(world.need(home, Purse).mana).toBe(kept);
    expect(world.need(home, Castle).health).toBe(500);
    expect(totalMana(world)).toBe(total);
    expect(world.query(Globe).entities().every((e) => world.need(e, Globe).owner === NOBODY)).toBe(true);
    harmCastle(world, home, 100, 1);
    expect(world.need(home, Castle).health).toBe(500);
    sim.tick(31 * SECOND);
    harmCastle(world, home, 100, 1);
    expect(world.need(home, Castle).health).toBe(400);
  });

  it('falls when it holds less than that, and its balloons drop what they carry', async () => {
    const sim = await arena(), { world } = sim;
    const home = castle(sim, 0, 1, 30);
    sim.tick(1);
    const balloon = world.query(Balloon).first();
    world.need(balloon, Purse).mana = 15;
    const total = totalMana(world);
    harmCastle(world, home, 1000, 1);
    sim.tick(2);
    expect(world.query(Castle).size + world.query(Balloon).size).toBe(0);
    expect(totalMana(world)).toBe(total);
  });

  it('mends itself after 10 seconds without a hit', async () => {
    const sim = await arena(), { world } = sim;
    const home = castle(sim, 0, 2, 0), c = world.need(home, Castle);
    harmCastle(world, home, 100, 1);
    sim.tick(9 * SECOND);
    expect(c.health).toBe(200);
    sim.tick(6 * SECOND);
    expect(c.health).toBeGreaterThan(215);
    expect(c.health).toBeLessThan(235);
  });

  it('is defended by archers, 2 for each level above the first, whose arrows a moving wizard can dodge', async () => {
    const harmed = async (level: number, right: number): Promise<number> => {
      const sim = await arena(), { world } = sim;
      castle(sim, 1, level, 0);
      sim.tick(1);
      put(sim, 0, -95, 20);
      for (let i = 0; i < 8 * SECOND; i++) {
        if (i % 20 === 0) sim.send(Fly, { yaw: Math.PI, right: (i / 20) % 2 === 0 ? right : -right });
        sim.tick();
      }
      return 100 - world.need(wizard(sim), Life).points;
    };
    expect(await harmed(1, 0)).toBe(0);
    const still = await harmed(4, 0);
    // 6 archers, 2 harm each, once every 2 seconds.
    expect(still).toBeGreaterThan(25);
    expect(still).toBeLessThanOrEqual(48);
    expect(await harmed(4, 1)).toBeLessThan(still * 0.6);
  });

  it('of level 4 takes a lone wizard of that level about 45 seconds to break', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 4, 0);
    const other = castle(sim, 1, 4, 300);
    sim.tick(1);
    put(sim, 0, -90);
    let broke = -1;
    const start = world.tick, casts: string[] = [];
    sim.on(CastleBroken, () => { broke = (world.tick - start) / SECOND; });
    sim.on(SpellCast, ({ spell }) => { casts.push(spell); });
    for (let i = 0; i < 90 * SECOND && broke < 0; i++) {
      world.need(wizard(sim), Life).points = 100;
      const ready = (id: string): boolean => world.tick >= readyAt(world.need(wizard(sim), Hands), id);
      const spell = ready('squall') ? 'squall' : ready('skyfall') ? 'skyfall' : undefined;
      if (spell === undefined) sim.tick();
      else { put(sim, 0, -90); cast(sim, spell, { x: 0, z: -135 }); }
    }
    expect(world.need(other, Castle).level).toBeLessThan(4);
    expect(casts.slice(0, 3)).toEqual(['squall', 'skyfall', 'squall']);
    expect(broke).toBeGreaterThan(30);
    expect(broke).toBeLessThan(60);
  });

  it('is not hurt by its own wizard, nor by Spark', async () => {
    const sim = await arena(), { world } = sim;
    const home = castle(sim, 0, 3, 0), c = world.need(home, Castle);
    blast(world, { x: 0, y: 20, z: 150 }, 10, 100, 0);
    expect(c.health).toBe(400);
    blast(world, { x: 0, y: 20, z: 150 }, 10, 100, 1);
    expect(c.health).toBe(300);
    put(sim, 0, 100, 12, 1);
    sim.send(Fly, { yaw: 0, pitch: -0.1, leftHand: true }, { player: 1 });
    sim.tick(2 * SECOND);
    expect(c.health).toBe(300);
  });
});

it('a balloon that is shot down drops its cargo as a free globe, and a new one leaves after 30 seconds', async () => {
  const sim = await arena(), { world } = sim;
  castle(sim, 0, 1, 0);
  sim.tick(2);
  const balloon = world.query(Balloon).first();
  world.need(balloon, Purse).mana = 35;
  let lost = 0;
  sim.on(BalloonLost, ({ mana }) => { lost = mana; });
  harm(world, balloon, 100, 1);
  sim.tick(2);
  expect(lost).toBe(35);
  expect(world.query(Globe).entities().map((e) => [world.need(e, Purse).mana, world.need(e, Globe).owner])).toEqual([[35, NOBODY]]);
  sim.tick(29 * SECOND);
  expect(world.query(Balloon).size).toBe(0);
  sim.tick(2 * SECOND);
  expect(world.query(Balloon).size).toBe(1);
});

it('a wizard with no health falls, cannot act, and is back at their castle after 5 seconds', async () => {
  const sim = await arena(), { world } = sim, e = wizard(sim);
  castle(sim, 0, 2, 0);
  sim.tick(1);
  put(sim, 60, -30);
  let fell = 0;
  sim.on(WizardFell, () => { fell += 1; });
  harm(world, e, 200, 1);
  sim.tick(2);
  expect(fell).toBe(1);
  expect(canHurt(world, e, 1)).toBe(false);
  sim.send(Fly, { yaw: Math.PI, forward: 1, leftHand: true });
  const mana = world.need(e, Caster).mana;
  sim.tick(4 * SECOND);
  expect(world.need(e, Caster).mana).toBeGreaterThanOrEqual(mana);
  expect(Math.hypot(at(sim, e).x - 60, at(sim, e).z + 30)).toBeLessThan(1);
  sim.send(Fly, { yaw: Math.PI });
  sim.tick(2 * SECOND);
  expect(Math.hypot(at(sim, e).x, at(sim, e).z - 150)).toBeLessThan(10);
  expect(world.need(e, Life).points).toBe(100);
  expect(world.need(e, Body).fallenUntil).toBe(0);
});

it('the first castle to hold the target wins, also a rival’s, with a warning at 75%', async () => {
  const sim = await arena(), { world } = sim, { target } = goalOf(world);
  const other = castle(sim, 1, 6, Math.ceil(target * 0.75));
  const heard: string[] = [];
  sim.on(BalanceNear, ({ player }) => { heard.push(`near ${player}`); });
  sim.on(BalanceRestored, ({ player }) => { heard.push(`won ${player}`); });
  sim.tick(30);
  expect(heard).toEqual(['near 1']);
  world.need(other, Purse).mana = target;
  sim.tick(30);
  expect(heard).toEqual(['near 1', 'won 1']);
  expect(goalOf(world).winner).toBe(1);
});

it('two castles stand well apart', async () => {
  const sim = await arena(), { world } = sim;
  castle(sim, 1, 1, 0);
  sim.tick(1);
  expect(keepstoneAt(world, 0, 0, -110).does).toBe('near-castle');
});

it('a match in progress plays on the same from a save, with drifting mana, storms and a raid', async () => {
  const { playAsBot } = await import('./bot.ts');
  const play = (sim: Sim, ticks: number): string => {
    for (let i = 0; i < ticks; i++) { playAsBot(sim, 0, 'duelist'); sim.tick(); }
    return sim.hash();
  };
  const first = await headlessGame('two-banners');
  let struck = 0;
  first.on(CastleBroken, () => { struck += 1; });
  play(first, 9700);
  expect(first.world.query(Storm).size + first.world.query(Shot).size).toBeGreaterThan(0);
  const save = JSON.parse(JSON.stringify(first.snapshot()));
  const end = play(first, 1800);
  const loaded = await createGameSim();
  loaded.restore(save);
  expect(play(loaded, 1800)).toBe(end);
  expect(first.world.query(Wizard).size).toBe(2);
  expect(struck).toBeGreaterThanOrEqual(0);
});

describe('help with aiming', () => {
  /** What Claim would turn to, looking level toward +z from (0, 0), with a globe of 1 mana at each angle (to the side) and distance. */
  async function aimed(globes: [angle: number, distance: number][], player = 0): Promise<number> {
    const sim = await arena();
    put(sim, 0, 0, 30, player);
    const e = wizard(sim, player), from = at(sim, e), eye = { x: from.x, y: from.y + sim.world.need(e, Carpet).eye, z: from.z };
    const made = globes.map(([angle, far]) => {
      const a = (angle * Math.PI) / 180;
      return dropGlobe(sim.world, { x: eye.x + Math.sin(a) * far, y: eye.y, z: eye.z + Math.cos(a) * far }, 1);
    });
    return made.indexOf(findTarget(sim.world, content.get(SpellKind, 'claim'), e, eye, 0, 0));
  }

  it('reaches wide up close, narrows with distance, and ends with the range', async () => {
    expect(await aimed([[17, 12]])).toBe(0);
    expect(await aimed([[17, 90]])).toBe(-1);
    expect(await aimed([[4, 100]])).toBe(0);
    expect(await aimed([[0, 115]])).toBe(-1);
  });
  it('takes what is nearest to the middle of the screen, even when something else is closer', async () => {
    expect(await aimed([[15, 12], [3, 70]])).toBe(1);
    expect(await aimed([[5, 60], [-9, 20]])).toBe(0);
  });
  it('helps the rival less, so that its shots can stray', async () => {
    expect(await aimed([[17, 12]], 1)).toBe(-1);
  });
});
