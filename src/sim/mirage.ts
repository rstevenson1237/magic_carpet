// The mirage: it appears out of the air beside a wizard, stands still while it drains their personal mana, and then throws fire until it
// appears somewhere else. While it stands still, a keepstone can crush it.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { groundOf } from './castle.ts';
import { Life } from './harm.ts';
import { NOBODY } from './mana.ts';
import { flat, type Flat, isPrey, nearestPrey, onCastle } from './seek.ts';
import { fireShot } from './shots.ts';
import { Caster } from './wizard.ts';

export const Mirage = defineComponent('Mirage', {
  /** Metres at which it goes for a wizard, and metres from its home at which it gives up. */
  senses: t.num(85),
  roams: t.num(200),
  /** Seconds from the first sight of a wizard until it comes, and from one appearance to the next. */
  first: t.num(1),
  every: t.num(8),
  /** Metres from the wizard at which it appears. */
  near: t.num(22),
  /** Seconds that it stands still and drains, the personal mana that it takes in a second, and metres that it reaches. */
  drains: t.num(4),
  takes: t.num(5),
  reach: t.num(45),
  /** What it throws, and seconds between two. */
  fire: t.ref('shot', ''),
  fireEvery: t.num(1.2),
  /** Metres that it floats above the ground. */
  floats: t.num(1.5),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  prey: t.entity(),
  /** The tick in which it last appeared, and in which it next does, or 0 while it rests. */
  came: t.int(-100000).state(),
  next: t.int(0).state(),
});
type MirageData = DataOf<typeof Mirage.schema>;

/** Raised when a mirage vanishes from one place and appears in another. */
export const MirageCame = defineEvent('mirage-came', { from: t.vec3(), at: t.vec3() });

/** Seconds that a mirage will still stand where it is. */
export const standsFor = (world: World, m: MirageData): number => (m.prey === 0 ? 0 : m.drains - (world.tick - m.came) * world.dt);

/** The wizard whom a mirage drains now, or 0. */
export function drained(world: World, e: Entity): Entity {
  const m = world.need(e, Mirage), to = world.get(m.prey, Transform)?.position;
  return to !== undefined && standsFor(world, m) > 0 && flat(world.need(e, Transform).position, to) < m.reach ? m.prey : 0;
}

export const mirageSystem = defineSystem({
  name: 'mirages',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Mirage).size === 0) return;
    const ground = groundOf(world);
    for (const e of world.query(Mirage, Life)) {
      const m = world.need(e, Mirage), place = world.need(e, Transform), at = place.position;
      if (!m.started) {
        m.started = true;
        m.home.copy(at);
      }
      at.y = ground.surfaceAt(at.x, at.z) + m.floats;
      if (world.need(e, Life).points <= 0) continue;
      chase(world, e, m, at);
      const to = world.get(m.prey, Transform)?.position;
      if (to === undefined || m.came < 0) continue;
      setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
      const victim = drained(world, e), caster = world.get(victim, Caster);
      if (caster !== undefined) caster.mana = Math.max(0, caster.mana - m.takes * dt);
      const age = world.tick - m.came - Math.round(m.drains / dt), every = Math.max(1, Math.round(m.fireEvery / dt));
      if (age >= 0 && age % every === 0 && flat(at, to) < m.senses) fireShot(world, m.fire, NOBODY, e, { x: at.x, y: at.y + 3, z: at.z }, m.prey);
    }
  },
});

/** Finds a wizard, comes to them, and goes home once it has lost them. */
function chase(world: World, e: Entity, m: MirageData, at: { x: number; y: number; z: number }): void {
  const to = world.get(m.prey, Transform)?.position;
  if (m.prey !== 0 && (to === undefined || !isPrey(world, m.prey) || flat(to, m.home) > m.roams)) m.prey = 0;
  if (m.prey === 0) {
    const found = nearestPrey(world, at, m.senses);
    if (found !== 0 && flat(world.need(found, Transform).position, m.home) <= m.roams) {
      m.prey = found;
      m.came = -100000;
      m.next = world.tick + Math.round(m.first / world.dt);
    } else if (m.next > 0 && world.tick >= m.next) {
      m.next = 0;
      if (flat(at, m.home) > 1) appear(world, at, m.home);
    }
    return;
  }
  if (world.tick < m.next) return;
  m.next = world.tick + Math.round(m.every / world.dt);
  m.came = world.tick;
  const beside = placeBeside(world, e, m);
  if (beside !== undefined) appear(world, at, beside);
}

function appear(world: World, at: { x: number; y: number; z: number }, to: Flat): void {
  const from = Transform.schema.position.create().set(at.x, at.y, at.z);
  at.x = to.x;
  at.z = to.z;
  world.emit(MirageCame, { from, at: from.clone().set(at.x, groundOf(world).surfaceAt(at.x, at.z), at.z) });
}

/** A place near its prey where a keepstone can reach it: on no castle, and inside the map. */
function placeBeside(world: World, e: Entity, m: MirageData): Flat | undefined {
  const { x, z } = world.need(m.prey, Transform).position, turn = world.random() * 2 * Math.PI, edge = groundOf(world).size / 2 - 60;
  for (let i = 0; i < 8; i++) {
    const angle = turn + (i * Math.PI) / 4, to = { x: x + sameSin(angle) * m.near, z: z + sameCos(angle) * m.near };
    const crowded = world.query(Mirage).entities().some((o) => o !== e && flat(world.need(o, Transform).position, to) < 6);
    if (Math.max(Math.abs(to.x), Math.abs(to.z)) < edge && !onCastle(world, to, 12) && !crowded) return to;
  }
  return undefined;
}
