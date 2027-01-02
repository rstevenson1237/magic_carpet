// Two people's match, played on two games that share nothing but their messages (docs/PLAN.md, "Two players").

import { expect, it } from 'vitest';
import { SECOND } from '../arena.ts';
import { castleOf } from '../sim/castle.ts';
import { Carpet, Fly } from '../sim/flight.ts';
import { totalMana } from '../sim/mana.ts';
import { Rival } from '../sim/mind.ts';
import { Wizard } from '../sim/wizard.ts';
import { Pair, type Side } from './pair.ts';
import { readPacket, toOrder, writePacket, type Packet } from './wire.ts';

/** A poor home connection: 150 ms there and back, 30 ms uneven, 2% lost. */
const POOR = { delay: 75, uneven: 30, loss: 0.02 };
const LEVEL = 'twin-shores';

const wizard = (side: Side, player: number): number => side.sim.world.query(Wizard).entities().find((e) => side.sim.world.need(e, Wizard).player === player)!;
const isComputer = (side: Side, player: number): boolean => side.sim.world.has(wizard(side, player), Rival);

/** Lets both come to the same tick, and expects the same game there. */
async function expectSame(pair: Pair): Promise<void> {
  const [a, b] = pair.sides, { agreed } = a.session;
  await pair.run(6, () => a.session.agreed > agreed + 1);
  expect(a.session.agreed).toBeGreaterThan(agreed + 1);
  expect(b.session.agreed).toBeGreaterThan(0);
  expect(Math.abs(a.sim.world.tick - b.sim.world.tick)).toBeLessThan(10);
}

it('plays the same game on both computers over a poor connection, at full pace', async () => {
  const pair = await Pair.open(LEVEL, POOR), [a, b] = pair.sides;
  await pair.run(20, () => a.sim.world.tick > 0);
  const mana = totalMana(a.sim.world), from = { now: pair.now, tick: a.sim.world.tick, stalled: a.stalled };
  await pair.run(180);
  const seconds = (pair.now - from.now) / 1000, ticks = a.sim.world.tick - from.tick, kb = pair.sent / 2 / seconds / 1000;
  console.log(`${(ticks / seconds).toFixed(1)} ticks a second, delays ${a.session.delay} and ${b.session.delay}, stood still ${(a.stalled - from.stalled).toFixed(0)} ms, ${kb.toFixed(1)} kB a second each way, ${a.session.agreed} checks`);
  expect(ticks / seconds).toBeGreaterThan(SECOND * 0.97);
  expect(a.session.mended + b.session.mended).toBe(0);
  expect(a.session.agreed).toBeGreaterThan(80);
  expect(totalMana(b.sim.world)).toBe(mana);
  // Both really played: each built a castle, and each sees the other's.
  for (const side of pair.sides) for (const player of [0, 1]) expect(castleOf(side.sim.world, player)).toBeDefined();
  await expectSame(pair);
});

it('makes two games that came apart the same again within 3 seconds', async () => {
  const pair = await Pair.open(LEVEL, POOR), [a, b] = pair.sides;
  await pair.run(30);
  expect(a.session.agreed).toBeGreaterThan(5);
  b.sim.world.need(wizard(b, 0), Carpet).lift += 5;
  const then = pair.now;
  await pair.run(10, () => a.session.mended > 0);
  const found = pair.now;
  const tick = b.sim.world.tick;
  await pair.run(10, () => b.sim.world.tick > tick + 20 && b.session.notice === undefined);
  console.log(`found after ${((found - then) / 1000).toFixed(1)} s, playing again ${((pair.now - found) / 1000).toFixed(1)} s later`);
  expect(pair.now - found).toBeLessThan(3000);
  await expectSame(pair);
  expect(a.session.mended).toBe(1);
});

it('ends for both at the same tick, whoever of them gets there first', async () => {
  for (const first of [0, 1] as const) {
    const pair = await Pair.open(LEVEL), { [first]: a, [1 - first]: b } = pair.sides as [Side, Side] & Record<number, Side>;
    await pair.run(20);
    // The other computer is slow for a moment, and the one who is ahead opens the end screen, as a menu.
    b!.awake = false;
    await pair.run(0.3);
    b!.awake = true;
    const { tick } = a!.sim.world;
    expect(tick).toBeGreaterThan(b!.sim.world.tick);
    a!.mood = 'menu';
    await pair.run(0.5, () => b!.sim.world.tick >= tick);
    await pair.run(1);
    expect(b!.sim.world.tick).toBe(a!.sim.world.tick);
  }
});

