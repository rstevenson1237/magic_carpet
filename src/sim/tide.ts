// The tide. In a level that has one, the sea rises at set times and stays up. It harms a castle that it reaches. Everyone can know the highest line
// that it will come to, so nobody has to build where it goes, and a ridge that closes off the shore holds it back.

import { defineComponent, defineEvent, defineSystem, t, Transform, type World } from 'display-engine/core';
import { Castle, castleRules, siteAt } from './castle.ts';
import { levelTick, levelTime } from './clock.ts';
import { landOf, LandRef, type Square } from './land.ts';
import { NOBODY } from './mana.ts';
import { harmCastle } from './siege.ts';

export const Tide = defineComponent('Tide', {
  /** Each rise: the second of play in which it starts, the metres above the first sea level that it comes to, and the seconds that it takes. In the order of time. */
  rises: t.list(t.struct({ at: t.num(), to: t.num(), over: t.num(40) }), { each: 'rise' }),
  /** Seconds between two steps of the water, which are too small to see. */
  step: t.num(0.2),
  /** Harm that it does in a second to a castle that stands in it. */
  harm: t.num(10),
});

/** Raised when the sea starts to rise, to `to` metres, and when it stands still again. `left` is how many rises are still to come. */
export const TideRises = defineEvent('tide-rises', { to: t.num(), left: t.int() });
export const TideStands = defineEvent('tide-stands', { to: t.num(), left: t.int() });

const risesOf = (world: World) => {
  const e = world.query(Tide).first();
  return e === 0 ? [] : world.need(e, Tide).rises;
};

/** The highest that the sea will stand in this level, in metres above its first level: 0 without a tide. */
export const tideTop = (world: World): number => risesOf(world).reduce((top, r) => Math.max(top, r.to), 0);

/** The rise that goes on now, or the next one, with the seconds until it starts: 0 or less while it goes on. */
export function nextRise(world: World): { to: number; starts: number } | undefined {
  const now = levelTime(world), rise = risesOf(world).find((r) => now < r.at + r.over);
  return rise === undefined ? undefined : { to: rise.to, starts: rise.at - now };
}

/** The posts that are under water once the tide has come to its highest, over the land as it is now. Undefined when no more is to come. */
export function waterline(world: World): Uint8Array | undefined {
  const land = landOf(world), top = Math.round(tideTop(world) * 100);
  return top > land.sea ? land.forecast(top) : undefined;
}

/** True when the tide will reach a castle that is built on a square, over the land as it is now. */
export function willFlood(world: World, square: Square): boolean {
  const land = landOf(world), line = waterline(world);
  if (line === undefined) return false;
  const { aboveSea, bank } = castleRules(world), height = land.levelled(square, land.sea / 100 + aboveSea), deep = tideTop(world) - height;
  // The banks round the square run down into water that is near, and that water comes up them.
  return deep > 0 && land.isReached(line, square, deep / bank + land.step);
}

/** True when the tide will reach the castle that a keepstone aimed at a place would build. */
export const willFloodAt = (world: World, at: { x: number; z: number }): boolean => willFlood(world, siteAt(world, landOf(world), at.x, at.z).square);

export const tideSystem = defineSystem({
  name: 'tide',
  stage: 'after',
  run(world, dt) {
    const land = world.resource(LandRef).grid, e = world.query(Tide).first();
    if (land === undefined || e === 0) return;
    const { rises, step, harm } = world.need(e, Tide), now = levelTime(world), tick = levelTick(world);
    for (const [i, r] of rises.entries()) {
      const left = rises.length - i - 1;
      if (tick === Math.round(r.at / dt)) world.emit(TideRises, { to: r.to, left });
      if (tick === Math.round((r.at + r.over) / dt)) world.emit(TideStands, { to: r.to, left });
    }
    if (world.tick % Math.max(1, Math.round(step / dt)) === 0) {
      let level = 0;
      for (const r of rises) if (now >= r.at) level += (r.to - level) * Math.min(1, (now - r.at) / r.over);
      land.raiseSea(Math.round(level * 100));
    }
    // Once a second, so that a castle in the sea is not hit on every tick.
    const second = Math.round(1 / dt);
    if (world.tick % second !== 0) return;
    for (const c of world.query(Castle)) {
      const { x, z } = world.need(c, Transform).position;
      if (land.waterAt(x, z)) harmCastle(world, c, harm, NOBODY);
    }
  },
});
