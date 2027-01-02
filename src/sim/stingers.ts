// Stingers: a swarm of six that chases a wizard. Each is weak, and they hurt when they all sting at once. They are a little faster than a
// carpet, and no two are equally fast. So a wizard with a Tailwind leaves them behind, and then meets them one at a time.

import {
  defineComponent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type Entity, type World,
} from 'display-engine/core';
import { groundOf } from './castle.ts';
import { Carpet } from './flight.ts';
import { harm, Life, Struck } from './harm.ts';
import { NOBODY, Purse, takeMana } from './mana.ts';
import { flat, isPrey, moveTo, nearestPrey } from './seek.ts';

/** The middle of a swarm. Until its first tick it holds the mana of all its stingers. */
export const Swarm = defineComponent('Swarm', {
  creature: t.ref('prefab', ''),
  count: t.int(6),
  /** Metres from its home that it wanders, and metres a second. */
  roams: t.num(30),
  speed: t.num(5),
  height: t.num(7),
  /** Metres at which it goes for a wizard, and metres from its home at which it gives up. */
  senses: t.num(75),
  chases: t.num(260),
  released: t.bool(false).state(),
  home: t.vec3().state(),
  goal: t.vec3().state(),
  /** The wizard it chases, or 0. */
  prey: t.entity(),
});

export const Stinger = defineComponent('Stinger', {
  /** Metres a second of the fastest in a swarm, and how much slower each of the others is than the one before it. */
  speed: t.num(46),
  lag: t.num(2.5),
  grip: t.num(5),
  /** Metres round the swarm's middle that it circles at rest. */
  circle: t.num(4),
  /** Harm of a sting, seconds between two, metres that it reaches, and metres that it veers off after one. */
  harm: t.num(3),
  every: t.num(1.5),
  reach: t.num(3),
  veers: t.num(9),
  swarm: t.entity(),
  /** Its place in the swarm, from 0. */
  place: t.int(0).state(),
  velocity: t.vec3().state(),
  /** The first tick in which it can sting again. */
  ready: t.int(0).state(),
});

export const swarmSystem = defineSystem({
  name: 'swarms',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Swarm).size === 0) return;
    const ground = groundOf(world);
    const alive = new Set(world.query(Stinger).entities().map((e) => world.need(e, Stinger).swarm));
    for (const e of world.query(Swarm)) {
      const swarm = world.need(e, Swarm), at = world.need(e, Transform).position;
      if (!swarm.released) {
        swarm.released = true;
        at.y = ground.surfaceAt(at.x, at.z) + swarm.height;
        swarm.home.copy(at);
        swarm.goal.copy(at);
        for (let place = 0; place < swarm.count; place++) {
          const mana = takeMana(world, e, Math.ceil(world.need(e, Purse).mana / (swarm.count - place)));
          world.instantiate(swarm.creature, Transform.with({ position: at.clone() }), Purse.with({ mana }), Stinger.with({ swarm: e, place }));
        }
        continue;
      }
      if (!alive.has(e)) {
        world.despawn(e);
        continue;
      }
      const held = world.get(swarm.prey, Transform)?.position;
      if (held === undefined || !isPrey(world, swarm.prey) || flat(held, swarm.home) > swarm.chases) swarm.prey = nearestPrey(world, at, swarm.senses);
      const prey = world.get(swarm.prey, Transform)?.position;
      if (prey !== undefined && flat(prey, swarm.home) > swarm.chases) swarm.prey = 0;
      if (moveTo(at, swarm.goal, swarm.speed * dt)) {
        const angle = world.random() * 2 * Math.PI, far = Math.sqrt(world.random()) * swarm.roams;
        swarm.goal.set(swarm.home.x + sameSin(angle) * far, 0, swarm.home.z + sameCos(angle) * far);
      }
      at.y = ground.surfaceAt(at.x, at.z) + swarm.height;
    }
  },
});

export const stingerSystem = defineSystem({
  name: 'stingers',
  stage: 'step',
  after: ['swarms'],
  run(world, dt) {
    if (world.query(Stinger).size === 0) return;
    const ground = groundOf(world), edge = ground.size / 2 - 20;
    for (const e of world.query(Stinger, Life)) {
      const s = world.need(e, Stinger), place = world.need(e, Transform), at = place.position;
      if (world.need(e, Life).points <= 0) continue;
      const prey = world.get(s.swarm, Swarm)?.prey ?? 0;
      const goal = goalOf(world, e, prey, world.tick * dt);
      const x = goal.x - at.x, y = goal.y - at.y, z = goal.z - at.z, far = Math.max(0.001, Math.sqrt(x * x + y * y + z * z));
      const top = prey === 0 ? 12 : s.speed - s.lag * s.place, pace = Math.min(top, far * 4);
      const grip = Math.min(1, s.grip * dt), v = s.velocity;
      // It flies with what it chases, and on top of that toward it.
      let wx = goal.vx + (x / far) * pace, wz = goal.vz + (z / far) * pace;
      const want = Math.sqrt(wx * wx + wz * wz);
      if (want > top) { wx *= top / want; wz *= top / want; }
      v.x += (wx - v.x) * grip;
      v.y += ((y / far) * pace - v.y) * grip;
      v.z += (wz - v.z) * grip;
      at.x = Math.max(-edge, Math.min(edge, at.x + v.x * dt));
      at.z = Math.max(-edge, Math.min(edge, at.z + v.z * dt));
      at.y = Math.max(at.y + v.y * dt, ground.surfaceAt(at.x, at.z) + 1.5);
      if (v.x * v.x + v.z * v.z > 0.1) setYaw(place.rotation, sameAtan2(v.x, v.z));
      if (prey !== 0 && world.tick >= s.ready) sting(world, e, prey);
    }
  },
});

interface Goal { x: number; y: number; z: number; vx: number; vz: number }

/** Where a stinger flies: to its prey, past it for a moment after a sting, or round the swarm's middle. */
function goalOf(world: World, e: Entity, prey: Entity, time: number): Goal {
  const s = world.need(e, Stinger), angle = time * 1.7 + s.place * 1.05;
  const to = world.get(prey, Transform)?.position;
  if (to === undefined) {
    const middle = world.get(s.swarm, Transform)?.position ?? world.need(e, Transform).position;
    return { x: middle.x + sameSin(angle) * s.circle, y: middle.y + sameSin(time * 2.3 + s.place), z: middle.z + sameCos(angle) * s.circle, vx: 0, vz: 0 };
  }
  const { x: vx, z: vz } = world.need(prey, Carpet).velocity, off = world.tick < s.ready ? s.veers : 0;
  return { x: to.x + sameSin(angle) * off, y: to.y + off * 0.3, z: to.z + sameCos(angle) * off, vx, vz };
}

function sting(world: World, e: Entity, prey: Entity): void {
  const s = world.need(e, Stinger), at = world.need(e, Transform).position, to = world.need(prey, Transform).position;
  const x = to.x - at.x, y = to.y - at.y, z = to.z - at.z;
  if (Math.sqrt(x * x + y * y + z * z) > s.reach + world.need(prey, Life).size) return;
  harm(world, prey, s.harm, NOBODY);
  world.emit(Struck, { by: e, at: at.clone() });
  s.ready = world.tick + Math.round(s.every / world.dt);
}
