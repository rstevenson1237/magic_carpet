// The harbour maw: it lives in deep water. Near by, it seizes a wizard and drags them in. Further off, it gathers lightning and strikes the
// place where they were a moment ago, which a wizard who keeps moving has left. On ground that has risen under it, it can do neither.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { lightning, seize, strikeAt } from './duel.ts';
import { Creature, Life, Struck } from './harm.ts';
import { landOf, type LandGrid } from './land.ts';
import { flat, type Flat, isPrey, moveTo, nearestPrey, onCastle } from './seek.ts';
import { Body, isHeld } from './wizard.ts';

export const Maw = defineComponent('Maw', {
  /** Metres a second in the water, and as it drags itself over ground that rose under it. */
  speed: t.num(7),
  crawls: t.num(0.8),
  /** Metres of water that it needs to swim. */
  needs: t.num(2.5),
  /** Metres from its home that it swims, and metres at which it goes for a wizard. */
  roams: t.num(90),
  senses: t.num(95),
  /** Metres that it keeps from its prey. */
  near: t.num(20),
  /** Its grip: metres that it reaches, seconds that it holds, metres a second that it pulls, and seconds from one to the next. */
  grip: t.num(38),
  holds: t.num(3),
  pull: t.num(14),
  gripEvery: t.num(10),
  /** Its lightning: seconds between two, seconds that it gathers, metres round the place that it strikes, and the harm. */
  every: t.num(2),
  gathers: t.num(0.8),
  wide: t.num(6),
  harm: t.num(14),
  /** Metres from the water to its middle, and to where its lightning starts. */
  rides: t.num(1.5),
  eyes: t.num(6),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  goal: t.vec3().state(),
  prey: t.entity(),
  /** The tick from which it can seize again. */
  gripAt: t.int(0).state(),
  /** The tick in which it gathers next, the one in which it strikes or 0, and the place that it strikes. */
  gatherAt: t.int(0).state(),
  strikeAt: t.int(0).state(),
  aim: t.vec3().state(),
});
type MawData = DataOf<typeof Maw.schema>;

/** Raised when a maw starts to gather lightning for a place. */
export const MawGathers = defineEvent('maw-gathers', { from: t.vec3(), at: t.vec3() });

/** True where a maw has the water to swim in. */
const canSwim = (world: World, land: LandGrid, m: MawData, at: Flat): boolean =>
  land.depthAt(at.x, at.z) >= m.needs && !onCastle(world, at, 2);

/** True for a maw that lies on ground that has risen under it. */
export const isStranded = (world: World, e: Entity): boolean => !canSwim(world, landOf(world), world.need(e, Maw), world.need(e, Transform).position);

export const mawSystem = defineSystem({
  name: 'maws',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Maw).size === 0) return;
    const land = landOf(world);
    for (const e of world.query(Maw, Creature, Life)) {
      const m = world.need(e, Maw), place = world.need(e, Transform), at = place.position;
      if (!m.started) {
        m.started = true;
        m.home.copy(at);
        m.goal.copy(at);
      }
      if (world.need(e, Life).points <= 0) continue;
      const stranded = !canSwim(world, land, m, at);
      const known = m.prey !== 0 && isPrey(world, m.prey) && flat(world.need(m.prey, Transform).position, at) < m.senses ? m.prey : nearestPrey(world, at, m.senses);
      m.prey = known !== 0 && flat(world.need(known, Transform).position, m.home) < m.roams + m.senses ? known : 0;
      world.need(e, Creature).hostile = m.prey !== 0;
      if (stranded) struggle(world, land, m, e, at, dt);
      else swim(world, land, m, at, dt);
      at.y = land.surfaceAt(at.x, at.z) + m.rides;
      const to = world.get(m.prey, Transform)?.position ?? m.goal;
      if (flat(at, to) > 1) setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
      if (stranded) letGo(world, m, e);
      else attack(world, m, e, at);
    }
  },
});

