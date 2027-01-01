// The loop of the game, played in Node: hunt, claim, build, bank, grow and win (docs/PLAN.md, phase 2).

import { describe, expect, it } from 'vitest';
import { type DataOf, type Sim, Transform } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { createGameSim, headlessGame } from './headless.ts';
import { Balloon, Banked } from './sim/balloons.ts';
import { Castle, CastleRaised, castleOf, groundOf, keepstoneAt, manaFor, mostFor } from './sim/castle.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { Goal, goalOf } from './sim/goal.ts';
import { landOf } from './sim/land.ts';
import { Claimed, dropGlobe, Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { shapeLand } from './sim/shaping.ts';
import { Fish, Shoal } from './sim/shoal.ts';
import { Choose, Hands, SpellCast, SpellKind } from './sim/spells.ts';
import { atHome, Caster, mostMana, Refused, Wizard } from './sim/wizard.ts';

const MINUTE = 60 * content.game.tickRate;
/** Flat, dry ground on the first level. */
const FLAT = { x: 40, z: 200 };

const wizardOf = (sim: Sim): number => findByName(sim.world, 'player');
const eyeOf = (sim: Sim) => {
  const { position } = sim.world.need(wizardOf(sim), Transform);
  return { x: position.x, y: position.y + sim.world.need(wizardOf(sim), Carpet).eye, z: position.z };
};

/** Puts the wizard somewhere, still, so that a test can start in the middle. */
function put(sim: Sim, x: number, z: number, above = 12): void {
  const e = wizardOf(sim);
  sim.world.need(e, Transform).position.set(x, groundOf(sim.world).surfaceAt(x, z) + above, z);
  sim.world.need(e, Carpet).lift = above;
  sim.world.need(e, Carpet).velocity.set(0, 0, 0);
}

/** Looks at a point, with either button held. */
function lookAt(sim: Sim, to: { x: number; y: number; z: number }, over: Partial<DataOf<typeof Fly.schema>> = {}): void {
  const eye = eyeOf(sim);
  const flat = Math.hypot(to.x - eye.x, to.z - eye.z);
  sim.send(Fly, { yaw: Math.atan2(to.x - eye.x, to.z - eye.z), pitch: Math.atan2(to.y - eye.y, flat), ...over });
}

/** Builds a castle on the flat ground, as a player does. */
function build(sim: Sim): NonNullable<ReturnType<typeof castleOf>> {
  sim.tick(1);
  put(sim, FLAT.x, FLAT.z + 45);
  sim.send(Choose, { hand: 'right', spell: 'keepstone' });
  castKeepstone(sim, FLAT);
  return castleOf(sim.world, 0)!;
}
function castKeepstone(sim: Sim, at: { x: number; z: number }): void {
  lookAt(sim, { ...at, y: groundOf(sim.world).surfaceAt(at.x, at.z) }, { rightHand: true });
  sim.tick(1);
  sim.send(Fly, { yaw: Math.PI });
  sim.tick(60);
}
const globes = (sim: Sim) => sim.world.query(Globe).entities().map((e) => ({
  e, at: sim.world.need(e, Transform).position, mana: sim.world.need(e, Purse).mana, owner: sim.world.need(e, Globe).owner,
}));

describe('level 1', () => {
  it('is won by a scripted player in under 20 minutes, with the same mana on every tick', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    const total = totalMana(world);
    const seen = { levels: [] as number[], claimed: 0, banked: 0 };
    sim.on(CastleRaised, ({ level }) => { seen.levels.push(level); });
    sim.on(Claimed, ({ mana }) => { seen.claimed += mana; });
    sim.on(Banked, ({ mana }) => { seen.banked += mana; });
    while (goalOf(world).winner < 0 && world.tick < 20 * MINUTE) {
      playAsBot(sim);
      sim.tick();
      if (totalMana(world) !== total) throw new Error(`tick ${world.tick}: ${totalMana(world)} mana, not ${total}`);
    }
    const goal = goalOf(world);
    console.log(`won after ${(goal.wonAt / MINUTE).toFixed(1)} minutes; castle levels ${seen.levels.join(', ')}`);
    expect(goal.winner).toBe(0);
    expect(goal.wonAt).toBeLessThan(20 * MINUTE);
    expect(world.need(castleOf(world, 0)!.e, Purse).mana).toBe(seen.banked);
    expect(seen.banked).toBeGreaterThanOrEqual(goal.target);
    expect(seen.claimed).toBeGreaterThanOrEqual(seen.banked);
    expect(seen.levels).toEqual([1, 2, 3, 4, 5]);
  });

  it('repeats exactly, also from a save made on the way', async () => {
    const play = (sim: Sim, ticks: number): string => {
      for (let i = 0; i < ticks; i++) { playAsBot(sim); sim.tick(); }
      return sim.hash();
    };
    const first = await headlessGame('first-flight');
    play(first, 2 * MINUTE);
    const save = JSON.parse(JSON.stringify(first.snapshot()));
    const end = play(first, MINUTE);
    const again = await headlessGame('first-flight');
    expect(play(again, 3 * MINUTE)).toBe(end);
    const loaded = await createGameSim();
    loaded.restore(save);
    expect(play(loaded, MINUTE)).toBe(end);
  });

  it.each(['slack-water', 'two-banners'])('is followed by %s, which the scripted player also wins in under 20 minutes', async (level) => {
    const sim = await headlessGame(level);
    const { world } = sim, total = totalMana(world);
    while (goalOf(world).winner < 0 && world.tick < 20 * MINUTE) {
      playAsBot(sim);
      sim.tick();
      if (totalMana(world) !== total) throw new Error(`tick ${world.tick}: ${totalMana(world)} mana, not ${total}`);
    }
    console.log(`${level}: won after ${(goalOf(world).wonAt / MINUTE).toFixed(1)} minutes`);
    expect(goalOf(world).winner).toBe(0);
  });

  it('asks for at most 60% of its mana, as every level that has a goal must', async () => {
    for (const id of content.ids('level')) {
      const { world } = await headlessGame(id);
      if (world.query(Goal).size > 0) expect(goalOf(world).target / totalMana(world)).toBeLessThanOrEqual(0.6);
    }
  });

  it('can only be won by a castle that has grown, and has enough mana about for each castle level, as on every island', async () => {
    for (const id of content.ids('level')) {
      const { world } = await headlessGame(id);
      if (world.query(Goal).size === 0) continue;
      const { target } = goalOf(world);
      // Level 4 opens the first siege spell, so no castle below it may win.
      expect(mostFor(world, 3), id).toBeLessThan(target);
      expect(mostFor(world, 6), id).toBeGreaterThanOrEqual(target);
      for (let level = 1; mostFor(world, level) < target; level++) {
        const later = world.query(Shoal, Purse).entities().filter((e) => world.need(e, Shoal).castle > level).reduce((sum, e) => sum + world.need(e, Purse).mana, 0);
        expect(totalMana(world) - later, `${id}, castle level ${level}`).toBeGreaterThanOrEqual(1.25 * manaFor(world, level + 1));
      }
    }
  });

  it('keeps a tick under 2 ms on average', async () => {
    const sim = await headlessGame('first-flight');
    for (let i = 0; i < MINUTE; i++) { playAsBot(sim); sim.tick(); }
    const start = performance.now();
    sim.tick(MINUTE);
    const mean = (performance.now() - start) / MINUTE;
    console.log(`a tick of the loop: ${mean.toFixed(3)} ms`);
    expect(mean).toBeLessThan(2);
  });
});

