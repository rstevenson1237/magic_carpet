// The burrower: a worm that hunts from under the ground. Nothing can reach it there, but its tunnel sinks the land behind it. It comes up
// for a few seconds to spit fire, and that is when a shot hurts it or a keepstone crushes it. It cannot cross water or a castle's ground.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Castle, halfOf } from './castle.ts';
import { canHurt, Creature, Life } from './harm.ts';
import { landOf, type LandGrid } from './land.ts';
import { NOBODY } from './mana.ts';
import { shapeLand } from './shaping.ts';
import { fireShot, ShotKind } from './shots.ts';
import { isUnseen, Wizard } from './wizard.ts';

export const Burrower = defineComponent('Burrower', {
  /** Metres a second underground, and the metres down that it is drawn while it is there. */
  speed: t.num(7),
  depth: t.num(9),
  /** Metres from where it started that it hunts, and the metres at which it knows of a wizard. */
  roams: t.num(120),
  senses: t.num(90),
  /** Seconds underground at least and at most, seconds up, and seconds that it takes to come up or go down. */
  underLeast: t.num(4),
  underMost: t.num(8),
  up: t.num(4),
  /** Seconds until it first comes up, when it lies in wait. 0 for as long as any other time underground. */
  first: t.num(0),
  rise: t.num(0.5),
  /** What it spits, how often in seconds, and how high its mouth is. */
  shot: t.ref('shot', ''),
  every: t.num(1),
  mouth: t.num(4),
  /** The land tool of its tunnel, and the metres between two uses of it. */
  tunnel: t.ref('land-tool', ''),
  tunnelEvery: t.num(8),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  goal: t.vec3().state(),
  /** The tick in which it next comes up, or goes down when it is up. */
  next: t.int(0).state(),
  /** The tick in which it last came up or went down. */
  since: t.int(0).state(),
  isUp: t.bool(false).state(),
  dug: t.num(0).state(),
});
type BurrowerData = DataOf<typeof Burrower.schema>;

/** Raised when a burrower breaks the surface. */
export const Surfaced = defineEvent('burrower-surfaced', { at: t.vec3() });

export const burrowerSystem = defineSystem({
  name: 'burrowers',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    const land = landOf(world);
    for (const e of world.query(Burrower, Creature, Life)) {
      const b = world.need(e, Burrower), creature = world.need(e, Creature), place = world.need(e, Transform), at = place.position;
      if (!b.started) {
        b.started = true;
        b.home.copy(at);
        b.goal.copy(at);
        b.next = world.tick + Math.round((b.first > 0 ? b.first : b.underLeast + world.random() * (b.underMost - b.underLeast)) / dt);
      }
      if (world.need(e, Life).points <= 0) continue;
      const target = prey(world, b, at);
      if (b.isUp) {
        if (target !== 0) {
          const to = world.need(target, Transform).position;
          setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
          const every = Math.max(1, Math.round(b.every / dt)), age = world.tick - b.since;
          const { range } = contentOf(world).content.get(ShotKind, b.shot);
          if (age % every === Math.floor(every / 2) && age * dt > b.rise && far(at, to) < range) {
            fireShot(world, b.shot, NOBODY, e, { x: at.x, y: land.groundAt(at.x, at.z) + b.mouth, z: at.z }, target);
          }
        }
        if (world.tick >= b.next) change(world, b, creature, false, b.underLeast + world.random() * (b.underMost - b.underLeast));
      } else {
        tunnelOn(world, land, e, b, at, target, dt);
        // It comes up only where it has someone to spit at, or now and then to look round.
        if (world.tick >= b.next) {
          change(world, b, creature, true, b.up);
          world.emit(Surfaced, { at: at.clone().setY(land.groundAt(at.x, at.z)) });
        }
      }
      const share = Math.min(1, ((world.tick - b.since) * dt) / b.rise);
      at.y = land.groundAt(at.x, at.z) - b.depth * (b.isUp ? 1 - share : share);
    }
  },
});

function change(world: World, b: BurrowerData, creature: DataOf<typeof Creature.schema>, isUp: boolean, seconds: number): void {
  b.isUp = isUp;
  creature.hidden = !isUp;
  b.since = world.tick;
  b.next = world.tick + Math.round(seconds / world.dt);
}

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.sqrt(x * x + z * z);
};

/** The nearest wizard that it knows of and that is not too far from its home, or 0. */
function prey(world: World, b: BurrowerData, at: { x: number; z: number }): Entity {
  let best = 0, least = b.senses;
  for (const e of world.query(Wizard, Life)) {
    if (!canHurt(world, e, NOBODY) || isUnseen(world, e, NOBODY)) continue;
    const { position } = world.need(e, Transform), d = far(at, position);
    if (d < least && far(position, b.home) < b.roams + b.senses) { best = e; least = d; }
  }
  return best;
}

function tunnelOn(world: World, land: LandGrid, e: Entity, b: BurrowerData, at: { x: number; y: number; z: number }, target: Entity, dt: number): void {
  const to = world.get(target, Transform)?.position;
  if (to !== undefined && far(to, b.home) < b.roams) {
    // Close enough to spit, and no closer.
    if (far(at, to) < 25) return;
    b.goal.set(to.x, 0, to.z);
  } else if (far(at, b.goal) < 4 || world.random() < dt / 12) {
    const angle = world.random() * 2 * Math.PI, out = Math.sqrt(world.random()) * b.roams * 0.5;
    b.goal.set(b.home.x + sameSin(angle) * out, 0, b.home.z + sameCos(angle) * out);
  }
  const x = b.goal.x - at.x, z = b.goal.z - at.z, length = Math.max(0.001, Math.sqrt(x * x + z * z));
  const step = Math.min(length, b.speed * dt);
  const nx = at.x + (x / length) * step, nz = at.z + (z / length) * step;
  if (!canTunnel(world, land, at, nx, nz)) {
    b.goal.copy(b.home);
    // Water or a castle all round it leaves it where it is, which is how a trench strands one.
    return;
  }
  at.x = nx;
  at.z = nz;
  b.dug += step;
  if (b.dug < b.tunnelEvery) return;
  b.dug = 0;
  shapeLand(world, e, b.tunnel, at, sameAtan2(x, z));
}

/** True where a burrower at a place can dig on to another. One that a castle grew over can always dig its way out. */
function canTunnel(world: World, land: LandGrid, from: { x: number; z: number }, x: number, z: number): boolean {
  if (land.groundAt(x, z) < 0.3 || land.waterAt(x, z)) return false;
  return !world.query(Castle).entities().some((c) => {
    const { position } = world.need(c, Transform);
    const off = Math.max(Math.abs(position.x - x), Math.abs(position.z - z));
    return off < halfOf(world, world.need(c, Castle)) + 4 && off <= Math.max(Math.abs(position.x - from.x), Math.abs(position.z - from.z));
  });
}