/** Goes nearer to its prey, or wanders round its home. It slides along the shallows that are in its way. */
function swim(world: World, land: LandGrid, m: MawData, at: Flat, dt: number): void {
  const prey = world.get(m.prey, Transform)?.position;
  if (prey !== undefined) {
    if (flat(at, prey) < m.near) return;
    m.goal.set(prey.x, 0, prey.z);
  } else if (flat(at, m.goal) < 3 || flat(m.goal, m.home) > m.roams || world.random() < dt / 12) {
    const angle = world.random() * 2 * Math.PI, far = Math.sqrt(world.random()) * m.roams * 0.6;
    m.goal.set(m.home.x + sameSin(angle) * far, 0, m.home.z + sameCos(angle) * far);
  }
  const way = sameAtan2(m.goal.x - at.x, m.goal.z - at.z), step = Math.min(flat(at, m.goal), m.speed * dt);
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) {
    const ahead = (metres: number): Flat => ({ x: at.x + sameSin(way + turn) * metres, z: at.z + sameCos(way + turn) * metres });
    if (!canSwim(world, land, m, ahead(4)) || flat(ahead(step), m.home) > m.roams + 5) continue;
    Object.assign(at, ahead(step));
    return;
  }
  if (prey === undefined) m.goal.copy(m.home);
}

/** Drags itself to the nearest water that is deep enough. */
function struggle(world: World, land: LandGrid, m: MawData, e: Entity, at: Flat, dt: number): void {
  // It looks again now and then, because the land may move once more.
  if ((world.tick + e) % 15 === 0 || !canSwim(world, land, m, m.goal)) {
    const water = nearestWater(world, land, m, at);
    if (water === undefined) return;
    m.goal.set(water.x, 0, water.z);
  }
  moveTo(at, m.goal, m.crawls * dt);
}

function nearestWater(world: World, land: LandGrid, m: MawData, at: Flat): Flat | undefined {
  for (let far = 2; far <= 160; far += 2) {
    for (let i = 0; i < 16; i++) {
      const to = { x: at.x + sameSin((i * Math.PI) / 8) * far, z: at.z + sameCos((i * Math.PI) / 8) * far };
      if (canSwim(world, land, m, to)) return to;
    }
  }
  return undefined;
}

/** On dry ground it drops whoever it holds, and the lightning that it was gathering. */
function letGo(world: World, m: MawData, e: Entity): void {
  m.strikeAt = 0;
  for (const w of world.query(Body)) {
    const body = world.need(w, Body);
    if (body.heldBy === e) body.heldUntil = 0;
  }
}

function attack(world: World, m: MawData, e: Entity, at: { x: number; y: number; z: number }): void {
  const ticks = (seconds: number): number => Math.round(seconds / world.dt), from = { x: at.x, y: at.y + m.eyes, z: at.z };
  const prey = world.get(m.prey, Transform)?.position;
  if (m.strikeAt > 0 && world.tick >= m.strikeAt) {
    m.strikeAt = 0;
    // Nobody dodges while it holds them.
    if (m.prey !== 0 && isHeld(world, m.prey) && world.need(m.prey, Body).heldBy === e) lightning(world, e, from, m.prey, m.harm);
    else strikeAt(world, e, from, m.aim, m.wide, m.harm);
  }
  if (prey === undefined) return;
  if (world.tick >= m.gripAt && flat(at, prey) < m.grip && seize(world, e, from, m.prey, m.holds, m.pull)) m.gripAt = world.tick + ticks(m.gripEvery);
  if (world.tick < m.gatherAt) return;
  m.gatherAt = world.tick + ticks(m.every);
  m.strikeAt = world.tick + ticks(m.gathers);
  m.aim.copy(prey);
  world.emit(Struck, { by: e, at: m.aim.clone().set(from.x, from.y, from.z) });
  world.emit(MawGathers, { from: m.aim.clone().set(from.x, from.y, from.z), at: m.aim.clone() });
}