describe('spells', () => {
  it('Spark kills a fish, whose mana falls as a globe that nobody owns', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    sim.tick(1);
    const fish = world.query(Fish).first();
    const { position } = world.need(fish, Transform);
    put(sim, position.x, position.z + 40);
    const before = globes(sim).length, mana = world.need(wizardOf(sim), Caster).mana;
    lookAt(sim, position, { leftHand: true });
    sim.tick(1);
    expect(world.need(wizardOf(sim), Caster).mana).toBeCloseTo(mana - content.get(SpellKind, 'spark').cost + 2 / 30, 5);
    sim.send(Fly, { yaw: Math.PI });
    sim.tick(30);
    expect(world.query(Fish).size).toBe(15);
    expect(globes(sim).length).toBe(before + 1);
    const dropped = globes(sim).at(-1)!;
    expect(dropped).toMatchObject({ mana: 10, owner: NOBODY });
    sim.tick(60);
    expect(dropped.at.y).toBeCloseTo(groundOf(world).surfaceAt(dropped.at.x, dropped.at.z) + 0.25 * Math.sqrt(10), 5);
  });

  it('Claim makes a globe its own, and leaves it alone after that', async () => {
    const sim = await headlessGame('first-flight');
    sim.tick(30);
    const { e, at } = globes(sim)[0]!;
    put(sim, at.x, at.z + 40);
    let claims = 0;
    sim.on(Claimed, () => { claims += 1; });
    lookAt(sim, at, { rightHand: true });
    sim.tick(60);
    expect(sim.world.need(e, Globe).owner).toBe(0);
    expect(claims).toBeGreaterThan(0);
    const after = globes(sim).filter((g) => g.owner === 0).length;
    expect(claims).toBe(after);
  });

  it('needs mana to cast, and says so', async () => {
    const sim = await headlessGame('first-flight');
    const why: string[] = [];
    sim.on(Refused, (r) => { why.push(r.why); });
    sim.world.need(wizardOf(sim), Caster).mana = 0.5;
    sim.send(Fly, { yaw: Math.PI, leftHand: true });
    sim.tick(2);
    expect(why).toEqual(['no-mana']);
    expect(sim.world.need(wizardOf(sim), Caster).mana).toBeGreaterThan(0.5);
  });

  it('Spark and Claim fire six times a second while the button is held', async () => {
    for (const hand of ['leftHand', 'rightHand']) {
      const sim = await headlessGame('first-flight');
      let shots = 0;
      sim.on(SpellCast, () => { shots += 1; });
      sim.send(Fly, { yaw: Math.PI, [hand]: true });
      sim.tick(30);
      expect(shots).toBe(6);
    }
  });

  it('waits as long as each spell says, whichever hand casts it', async () => {
    const sim = await headlessGame('first-flight');
    const caster = sim.world.need(wizardOf(sim), Caster);
    sim.send(Fly, { yaw: 0, pitch: 0.8, leftHand: true });
    sim.tick(27);
    // Six in 27 ticks, five ticks apart, while 2 a second came back.
    expect(caster.mana).toBeCloseTo(100 - 6 + (27 * 2) / 30, 5);
  });

  it('changes hands: a spell from the other hand swaps, and one the wizard does not know is refused', async () => {
    const sim = await headlessGame('first-flight');
    const hands = sim.world.need(wizardOf(sim), Hands);
    sim.send(Choose, { hand: 'right', spell: 'keepstone' });
    sim.tick(1);
    expect([hands.left, hands.right]).toEqual(['spark', 'keepstone']);
    sim.send(Choose, { hand: 'left', spell: 'keepstone' });
    sim.tick(1);
    expect([hands.left, hands.right]).toEqual(['keepstone', 'spark']);
    sim.send(Choose, { hand: 'left', spell: 'dig' });
    sim.tick(1);
    expect(hands.left).toBe('keepstone');
  });
});

