// The spells of phase 4 in Node: what each does, and its weakness. And no wizard breaks a castle of their own level in under 30 seconds.

import { describe, expect, it } from 'vitest';
import { type Sim, Transform } from 'display-engine/core';
import { arena, at, cast, castle, put, SECOND, SPELLS, wizard } from './arena.ts';
import { content } from './content.gen.ts';
import { findTarget, Mirrored } from './sim/bolts.ts';
import { Castle, castleOf, groundOf, siteAt, levelRecord } from './sim/castle.ts';
import { Grappled } from './sim/duel.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { Life } from './sim/harm.ts';
import { landOf } from './sim/land.ts';
import { dropGlobe, Globe, NOBODY, Purse, totalMana } from './sim/mana.ts';
import { shapeLand } from './sim/shaping.ts';
import { fireShot, Shot } from './sim/shots.ts';
import { CastleBroken } from './sim/siege.ts';
import { Choose, costOf, Hands, readyAt, SpellCast, SpellKind } from './sim/spells.ts';
import { Soldier } from './sim/undead.ts';
import { Body, Caster, isHeld, isUnseen, Refused } from './sim/wizard.ts';

const spell = (id: string) => content.get(SpellKind, id);
const life = (sim: Sim, player: number) => sim.world.need(wizard(sim, player), Life);
const manaOf = (sim: Sim, player: number) => sim.world.need(wizard(sim, player), Caster);
const apart = (sim: Sim): number => Math.hypot(at(sim, wizard(sim)).x - at(sim, wizard(sim, 1)).x, at(sim, wizard(sim)).z - at(sim, wizard(sim, 1)).z);

/** Two wizards high in the air, `far` metres apart, with the player's castle at a level. */
async function duel(level: number, far: number): Promise<Sim> {
  const sim = await arena();
  castle(sim, 0, level, 0, -250, 400);
  sim.tick(1);
  put(sim, 0, 60, 50);
  put(sim, 0, 60 - far, 50, 1);
  const { x, y, z } = at(sim, wizard(sim));
  at(sim, wizard(sim, 1)).y = y;
  sim.world.need(wizard(sim, 1), Carpet).lift = y - groundOf(sim.world).surfaceAt(x, z - far);
  return sim;
}
/** Casts a spell of the player's at the rival. */
const castAt = (sim: Sim, id: string, player = 0): void => cast(sim, id, at(sim, wizard(sim, 1 - player)), {}, player);
const refusals = (sim: Sim): string[] => {
  const why: string[] = [];
  sim.on(Refused, (r) => { why.push(`${r.spell} ${r.why}`); });
  return why;
};

describe('Arc', () => {
  it('hits at once, and only within its short range', async () => {
    const near = await duel(2, 40);
    castAt(near, 'arc');
    expect(life(near, 1).points).toBe(100 - spell('arc').harm);
    const far = await duel(2, 60);
    castAt(far, 'arc');
    far.tick(SECOND);
    expect(life(far, 1).points).toBe(100);
  });
  it('is stopped by a ridge', async () => {
    const sim = await duel(2, 40);
    put(sim, 0, 60, 3);
    put(sim, 0, 20, 3, 1);
    for (let i = 0; i < 3; i++) shapeLand(sim.world, 0, 'upheave', { x: 0, z: 40 }, Math.PI);
    castAt(sim, 'arc');
    expect(life(sim, 1).points).toBe(100);
  });
});