it('waits while one is in a menu, counts, and goes on', async () => {
  const pair = await Pair.open(LEVEL), [a, b] = pair.sides;
  await pair.run(10);
  a.mood = 'menu';
  await pair.run(2);
  const { tick } = b.sim.world;
  expect(b.session.notice).toEqual({ kind: 'menu', seconds: 0 });
  await pair.run(120);
  expect(b.sim.world.tick).toBe(tick);
  a.mood = 'play';
  await pair.run(1);
  expect(a.session.notice?.kind).toBe('count');
  expect(b.session.notice?.kind).toBe('count');
  await pair.run(4);
  expect(b.sim.world.tick).toBeGreaterThan(tick);
  await expectSame(pair);
});

it('gives the seat of one who is away to the computer after a minute, and back when they return', async () => {
  const pair = await Pair.open(LEVEL, POOR), [a, b] = pair.sides;
  await pair.run(15);
  b.mood = 'hidden';
  await pair.run(30);
  expect(a.session.notice).toMatchObject({ kind: 'hidden' });
  const { tick } = a.sim.world;
  await pair.run(60);
  expect(a.session.alone).toBe(true);
  expect(a.sim.world.tick).toBeGreaterThan(tick + 20 * SECOND);
  expect(isComputer(a, 1)).toBe(true);
  b.mood = 'play';
  await pair.run(8);
  expect(a.session.alone).toBe(false);
  expect([isComputer(a, 1), isComputer(b, 1)]).toEqual([false, false]);
  await expectSame(pair);
});

it('goes on after a cut: at once when it was short, and from the first player\'s game when both went on alone', async () => {
  const pair = await Pair.open(LEVEL, POOR), [a, b] = pair.sides;
  await pair.run(15);
  pair.cut = true;
  await pair.run(20);
  expect(a.session.notice).toMatchObject({ kind: 'lost' });
  expect(b.session.notice).toMatchObject({ kind: 'lost' });
  pair.cut = false;
  await pair.run(6);
  expect(a.session.mended).toBe(0);
  await expectSame(pair);
  pair.cut = true;
  await pair.run(80);
  expect([a.session.alone, b.session.alone]).toEqual([true, true]);
  const { tick } = a.sim.world;
  pair.cut = false;
  await pair.run(10);
  expect([a.session.alone, b.session.alone]).toEqual([false, false]);
  expect(b.sim.world.tick).toBeGreaterThan(tick);
  await expectSame(pair);
});

it('takes back a player whose page was loaded again, whichever it is', async () => {
  const pair = await Pair.open(LEVEL, POOR);
  await pair.run(15);
  for (const seat of [1, 0] as const) {
    const { tick } = pair.sides[1 - seat]!.sim.world;
    await pair.reload(seat);
    await pair.run(10);
    expect(pair.sides[seat]!.sim.world.tick).toBeGreaterThan(tick);
    await expectSame(pair);
  }
});

it('goes on with the computer at once when one leaves', async () => {
  const pair = await Pair.open(LEVEL), [a, b] = pair.sides;
  await pair.run(10);
  b.session.leave();
  b.awake = false;
  await pair.run(1);
  const { tick } = a.sim.world;
  await pair.run(5);
  expect(a.session.notice).toEqual({ kind: 'left', seconds: 0 });
  expect(a.sim.world.tick).toBeGreaterThan(tick + 4 * SECOND);
  expect(isComputer(a, 1)).toBe(true);
});

it('starts a new match when both ask for one', async () => {
  const pair = await Pair.open(LEVEL, POOR), [a, b] = pair.sides;
  await pair.run(60);
  expect(castleOf(b.sim.world, 1)).toBeDefined();
  a.mood = 'again';
  await pair.run(2);
  expect(b.session.theyAreReady).toBe(true);
  b.mood = 'again';
  await pair.run(1);
  a.mood = b.mood = 'play';
  await pair.run(8);
  expect(castleOf(b.sim.world, 1)).toBeUndefined();
  await expectSame(pair);
});

it('does not play with another version of the game', async () => {
  const pair = await Pair.open(LEVEL), [a] = pair.sides;
  const other = JSON.stringify({ k: 'hello', wire: 1, build: 'older', content: 'x', has: false });
  pair.tell(0, other);
  await pair.run(1);
  expect(a.session.trouble).toBe('version');
});

it('drops what is no packet, and carries one over whole', () => {
  const packet: Packet = { epoch: 3, mood: 'menu', alone: false, loading: 0, from: 12, orders: [[], [toOrder(Fly, { yaw: 1.23456789, leftHand: true })]], have: 9, spare: 2, check: [60, 'ab'], at: 14 };
  const text = writePacket(packet);
  expect(readPacket(JSON.parse(text))).toEqual(packet);
  for (const bad of ['[]', '[1,2,3]', text.replace('"ab"', '5'), text.replace('1.2346', '"x"'), text.replace('[0,1.2346', '[7,1.2346'), text.replace('1.2346', 'null')]) {
    expect(readPacket(JSON.parse(bad))).toBeUndefined();
  }
});