describe('the castle', () => {
  it('levels its square, and no spell moves that ground', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim, land = landOf(world);
    const { at, castle } = build(sim);
    expect(castle.level).toBe(1);
    const survey = land.survey({ x: at.x, z: at.z, half: 12 });
    expect(survey.lowest).toBe(survey.highest);
    expect(survey.highest).toBe(at.y);
    shapeLand(world, wizardOf(sim), 'dig', { x: at.x + 14, z: at.z }, 0);
    expect(land.groundAt(at.x + 20, at.z)).toBeLessThan(at.y - 1);
    expect(land.survey({ x: at.x, z: at.z, half: 12 })).toEqual(survey);
  });

  /** Casts Keepstone at a place, and returns the castle and the land round it before. */
  async function buildAt(x: number, z: number) {
    const sim = await headlessGame('first-flight');
    const land = landOf(sim.world), before = land.survey({ x, z, half: 12 });
    sim.tick(1);
    put(sim, x, z + 45, 30);
    sim.send(Choose, { hand: 'right', spell: 'keepstone' });
    castKeepstone(sim, { x, z });
    const home = castleOf(sim.world, 0)!;
    expect(home).toBeDefined();
    return { sim, land, before, home, after: land.survey({ x: home.at.x, z: home.at.z, half: 12 }) };
  }
  /** The steepest step between two posts next to each other, in metres for each metre, within 60 m of a place. */
  function steepest(land: ReturnType<typeof landOf>, at: { x: number; z: number }): number {
    let most = 0;
    for (let x = at.x - 60; x < at.x + 60; x += land.step) {
      for (let z = at.z - 60; z < at.z + 60; z += land.step) {
        const y = land.groundAt(x, z);
        most = Math.max(most, Math.abs(land.groundAt(x + land.step, z) - y) / land.step, Math.abs(land.groundAt(x, z + land.step) - y) / land.step);
      }
    }
    return most;
  }

  it('levels a hillside, with banks and no cliffs', async () => {
    const probe = landOf((await headlessGame('first-flight')).world);
    let x = 0, rough = 0;
    for (let i = -160; i <= 160; i += 20) {
      const { lowest, highest, wet } = probe.survey({ x: i, z: 0, half: 12 });
      if (!wet && highest - lowest > rough) { rough = highest - lowest; x = i; }
    }
    expect(rough).toBeGreaterThan(5);
    const { land, before, home, after } = await buildAt(x, 0);
    expect(after.lowest).toBe(after.highest);
    expect(home.at.y).toBe(after.highest);
    expect(after.highest).toBeGreaterThan(before.lowest);
    expect(after.highest).toBeLessThan(before.highest);
    expect(steepest(land, home.at)).toBeLessThan(1);
  });

  it('raises an island for itself in the sea, which stays dry, and draws in claimed mana from the water', async () => {
    const { sim, land, before, home, after } = await buildAt(0, 330);
    expect(before.wet).toBe(true);
    expect(after).toEqual({ lowest: 2, highest: 2, wet: false });
    expect(steepest(land, home.at)).toBeLessThan(1);
    expect(land.waterAt(home.at.x, home.at.z + 24)).toBe(true);
    const e = dropGlobe(sim.world, { x: home.at.x, y: 1, z: home.at.z + 30 }, 20);
    sim.world.need(e, Globe).owner = 0;
    let by = '';
    sim.on(Banked, (b) => { by = b.by; });
    // No balloon in the way: each waits for longer than the test takes.
    for (const b of sim.world.query(Balloon).entities()) sim.world.despawn(b);
    home.castle.waiting = [1e9];
    sim.tick(20 * content.game.tickRate);
    expect(by).toBe('castle');
    expect(land.survey({ x: home.at.x, z: home.at.z, half: 12 })).toEqual(after);
  });

  it('is refused at the edge of the map, costs nothing then, and there is only one for each wizard', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim, far = landOf(world).size / 2 - 30;
    expect(keepstoneAt(world, 0, 0, far).does).toBe('edge');
    const why: string[] = [];
    sim.on(Refused, (r) => { why.push(r.why); });
    put(sim, 0, far - 45, 30);
    sim.send(Choose, { hand: 'right', spell: 'keepstone' });
    castKeepstone(sim, { x: 0, z: far });
    expect(why).toEqual(['edge']);
    expect(world.need(wizardOf(sim), Caster).mana).toBe(100);
    build(sim);
    expect(keepstoneAt(world, 0, 40, 100).does).toBe('have-castle');
    expect(world.query(Castle).size).toBe(1);
  });

  it('gives the mana back when another castle takes the place before the keepstone lands', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    sim.tick(1);
    put(sim, FLAT.x, FLAT.z + 45);
    sim.send(Choose, { hand: 'right', spell: 'keepstone' });
    lookAt(sim, { ...FLAT, y: groundOf(world).surfaceAt(FLAT.x, FLAT.z) }, { rightHand: true });
    sim.tick(1);
    expect(world.need(wizardOf(sim), Caster).mana).toBeLessThan(61);
    sim.send(Fly, { yaw: Math.PI });
    world.instantiate('castle', Transform.with({ position: Transform.schema.position.create().set(FLAT.x + 60, 5, FLAT.z) }), Castle.with({ owner: 1 }));
    sim.tick(60);
    expect(castleOf(world, 0)).toBeUndefined();
    expect(world.need(wizardOf(sim), Caster).mana).toBe(100);
  });

  it('grows once it holds enough, and gives a balloon and more spell mana for each level', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    const home = build(sim);
    expect(keepstoneAt(world, 0, home.at.x, home.at.z).does).toBe('needs-mana');
    world.need(home.e, Purse).mana = manaFor(world, 2);
    sim.tick(200);
    castKeepstone(sim, FLAT);
    expect(home.castle.level).toBe(2);
    expect(world.query(Balloon).size).toBe(2);
    expect(mostMana(world, wizardOf(sim))).toBe(120);
  });

  it('refills its wizard faster when they are near', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    const { at } = build(sim);
    const caster = world.need(wizardOf(sim), Caster);
    const gain = (x: number, z: number): number => {
      put(sim, x, z);
      caster.mana = 0;
      sim.tick(30);
      return caster.mana;
    };
    expect(gain(at.x + 200, at.z)).toBeCloseTo(2, 5);
    expect(atHome(world, wizardOf(sim))).toBe(false);
    expect(gain(at.x, at.z)).toBeCloseTo(10, 5);
  });

  it('lifts carpets over it', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    const { at } = build(sim);
    put(sim, at.x, at.z + 80, 4);
    sim.send(Fly, { yaw: Math.PI, forward: 1 });
    const { position } = world.need(wizardOf(sim), Transform);
    let over = 0;
    for (let i = 0; i < 180; i++) {
      sim.tick();
      if (Math.abs(position.z - at.z) < 5) over = position.y - at.y;
    }
    expect(over).toBeGreaterThan(14);
    expect(position.z).toBeLessThan(at.z - 20);
  });
});