describe('Gather', () => {
  it('pulls free globes and its own within 60 m into one, which is free, and one Claim takes it all', async () => {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, 3, 0, -250, 400);
    put(sim, 0, 20);
    const drop = (x: number, z: number, owner: number) => {
      const g = dropGlobe(world, { x, y: groundOf(world).surfaceAt(x, z) + 1, z }, 10);
      world.need(g, Globe).owner = owner;
    };
    for (const [x, z, owner] of [[20, 20, NOBODY], [-30, 0, 0], [10, 65, NOBODY], [0, 95, NOBODY], [15, 10, 1]] as const) drop(x, z, owner);
    const total = totalMana(world);
    cast(sim, 'gather');
    sim.tick(2 * SECOND);
    const left = () => world.query(Globe, Purse).entities().map((g) => [world.need(g, Purse).mana, world.need(g, Globe).owner]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
    expect(left()).toEqual([[10, NOBODY], [10, 1], [30, NOBODY]]);
    expect(totalMana(world)).toBe(total);
    // The weakness: a rival can take it with one hit.
    const heap = world.query(Globe, Purse).entities().find((g) => world.need(g, Purse).mana === 30)!;
    put(sim, 0, 50, 12, 1);
    cast(sim, 'claim', at(sim, heap), {}, 1);
    sim.tick(SECOND);
    expect(world.need(heap, Globe).owner).toBe(1);
  });
  it('leaves a heap of its own globes its own, and costs nothing when no mana is near', async () => {
    const sim = await arena(), { world } = sim, why = refusals(sim);
    castle(sim, 0, 3, 0, -250, 400);
    put(sim, 0, 20);
    sim.tick(1);
    const mana = manaOf(sim, 0).mana;
    cast(sim, 'gather');
    expect(why).toEqual(['gather nothing-near']);
    expect(manaOf(sim, 0).mana).toBeGreaterThanOrEqual(mana);
    for (const x of [-20, 20]) world.need(dropGlobe(world, { x, y: 30, z: 20 }, 5), Globe).owner = 0;
    sim.tick(SECOND);
    cast(sim, 'gather');
    sim.tick(SECOND);
    expect(world.query(Globe).entities().map((g) => [world.need(g, Purse).mana, world.need(g, Globe).owner])).toEqual([[10, 0]]);
  });
});

describe('Homeward', () => {
  it('takes the wizard to their castle after a second', async () => {
    const sim = await duel(3, 40);
    cast(sim, 'homeward');
    sim.tick(SECOND - 2);
    expect(at(sim, wizard(sim)).x).toBeCloseTo(0, 0);
    sim.tick(3);
    const home = castleOf(sim.world, 0)!.at;
    expect(Math.hypot(at(sim, wizard(sim)).x - home.x, at(sim, wizard(sim)).z - home.z)).toBeLessThan(1);
  });
  it('is blocked by a grapple, before it is cast and after, and needs a castle', async () => {
    const sim = await duel(4, 40), why = refusals(sim);
    castle(sim, 1, 4, 0, 250, -400);
    sim.tick(1);
    cast(sim, 'homeward');
    castAt(sim, 'grapple', 1);
    sim.tick(2 * SECOND);
    expect(at(sim, wizard(sim)).x).toBeCloseTo(0, 0);
    sim.world.need(wizard(sim), Hands).ready = [];
    cast(sim, 'homeward');
    expect(why).toEqual(['homeward held', 'homeward held']);
    const lost = await duel(3, 40), none = refusals(lost);
    lost.world.despawn(castleOf(lost.world, 0)!.e);
    Object.assign(manaOf(lost, 0), { keptLevel: 3, keptUntil: 1e9 });
    cast(lost, 'homeward');
    expect(none).toEqual(['homeward no-castle']);
  });
});

describe('Cloak and Lookout', () => {
  it('Cloak hides a wizard from others’ aim and from archers for 20 seconds, and any spell ends it', async () => {
    const seen = (sim: Sim): number => {
      const { x, y, z } = at(sim, wizard(sim, 1)), to = at(sim, wizard(sim)), eye = { x, y: y + 2.4, z };
      return findTarget(sim.world, spell('spark'), wizard(sim, 1), eye, Math.atan2(to.x - x, to.z - z), Math.atan2(to.y - eye.y, Math.hypot(to.x - x, to.z - z)));
    };
    const sim = await duel(3, 40);
    expect(seen(sim)).toBe(wizard(sim));
    cast(sim, 'cloak');
    expect(seen(sim)).toBe(0);
    sim.tick(19 * SECOND);
    expect(seen(sim)).toBe(0);
    sim.tick(2 * SECOND);
    expect(seen(sim)).toBe(wizard(sim));
    sim.tick(20 * SECOND);
    cast(sim, 'cloak');
    expect(seen(sim)).toBe(0);
    cast(sim, 'spark');
    expect(seen(sim)).toBe(wizard(sim));

    const arrows = async (cloaked: boolean): Promise<number> => {
      const s = await arena();
      castle(s, 0, 3, 0, -250, 400);
      castle(s, 1, 4, 0);
      s.tick(1);
      put(s, 0, -95, 20);
      if (cloaked) cast(s, 'cloak');
      s.tick(6 * SECOND);
      return 100 - life(s, 0).points;
    };
    expect(await arrows(false)).toBeGreaterThan(10);
    expect(await arrows(true)).toBe(0);
  });

  it('Lookout sees through a cloak for 30 seconds, for the one who cast it', async () => {
    const sim = await duel(3, 40), { world } = sim;
    castle(sim, 1, 3, 0, 250, -400);
    sim.tick(1);
    cast(sim, 'cloak');
    expect(isUnseen(world, wizard(sim), 1)).toBe(true);
    cast(sim, 'lookout', undefined, {}, 1);
    expect(isUnseen(world, wizard(sim), 1)).toBe(false);
    expect(isUnseen(world, wizard(sim), NOBODY)).toBe(true);
    sim.tick(31 * SECOND);
    expect(world.tick).toBeGreaterThan(world.need(wizard(sim, 1), Body).lookUntil);
  });
});

