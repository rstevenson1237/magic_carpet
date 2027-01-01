// The glimmer shoal: flying fish, the first and weakest prey. They circle a shoal's middle, which wanders, and keep away from
// wizards. A shot near them makes them scatter. They climb slowly, so steep land stops them: drive them against a ridge.

import {
  defineComponent, defineSystem, sameCos, sameSin, sameAtan2, setYaw, t, Transform, wrapAngle, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { BoltHit } from './bolts.ts';
import { Castle, groundOf, type Ground } from './castle.ts';
import { NOBODY, Purse, takeMana } from './mana.ts';
import { isUnseen, Wizard } from './wizard.ts';

/** The middle of a shoal. Until they come, it holds the mana of all its fish. */
export const Shoal = defineComponent('Shoal', {
  fish: t.int(8),
  /** Metres from where it started that it wanders. */
  roams: t.num(60),
  /** Metres a second as it wanders, and as it keeps away from a wizard nearer than `wary` metres. */
  speed: t.num(5),
  flee: t.num(11),
  wary: t.num(32),
  /** Metres above the land, and how fast it climbs. */
  height: t.num(8),
  climb: t.num(4),
  /** The level that some castle must have reached before its fish come, so that an island fills as castles grow. */
  castle: t.int(0),
  released: t.bool(false).state(),
  /** Where it started, and where it is going. */
  home: t.vec3().state(),
  goal: t.vec3().state(),
});

export const Fish = defineComponent('Fish', {
  /** Metres from the shoal's middle that it circles, and the radians a second that it goes round. */
  circle: t.num(7),
  turn: t.num(0.7),
  /** Metres a second at most, calm and scattered, and how quickly it takes up a new way. */
  speed: t.num(9),
  dart: t.num(17),
  grip: t.num(3),
  climb: t.num(4),
  /** Metres from a shot's end that scatter it, and for how many seconds. */
  startle: t.num(22),
  scatter: t.num(3),
  shoal: t.entity(),
  /** Its place in the shoal, from 0. */
  place: t.int(0).state(),
  velocity: t.vec3().state(),
  /** Until this tick it flees from `scare`. */
  scaredUntil: t.int(0).state(),
  scare: t.vec3().state(),
});

interface Vec { x: number; y: number; z: number }

/** Metres that things in the air keep above the ground. */
const CLEAR = 1.5;
/** Metres of the map's edge that the shoal keeps out of. */
const EDGE = 60;

/** Moves something that climbs slowly. Where the ground rises faster than it can, it is stopped. */
function glide(ground: Ground, at: Vec, vx: number, vz: number, y: number, climb: number, dt: number): void {
  at.y += Math.max(-climb * dt, Math.min(climb * dt, y - at.y));
  const edge = ground.size / 2 - EDGE;
  const x = Math.max(-edge, Math.min(edge, at.x + vx * dt)), z = Math.max(-edge, Math.min(edge, at.z + vz * dt));
  // Along each axis by itself, so that it slides along a slope that it meets at an angle.
  if (ground.surfaceAt(x, at.z) + CLEAR <= at.y) at.x = x;
  if (ground.surfaceAt(at.x, z) + CLEAR <= at.y) at.z = z;
  at.y = Math.max(at.y, Math.min(at.y + climb * dt, ground.surfaceAt(at.x, at.z) + CLEAR));
}

function nearestWizard(world: World, at: Vec, within: number): Vec | undefined {
  let best: Vec | undefined, least = within * within;
  for (const e of world.query(Wizard, Transform)) {
    if (isUnseen(world, e, NOBODY)) continue;
    const { position } = world.need(e, Transform);
    const d = (position.x - at.x) * (position.x - at.x) + (position.z - at.z) * (position.z - at.z);
    if (d < least) { best = position; least = d; }
  }
  return best;
}

export const shoalSystem = defineSystem({
  name: 'shoals',
  stage: 'step',
  run(world, dt) {
    const ground = groundOf(world);
    /** The fish left in each shoal. */
    const left = new Map<Entity, number>();
    for (const e of world.query(Fish)) {
      const { shoal } = world.need(e, Fish);
      left.set(shoal, (left.get(shoal) ?? 0) + 1);
    }
    const highest = Math.max(0, ...world.query(Castle).entities().map((e) => world.need(e, Castle).level));
    for (const e of world.query(Shoal)) {
      const shoal = world.need(e, Shoal), at = world.need(e, Transform).position;
      if (!shoal.released) {
        if (shoal.castle <= highest) release(world, ground, e, shoal, at);
      }
      else if (!left.has(e)) world.despawn(e);
      else wander(world, ground, shoal, at, dt);
    }
  },
});

function release(world: World, ground: Ground, e: Entity, shoal: DataOf<typeof Shoal.schema>, at: Vec): void {
  shoal.released = true;
  at.y = ground.surfaceAt(at.x, at.z) + shoal.height;
  shoal.home.set(at.x, at.y, at.z);
  shoal.goal.copy(shoal.home);
  for (let place = 0; place < shoal.fish; place++) {
    const mana = takeMana(world, e, Math.ceil(world.need(e, Purse).mana / (shoal.fish - place)));
    const position = Transform.schema.position.create().set(at.x + (place % 3) - 1, at.y, at.z + Math.floor(place / 3) - 1);
    world.instantiate('glimmer-fish', Transform.with({ position }), Purse.with({ mana }), Fish.with({ shoal: e, place }));
  }
}

function wander(world: World, ground: Ground, shoal: DataOf<typeof Shoal.schema>, at: Vec, dt: number): void {
  const wizard = nearestWizard(world, at, shoal.wary);
  let x = shoal.goal.x - at.x, z = shoal.goal.z - at.z, speed = shoal.speed;
  if (wizard !== undefined) {
    x = at.x - wizard.x;
    z = at.z - wizard.z;
    speed = shoal.flee;
  } else if (x * x + z * z < 25 || world.random() < dt / 15) {
    // A new goal when it arrives, and now and then before, in case land is in its way.
    const angle = world.random() * 2 * Math.PI, far = Math.sqrt(world.random()) * shoal.roams;
    shoal.goal.set(shoal.home.x + sameSin(angle) * far, 0, shoal.home.z + sameCos(angle) * far);
  }
  const length = Math.max(0.001, Math.sqrt(x * x + z * z));
  glide(ground, at, (x / length) * speed, (z / length) * speed, ground.surfaceAt(at.x, at.z) + shoal.height, shoal.climb, dt);
}

export const fishSystem = defineSystem({
  name: 'fish',
  stage: 'step',
  after: ['shoals'],
  run(world, dt) {
    const ground = groundOf(world);
    const shots = world.events(BoltHit);
    for (const e of world.query(Fish)) {
      const fish = world.need(e, Fish), place = world.need(e, Transform), at = place.position;
      for (const shot of shots) {
        const x = at.x - shot.at.x, z = at.z - shot.at.z;
        if (x * x + z * z > fish.startle * fish.startle) continue;
        fish.scaredUntil = world.tick + Math.round(fish.scatter / dt);
        fish.scare.copy(shot.at);
      }
      const middle = world.get(fish.shoal, Transform)?.position ?? at;
      const angle = world.tick * dt * fish.turn + fish.place * 2.4;
      let x = middle.x + sameSin(angle) * fish.circle - at.x, z = middle.z + sameCos(angle) * fish.circle - at.z;
      let speed = fish.speed;
      if (world.tick < fish.scaredUntil) {
        // Away from the shot, each a little to its own side.
        const away = sameAtan2(at.x - fish.scare.x, at.z - fish.scare.z) + ((fish.place % 3) - 1) * 0.6;
        x = sameSin(away) * 100;
        z = sameCos(away) * 100;
        speed = fish.dart;
      }
      const far = Math.max(0.001, Math.sqrt(x * x + z * z)), pace = Math.min(speed, far * 2);
      const grip = Math.min(1, fish.grip * dt), v = fish.velocity;
      v.x += ((x / far) * pace - v.x) * grip;
      v.z += ((z / far) * pace - v.z) * grip;
      const bob = sameSin(wrapAngle(world.tick * dt * 1.7 + fish.place)) * 1.5;
      const over = ground.surfaceAt(at.x, at.z) + CLEAR + 1;
      glide(ground, at, v.x, v.z, Math.max(over, middle.y + bob), fish.climb, dt);
      if (v.x * v.x + v.z * v.z > 0.1) setYaw(place.rotation, sameAtan2(v.x, v.z));
    }
  },
});