describe('balloons', () => {
  it('fill up from small globes, take 40 at a time from a large one, and leave free globes alone', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    const { at, e } = build(sim);
    const place = (dx: number, dz: number, mana: number, owner: number): void => {
      world.need(dropGlobe(world, { x: at.x + dx, y: 60, z: at.z + dz }, mana), Globe).owner = owner;
    };
    for (const g of globes(sim)) world.despawn(g.e);
    // Too far off for the castle to draw them in.
    place(0, 60, 90, 0);
    place(60, 0, 10, NOBODY);
    const loads: number[] = [];
    sim.on(Banked, ({ mana }) => { loads.push(mana); });
    sim.tick(2 * MINUTE);
    expect(loads).toEqual([40, 40, 10]);
    expect(world.need(e, Purse).mana).toBe(90);
    place(56, 0, 10, 0);
    place(58, 6, 10, 0);
    place(60, 12, 10, 0);
    sim.tick(MINUTE);
    expect(loads.at(-1)).toBe(30);
    expect(globes(sim).map((g) => g.owner)).toEqual([NOBODY]);
  });
});

describe('a full castle', () => {
  it('needs twice as much for each level, and holds a quarter more than its next level needs', async () => {
    const { world } = await headlessGame('first-flight'), { first } = goalOf(world);
    expect([1, 2, 3, 4, 5, 6].map((level) => manaFor(world, level) / first)).toEqual([0, 1, 2, 4, 8, 16]);
    for (let level = 1; level <= 6; level++) expect(mostFor(world, level)).toBe(Math.ceil(1.25 * manaFor(world, level + 1)));
  });

  it('takes in no more mana until it grows: balloons wait over it and globes wait at its walls', async () => {
    const sim = await headlessGame('first-flight'), { world } = sim;
    const { at, e, castle } = build(sim), most = mostFor(world, 1);
    for (const g of globes(sim)) world.despawn(g.e);
    world.need(e, Purse).mana = most - 15;
    for (const [dx, mana] of [[60, 30], [26, 20]] as const) world.need(dropGlobe(world, { x: at.x + dx, y: 60, z: at.z }, mana), Globe).owner = 0;
    const total = totalMana(world), waiting = (): number => world.need(world.query(Balloon).first(), Purse).mana + globes(sim).reduce((sum, g) => sum + g.mana, 0);
    sim.tick(MINUTE);
    expect(world.need(e, Purse).mana).toBe(most);
    expect(waiting()).toBe(35);
    expect(world.need(world.query(Balloon).first(), Purse).mana).toBe(30);
    castKeepstone(sim, FLAT);
    sim.tick(MINUTE / 2);
    expect(castle.level).toBe(2);
    expect(world.need(e, Purse).mana).toBe(most + 35);
    expect(totalMana(world)).toBe(total);
  });
});

