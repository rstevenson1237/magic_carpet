// Gulls: harmless, with no mana. A flock circles over loose mana that nobody has claimed, so it shows from afar where some lies.

import { defineComponent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type Entity, type World } from 'display-engine/core';
import { groundOf } from './castle.ts';
import { Globe, NOBODY, Purse } from './mana.ts';
import { flat, type Flat, moveTo } from './seek.ts';

/** One flock. */
export const Gulls = defineComponent('Gulls', {
  /** Metres a second. */
  speed: t.num(14),
  /** Metres from which they notice loose mana. */
  senses: t.num(220),
  /** Metres from the middle of their circle, the radians a second that they go round, and metres above the ground. */
  circle: t.num(12),
  turn: t.num(0.7),
  height: t.num(20),
  climb: t.num(6),
  started: t.bool(false).state(),
  home: t.vec3().state(),
  /** The globe they circle over, or 0 when they circle over their home. */
  over: t.entity(),
});

const isLoose = (world: World, e: Entity): boolean => world.get(e, Globe)?.owner === NOBODY && world.need(e, Purse).mana > 0;

export const gullSystem = defineSystem({
  name: 'gulls',
  stage: 'step',
  run(world, dt) {
    if (world.query(Gulls).size === 0) return;
    const ground = groundOf(world);
    for (const e of world.query(Gulls)) {
      const gulls = world.need(e, Gulls), place = world.need(e, Transform), at = place.position;
      if (!gulls.started) {
        gulls.started = true;
        at.y = ground.surfaceAt(at.x, at.z) + gulls.height;
        gulls.home.copy(at);
      }
      if (!isLoose(world, gulls.over)) gulls.over = nearestLoose(world, e, at, gulls.senses);
      const middle = world.get(gulls.over, Transform)?.position ?? gulls.home, angle = world.tick * dt * gulls.turn + (e % 7);
      const to = { x: middle.x + sameSin(angle) * gulls.circle, z: middle.z + sameCos(angle) * gulls.circle };
      const x = to.x - at.x, z = to.z - at.z;
      if (x * x + z * z > 0.0001) setYaw(place.rotation, sameAtan2(x, z));
      moveTo(at, to, gulls.speed * dt);
      const up = ground.surfaceAt(at.x, at.z) + gulls.height - at.y;
      at.y += Math.max(-gulls.climb * dt, Math.min(gulls.climb * dt, up));
    }
  },
});

/** The nearest free globe that no other flock is over, or 0. */
function nearestLoose(world: World, flock: Entity, at: Flat, within: number): Entity {
  const taken = world.query(Gulls).entities().filter((o) => o !== flock).map((o) => world.need(o, Gulls).over);
  let best = 0, least = within;
  for (const e of world.query(Globe, Purse)) {
    if (!isLoose(world, e) || taken.includes(e)) continue;
    const d = flat(at, world.need(e, Transform).position);
    if (d < least) { best = e; least = d; }
  }
  return best;
}