describe('Grapple', () => {
  it('drags a rival wizard who flies away for 5 seconds, through a ward, and Tailwind breaks it', async () => {
    const dragged = async (help?: 'ward' | 'tailwind'): Promise<{ apart: number; held: boolean }> => {
      const sim = await duel(4, 55);
      castle(sim, 1, 4, 0, 250, -400);
      sim.tick(1);
      if (help === 'ward') cast(sim, 'ward', undefined, {}, 1);
      let caught = 0;
      sim.on(Grappled, () => { caught += 1; });
      castAt(sim, 'grapple');
      expect(caught).toBe(1);
      sim.send(Fly, { yaw: Math.PI, forward: 1 }, { player: 1 });
      sim.tick(SECOND);
      if (help === 'tailwind') cast(sim, 'tailwind', undefined, { forward: 1 }, 1);
      sim.tick(2 * SECOND);
      const held = isHeld(sim.world, wizard(sim, 1));
      const far = apart(sim);
      sim.tick(3 * SECOND);
      expect(isHeld(sim.world, wizard(sim, 1))).toBe(false);
      return { apart: far, held };
    };
    const plain = await dragged();
    expect(plain.apart).toBeLessThan(50);
    expect(plain.held).toBe(true);
    expect((await dragged('ward')).apart).toBeLessThan(50);
    const free = await dragged('tailwind');
    expect(free.held).toBe(false);
    expect(free.apart).toBeGreaterThan(90);
  });
  it('costs nothing with no rival under the aim', async () => {
    const sim = await duel(4, 90), why = refusals(sim);
    castAt(sim, 'grapple');
    expect(why).toEqual(['grapple no-rival']);
  });
});

describe('Siphon', () => {
  it('moves up to 40 personal mana, through a ward, and only within 60 m', async () => {
    const sim = await duel(4, 50);
    castle(sim, 1, 4, 0, 250, -400);
    sim.tick(1);
    cast(sim, 'ward', undefined, {}, 1);
    manaOf(sim, 0).mana = 50;
    manaOf(sim, 1).mana = 90;
    castAt(sim, 'siphon');
    expect(manaOf(sim, 1).mana).toBeCloseTo(50, 0);
    expect(manaOf(sim, 0).mana).toBeCloseTo(50 - 10 + 40, 0);
    const poor = await duel(4, 50);
    manaOf(poor, 0).mana = 50;
    manaOf(poor, 1).mana = 5;
    castAt(poor, 'siphon');
    expect(manaOf(poor, 0).mana).toBeCloseTo(45, 0);
    const far = await duel(4, 66), why = refusals(far);
    castAt(far, 'siphon');
    expect(why).toEqual(['siphon no-rival']);
  });
});