describe('the glimmer shoal', () => {
  it('comes once a castle has grown to the level that it waits for, and holds its mana until then', async () => {
    const sim = await headlessGame('first-flight'), { world } = sim, { castle } = build(sim), total = totalMana(world);
    const hidden = (): number => world.query(Shoal).entities().filter((e) => !world.need(e, Shoal).released).length;
    const before = hidden(), second = world.query(Shoal).entities().filter((e) => world.need(e, Shoal).castle === 2).length;
    expect(second).toBeGreaterThan(0);
    castle.level = 2;
    sim.tick(2);
    expect(hidden()).toBe(before - second);
    expect(totalMana(world)).toBe(total);
  });

  it('scatters when a shot lands near it, then gathers again', async () => {
    const sim = await headlessGame('first-flight');
    const { world } = sim;
    sim.tick(90);
    const shoal = world.query(Shoal).first();
    const middle = world.need(shoal, Transform).position;
    const spread = (): number => {
      const far = world.query(Fish).entities().filter((e) => world.need(e, Fish).shoal === shoal)
        .map((e) => world.need(e, Transform).position).map((p) => Math.hypot(p.x - middle.x, p.z - middle.z));
      return far.reduce((a, b) => a + b, 0) / far.length;
    };
    const calm = spread();
    put(sim, middle.x, middle.z + 45);
    lookAt(sim, middle, { leftHand: true });
    sim.tick(1);
    sim.send(Fly, { yaw: Math.PI });
    sim.tick(75);
    expect(spread()).toBeGreaterThan(calm * 2);
    put(sim, 0, 400);
    sim.tick(450);
    expect(spread()).toBeLessThan(calm * 1.6);
  });

  it('keeps away from a wizard, and a ridge in its way holds it', async () => {
    /** How far a shoal gets in 8 seconds from a wizard who follows it, over level land with a ridge across it or without. */
    const flight = async (ridge: boolean): Promise<number> => {
      const sim = await headlessGame('empty-island');
      const { world } = sim, land = landOf(world);
      land.shape({ ax: 0, az: 0, bx: 0, bz: 0, radius: 320, flat: 0.9, change: 200, lowest: -12, highest: 80 });
      if (ridge) land.shape({ ax: -150, az: -40, bx: 150, bz: -40, radius: 16, flat: 0.5, change: 30, lowest: -12, highest: 120 });
      const shoal = world.instantiate('glimmer-shoal', Transform.with({}));
      sim.tick(1);
      const at = world.need(shoal, Transform).position;
      for (let i = 0; i < 240; i++) {
        put(sim, at.x, at.z + 20);
        sim.tick();
      }
      return -at.z;
    };
    expect(await flight(false)).toBeGreaterThan(70);
    expect(await flight(true)).toBeLessThan(40);
  });
});

it('only a player’s own commands move their wizard and choose their spells', async () => {
  const sim = await headlessGame('first-flight');
  sim.send(Choose, { hand: 'right', spell: 'keepstone' }, { player: 1 });
  sim.send(Fly, { yaw: Math.PI, leftHand: true }, { player: 1 });
  sim.tick(5);
  const e = sim.world.query(Wizard).first();
  expect(sim.world.need(e, Hands).right).toBe('claim');
  expect(sim.world.need(e, Caster).mana).toBe(100);
  expect(sim.world.query(Fish).size).toBe(16);
});
