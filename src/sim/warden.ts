// The ridge warden. It nests on the highest ridge near its home, and moves when a higher one rises. It does no harm until something harms it,
// which only lightning can. Then it hunts whoever did it, and no cloak hides them.

import {
  defineComponent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { groundOf } from './castle.ts';
import { lightning } from './duel.ts';
import { Creature, Hurt, Life } from './harm.ts';
import { landOf } from './land.ts';
import { flat, type Flat, isPrey, moveTo, onCastle } from './seek.ts';
import { Wizard } from './wizard.ts';

export const Warden = defineComponent('Warden', {
  /** Metres from its home that it looks for a ridge to nest on, and seconds between two looks. */
  nests: t.num(130),
  looks: t.num(5),
  /** Metres a second. */
  speed: t.num(26),
  /** Metres above its nest at rest. In a fight: metres above the ground, and metres from its foe that it circles. */
  sits: t.num(0.2),
  flies: t.num(14),
  circle: t.num(30),
  /** Its lightning: harm, seconds between two, and metres that it reaches. */
  harm: t.num(10),
  every: t.num(1.6),
  reach: t.num(55),
  /** Seconds without harm after which it forgives, and metres from its home at which it lets its foe go. */
  rage: t.num(20),
  chases: t.num(260),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  nest: t.vec3().state(),
  /** Who harmed it last, or 0, and until when it is angry. */
  foe: t.entity(),
  until: t.int(0).state(),
});
type WardenData = DataOf<typeof Warden.schema>;

export const wardenSystem = defineSystem({
  name: 'wardens',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    const hurts = world.events(Hurt);
    for (const e of world.query(Warden, Creature, Life)) {
      const w = world.need(e, Warden), creature = world.need(e, Creature), life = world.need(e, Life), place = world.need(e, Transform), at = place.position;
      if (!w.started) {
        w.started = true;
        w.home.copy(at);
        w.nest.copy(at);
        nestOn(world, e, w);
        at.set(w.nest.x, w.nest.y + w.sits, w.nest.z);
      }
      if (life.points <= 0) continue;
      for (const hurt of hurts) {
        if (hurt.target !== e || hurt.amount <= 0) continue;
        const by = world.query(Wizard).entities().find((o) => world.need(o, Wizard).player === hurt.by);
        if (by === undefined) continue;
        w.foe = by;
        w.until = world.tick + Math.round(w.rage / dt);
      }
      const foe = world.get(w.foe, Transform)?.position;
      if (w.foe !== 0 && (foe === undefined || world.tick >= w.until || !isPrey(world, w.foe, true) || flat(foe, w.home) > w.chases)) {
        // It forgives, and rests until it is well.
        w.foe = 0;
        life.points = life.most;
      }
      // Archers shoot at it only while it is angry.
      creature.hostile = w.foe !== 0;
      if (w.foe === 0 || foe === undefined) {
        if ((world.tick + e) % Math.max(1, Math.round(w.looks / dt)) === 0) nestOn(world, e, w);
        fly(world, w, place, w.nest, w.nest.y + w.sits, dt);
        continue;
      }
      const angle = world.tick * dt * 0.7;
      const to = { x: foe.x + sameSin(angle) * w.circle, z: foe.z + sameCos(angle) * w.circle };
      fly(world, w, place, to, groundOf(world).surfaceAt(at.x, at.z) + w.flies, dt);
      setYaw(place.rotation, sameAtan2(foe.x - at.x, foe.z - at.z));
      if ((world.tick + e) % Math.max(1, Math.round(w.every / dt)) === 0 && flat(at, foe) < w.reach) {
        lightning(world, e, { x: at.x, y: at.y + 2.5, z: at.z }, w.foe, w.harm);
      }
    }
  },
});

function fly(world: World, w: WardenData, place: DataOf<typeof Transform.schema>, to: Flat, y: number, dt: number): void {
  const at = place.position, far = flat(at, to);
  if (far > 1) setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
  moveTo(at, to, w.speed * dt);
  // On a long way it keeps clear of the land between.
  const want = far > 20 ? Math.max(y, groundOf(world).surfaceAt(at.x, at.z) + w.flies) : y;
  at.y += Math.max(-w.speed * dt, Math.min(w.speed * dt, want - at.y));
  at.y = Math.max(at.y, groundOf(world).surfaceAt(at.x, at.z));
}

/** Chooses the highest ground near its home that is no castle's and no other warden's. It stays unless another is a metre higher. */
function nestOn(world: World, e: Entity, w: WardenData): void {
  const land = landOf(world), { posts, heights, step, size } = land;
  const others = world.query(Warden).entities().filter((o) => o !== e && world.need(o, Warden).started).map((o) => world.need(o, Warden).nest);
  const along = (v: number): number => Math.max(1, Math.min(posts - 2, Math.round((v + size / 2) / step)));
  let top = -Infinity, best: Flat | undefined;
  for (let pz = along(w.home.z - w.nests); pz <= along(w.home.z + w.nests); pz++) {
    for (let px = along(w.home.x - w.nests); px <= along(w.home.x + w.nests); px++) {
      const height = heights[pz * posts + px]!;
      if (height <= top) continue;
      const at = { x: px * step - size / 2, z: pz * step - size / 2 };
      if (flat(at, w.home) > w.nests || onCastle(world, at, 4) || others.some((o) => flat(o, at) < 40)) continue;
      top = height;
      best = at;
    }
  }
  if (best === undefined) return;
  const now = onCastle(world, w.nest, 4) ? -Infinity : land.groundAt(w.nest.x, w.nest.z);
  if (top / 100 > now + 1) w.nest.set(best.x, top / 100, best.z);
  else w.nest.y = now;
}