describe('Mirror', () => {
  it('turns sparks, arrows and lightning back for 3 seconds', async () => {
    const sim = await duel(5, 40), { world } = sim;
    castle(sim, 1, 5, 0, 250, -400);
    sim.tick(1);
    let turned = 0;
    sim.on(Mirrored, () => { turned += 1; });
    cast(sim, 'mirror');
    castAt(sim, 'spark', 1);
    sim.tick(SECOND);
    expect(turned).toBe(1);
    expect([life(sim, 0).points, life(sim, 1).points]).toEqual([100, 100 - spell('spark').harm]);
    castAt(sim, 'arc', 1);
    expect([life(sim, 0).points, life(sim, 1).points]).toEqual([100, 100 - spell('spark').harm - spell('arc').harm]);
    const p = at(sim, wizard(sim, 1));
    fireShot(world, 'arrow', 1, wizard(sim, 1), { x: p.x, y: p.y, z: p.z + 10 }, wizard(sim));
    sim.tick(20);
    expect(turned).toBe(2);
    expect(world.query(Shot).entities().every((s) => world.need(s, Shot).owner === 0)).toBe(true);
    sim.tick(2 * SECOND);
    castAt(sim, 'spark', 1);
    sim.tick(SECOND);
    expect(life(sim, 0).points).toBe(100 - spell('spark').harm);
  });
  it('leaves the wizard unable to cast while it is up', async () => {
    const sim = await duel(5, 40), why = refusals(sim), casts: string[] = [];
    sim.on(SpellCast, (c) => { casts.push(c.spell); });
    cast(sim, 'mirror');
    castAt(sim, 'spark');
    expect(why).toEqual(['spark mirror-up']);
    sim.tick(3 * SECOND);
    castAt(sim, 'spark');
    expect(casts).toEqual(['mirror', 'spark']);
  });
});

describe('Firemount', () => {
  it('warns for 3 seconds, then raises a cone that throws burning rocks for 10', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    castle(sim, 0, 5, 0, -250, 400);
    sim.tick(1);
    put(sim, 60, 60);
    put(sim, 72, -8, 5, 1);
    const spot = { x: 60, z: 5 }, before = land.groundAt(spot.x, spot.z);
    cast(sim, 'firemount', spot);
    sim.tick(2.8 * SECOND);
    expect(land.groundAt(spot.x, spot.z)).toBe(before);
    expect(world.query(Shot).size).toBe(0);
    let rocks = 0, least = 100;
    for (let i = 0; i < 12 * SECOND; i++) {
      sim.tick();
      rocks = Math.max(rocks, world.query(Shot).size);
      least = Math.min(least, life(sim, 1).points);
    }
    expect(rocks).toBeGreaterThan(2);
    // The weakness: the cone stays, as cover for anyone.
    expect(land.groundAt(spot.x, spot.z) - before).toBeGreaterThan(18);
    expect(least).toBeLessThan(100);
    expect(life(sim, 0).points).toBe(100);
    sim.tick(4 * SECOND);
    expect(world.query(Shot).size).toBe(0);
  });
  it('erupts inside a rival castle for up to 300 harm, leaves its ground as it is, and takes one level at most', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    castle(sim, 0, 5, 0, -250, 400);
    const other = castle(sim, 1, 5, 500), ground = land.groundAt(0, -150);
    sim.tick(1);
    put(sim, 0, -85, 20);
    cast(sim, 'firemount', { x: 0, z: -138 });
    sim.tick(12 * SECOND);
    expect(world.need(other, Castle).health).toBeGreaterThan(299);
    sim.tick(1.5 * SECOND);
    expect(world.need(other, Castle).health).toBeCloseTo(300, 5);
    expect(land.groundAt(0, -150)).toBe(ground);
    const weak = await arena();
    castle(weak, 0, 5, 0, -250, 400);
    const small = castle(weak, 1, 5, 500);
    weak.world.need(small, Castle).health = 60;
    let broke = 0;
    weak.on(CastleBroken, () => { broke += 1; });
    weak.tick(1);
    put(weak, 0, -85, 20);
    cast(weak, 'firemount', { x: 0, z: -138 });
    weak.tick(14 * SECOND);
    expect(broke).toBe(1);
  });
  it('raises its cone where a castle stood once that castle has fallen', async () => {
    const sim = await arena(), { world } = sim, land = landOf(world);
    castle(sim, 0, 5, 0, -250, 400);
    world.need(castle(sim, 1, 1, 0), Castle).health = 60;
    const before = land.groundAt(0, -150);
    sim.tick(1);
    put(sim, 0, -85, 20);
    cast(sim, 'firemount', { x: 0, z: -145 });
    sim.tick(4.5 * SECOND);
    expect(land.groundAt(0, -150)).toBe(before);
    sim.tick(4 * SECOND);
    expect(castleOf(world, 1)).toBeUndefined();
    expect(land.groundAt(0, -150) - before).toBeGreaterThan(18);
  });
  it('is refused on the wizard’s own castle, and costs a quarter less at level 6, as Squall does', async () => {
    const sim = await arena(), why = refusals(sim);
    const home = castle(sim, 0, 5, 0);
    sim.tick(1);
    put(sim, 0, 100, 20);
    cast(sim, 'firemount', { x: 0, z: 138 });
    expect(why).toEqual(['firemount own-castle']);
    const cost = (): number[] => ['firemount', 'squall', 'skyfall'].map((id) => costOf(sim.world, wizard(sim), spell(id)));
    expect(cost()).toEqual([100, 50, 40]);
    sim.world.need(home, Castle).level = 6;
    expect(cost()).toEqual([75, 37.5, 40]);
  });
});

it('Spark fires ten times a second from castle level 4, and six below it', async () => {
  const shots = async (level: number): Promise<number> => {
    const sim = await arena();
    castle(sim, 0, level, 0);
    sim.send(Choose, { hand: 'left', spell: 'spark' });
    sim.tick(1);
    let n = 0;
    sim.on(SpellCast, () => { n += 1; });
    sim.send(Fly, { yaw: Math.PI, leftHand: true });
    sim.tick(SECOND);
    return n;
  };
  expect([await shots(3), await shots(4)]).toEqual([6, 10]);
});

describe('a lone wizard with full mana, who fires Spark and land spells at the walls between siege spells', () => {
  const SIEGE = ['firemount', 'squall', 'skyfall'];
  const orders = SIEGE.flatMap((a) => SIEGE.filter((b) => b !== a).map((b) => [a, b, SIEGE.find((c) => c !== a && c !== b)!]));

  type Place = { x: number; z: number };
  const LEVEL: Place = { x: 0, z: -150 };

  /** The steepest hillside of the arena, and the deepest water, where a castle can stand. */
  async function places(): Promise<{ hill: Place; sea: Place }> {
    const { world } = await arena(), land = landOf(world);
    let hill = LEVEL, sea = LEVEL, rough = 0, deep = 0;
    for (let x = -340; x <= 340; x += 20) {
      for (let z = -340; z <= 340; z += 20) {
        const { square, wrong } = siteAt(world, land, x, z), { lowest, highest, wet } = land.survey(square);
        if (wrong !== undefined || Math.hypot(x + 250, z - 400) < 200) continue;
        if (!wet && highest - lowest > rough) { rough = highest - lowest; hill = { x: square.x, z: square.z }; }
        if (highest < deep) { deep = highest; sea = { x: square.x, z: square.z }; }
      }
    }
    expect(rough).toBeGreaterThan(8);
    expect(deep).toBeLessThan(-2);
    return { hill, sea };
  }

  /** The land spells cast between siege spells, which share Spark's mana. */
  const LANDS = [[], ['furrow', 'upheave']];
  /** Personal mana below which Spark and the land spells are not cast: none kept back, and enough for each siege spell. */
  const KEEPS = [0, 50, 75, 100];

  /**
   * Seconds until the castle breaks, casting the first ready spell of an order, or 60 when it stands that long. `keep` is the mana that Spark and the land spells leave.
   * `side` is 1 or -1 along z.
   */
  async function siege(level: number, order: string[], keep: number, beside = false, place = LEVEL, side = 1, soldiers = 0, lands: string[] = ['furrow', 'upheave']): Promise<number> {
    const sim = await arena(), { world } = sim;
    castle(sim, 0, level, 0, -250, 400);
    // Its balloons are down, or one that waits over the castle would take the sparks.
    world.need(castle(sim, 1, level, 600, place.x, place.z), Castle).waiting = Array.from({ length: level }, () => 1e9);
    // They stand before the walls from the start, in two rows, and the wizard has all their mana left.
    for (let i = 0; i < soldiers; i++) {
      const x = place.x + ((i % 6) - 2.5) * 4, z = place.z + side * (levelRecord(world, level).side / 2 + 26 + Math.floor(i / 6) * 4);
      world.instantiate('raised-soldier', Soldier.with({ undead: 'raised', owner: 0 }), Transform.with({ position: Transform.schema.position.create().set(x, landOf(world).groundAt(x, z), z) }));
    }
    sim.tick(1);
    const start = world.tick, hands = world.need(wizard(sim), Hands);
    manaOf(sim, 0).mana = 100 + 20 * (level - 1);
    let broke = 60;
    sim.on(CastleBroken, () => { broke = (world.tick - start) / SECOND; });
    while (world.tick - start < 60 * SECOND && broke === 60) {
      life(sim, 0).points = 100;
      put(sim, place.x, place.z + side * 60, 20);
      const can = (id: string): boolean => spell(id).level <= level && world.tick >= readyAt(hands, id) && manaOf(sim, 0).mana >= costOf(world, wizard(sim), spell(id));
      const next = order.find(can) ?? lands.find((id) => can(id) && manaOf(sim, 0).mana >= keep + spell(id).cost) ?? (can('spark') && manaOf(sim, 0).mana > keep ? 'spark' : undefined);
      // Beside the castle, a firemount's cone throws its rocks over the walls instead.
      if (next !== undefined) cast(sim, next, { x: place.x, z: place.z + side * (beside && next === 'firemount' ? levelRecord(world, level).side / 2 + 4 : Math.min(12, levelRecord(world, level).side / 2 - 4)) });
      else sim.tick();
    }
    return broke;
  }

  it.each([1, 2, 3, 4, 5, 6])('takes at least 30 seconds to break a castle of level %i', async (level) => {
    const times: number[] = [];
    for (const keep of KEEPS) {
      for (const order of level < 3 ? [[]] : orders) {
        for (const lands of level < 2 ? [[]] : LANDS) {
          for (const beside of level >= 5 ? [false, true] : [false]) times.push(await siege(level, order, keep, beside, LEVEL, 1, 0, lands));
        }
      }
    }
    console.log(`level ${level}: ${Math.min(...times).toFixed(1)} s at the quickest`);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(30);
    // The siege spells do bite: from level 4 a wizard gets there within the minute.
    if (level >= 4) expect(Math.min(...times)).toBeLessThan(60);
  }, 90_000);

  it.each([1, 2, 3, 4, 5, 6])('takes at least 30 seconds to break a castle of level %i with 12 undead soldiers helping', async (level) => {
    const times: number[] = [];
    for (const keep of KEEPS) {
      for (const order of level < 3 ? [[]] : orders) {
        for (const beside of level >= 5 ? [false, true] : [false]) times.push(await siege(level, order, keep, beside, LEVEL, 1, 12));
      }
    }
    console.log(`level ${level}, with 12 soldiers: ${Math.min(...times).toFixed(1)} s at the quickest`);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(30);
  });

  // The levels that come nearest to 30 seconds on level ground.
  it.each([4, 5, 6])('takes as long when a castle of level %i stands on a hillside or in the sea, from either side', async (level) => {
    const at = await places();
    for (const [name, place] of Object.entries(at)) {
      const times: number[] = [];
      for (const side of [1, -1]) {
        for (const order of orders) {
          for (const keep of [0, 100]) times.push(await siege(level, order, keep, false, place, side), ...(level >= 5 ? [await siege(level, order, keep, true, place, side)] : []));
        }
      }
      console.log(`level ${level}, ${name} at ${place.x} ${place.z}: ${Math.min(...times).toFixed(1)} s at the quickest`);
      expect(Math.min(...times), name).toBeGreaterThanOrEqual(30);
    }
    // The most sieges of any test: level 6 alone takes a slow computer longer than the usual 30 seconds.
  }, 120_000);
});

it('every spell that a wizard can learn is tried here', () => {
  expect(SPELLS.length).toBe(20);
  expect(content.ids('spell').filter((id) => !['dig', 'raise', 'meteor'].includes(id)).sort()).toEqual([...SPELLS].sort());
});
