// The mountain sleeper: the strongest fire-breather. It sleeps inside the highest ground near its home, where nothing can reach it, until a
// wizard changes the land near it. Then it rises, and burns whoever is nearest: a wizard or a castle. So work quietly, or wake it near a rival.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { Castle, CastleRaised, groundOf, halfOf } from './castle.ts';
import { Creature, Hurt, Life } from './harm.ts';
import { landOf } from './land.ts';
import { NOBODY } from './mana.ts';
import { flat, type Flat, flyTo, highestGround, isPrey, onCastle } from './seek.ts';
import { LandShaped } from './shaping.ts';
import { fireShot } from './shots.ts';
import { Wizard } from './wizard.ts';

export const Sleeper = defineComponent('Sleeper', {
  /** Metres from its home that it looks for the highest ground to sleep in, and metres under it that it sleeps. */
  dens: t.num(100),
  depth: t.num(14),
  /** Metres from its den at which a change of the land wakes it, and the seconds that it takes to rise. */
  hears: t.num(90),
  rises: t.num(4),
  /** Metres a second, metres above the ground, and metres from its prey that it circles. */
  speed: t.num(24),
  flies: t.num(20),
  circle: t.num(38),
  /** Metres at which it sees a wizard, and metres from its den that it follows one or burns a castle. */
  sees: t.num(140),
  roams: t.num(240),
  /** Seconds that it goes for a wizard who hurt it, even when another is nearer. */
  anger: t.num(8),
  /** Seconds with nobody to burn after which it goes back to sleep. */
  calms: t.num(12),
  /** Its fire: what it breathes, how many in one breath, seconds between them and between two breaths, and metres that it reaches. */
  fire: t.ref('shot', ''),
  breath: t.int(5),
  gap: t.num(0.15),
  every: t.num(3),
  reach: t.num(75),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  does: t.oneOf('sleeps', 'rises', 'hunts', 'returns').state(),
  /** The tick in which it began to do that, and the last in which it had prey. */
  since: t.int(0).state(),
  busyAt: t.int(0).state(),
  prey: t.entity(),
  /** Who hurt it last, and until when it goes for them. */
  foe: t.entity(),
  foeUntil: t.int(0).state(),
});
type SleeperData = DataOf<typeof Sleeper.schema>;

/** Raised when something wakes it, and when it has gone back to sleep. */
export const SleeperWoke = defineEvent('sleeper-woke', { at: t.vec3() });
export const SleeperSettled = defineEvent('sleeper-settled', { at: t.vec3() });

export const isAsleep = (world: World, e: Entity): boolean => world.get(e, Sleeper)?.does === 'sleeps';

/** Ticks between two looks for the nearest prey. */
const LOOKS = 15;

export const sleeperSystem = defineSystem({
  name: 'sleepers',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Sleeper).size === 0) return;
    const ground = groundOf(world), land = landOf(world), ticks = (seconds: number): number => Math.round(seconds / dt);
    // What a burrower digs does not count: only wizards, and the rocks that they and the stones bring down.
    const noises: Flat[] = [
      ...world.events(LandShaped).filter((s) => !world.has(s.by, Creature)).map((s) => s.at),
      ...world.events(CastleRaised).map((c) => c.at),
    ];
    for (const e of world.query(Sleeper, Creature, Life)) {
      const s = world.need(e, Sleeper), creature = world.need(e, Creature), life = world.need(e, Life), place = world.need(e, Transform), at = place.position;
      if (!s.started) {
        s.started = true;
        s.home.copy(at);
        const den = highestGround(world, at, s.dens, (p) => !onCastle(world, p, 4));
        if (den !== undefined) s.home.set(den.x, den.y, den.z);
      }
      if (life.points <= 0) continue;
      const turnTo = (does: SleeperData['does']): void => { s.does = does; s.since = s.busyAt = world.tick; };
      if (s.does === 'sleeps' && noises.some((n) => flat(n, s.home) < s.hears)) {
        turnTo('rises');
        world.emit(SleeperWoke, { at: s.home.clone().setY(land.groundAt(s.home.x, s.home.z)) });
      }
      const top = land.groundAt(s.home.x, s.home.z);
      if (s.does === 'sleeps' || s.does === 'rises') {
        const share = s.does === 'sleeps' ? 0 : Math.min(1, ((world.tick - s.since) * dt) / s.rises);
        at.set(s.home.x, top - s.depth + (s.depth + s.flies) * share, s.home.z);
        creature.hidden = at.y < top;
        creature.hostile = !creature.hidden;
        if (share === 1) turnTo('hunts');
        continue;
      }
      for (const hurt of world.events(Hurt)) {
        if (hurt.target !== e || hurt.amount <= 0) continue;
        const by = world.query(Wizard).entities().find((w) => world.need(w, Wizard).player === hurt.by);
        if (by === undefined) continue;
        s.foe = by;
        s.foeUntil = world.tick + ticks(s.anger);
      }
      if ((world.tick + e) % LOOKS === 0 || !canBurn(world, s, s.prey)) s.prey = findPrey(world, s, at);
      if (s.prey === 0) {
        if (s.does === 'hunts' && world.tick - s.busyAt >= ticks(s.calms)) turnTo('returns');
        const back = s.does === 'returns', low = back && flat(at, s.home) < 2;
        flyTo(world, place, s.home, low ? top : top + s.flies, back ? s.speed : s.speed * 0.5, s.flies, dt);
        if (!low || at.y > top + 1) continue;
        turnTo('sleeps');
        life.points = life.most;
        creature.hostile = false;
        creature.hidden = true;
        world.emit(SleeperSettled, { at: at.clone() });
        continue;
      }
      if (s.does !== 'hunts') turnTo('hunts');
      s.busyAt = world.tick;
      const to = world.need(s.prey, Transform).position, castle = world.get(s.prey, Castle), angle = (world.tick * dt * s.speed * 0.6) / s.circle;
      const round = s.circle + (castle === undefined ? 0 : halfOf(world, castle));
      flyTo(world, place, { x: to.x + sameSin(angle) * round, z: to.z + sameCos(angle) * round }, ground.surfaceAt(at.x, at.z) + s.flies, s.speed, s.flies, dt);
      if (gapTo(world, at, s.prey) > s.reach) continue;
      const yaw = sameAtan2(to.x - at.x, to.z - at.z);
      setYaw(place.rotation, yaw);
      const age = (world.tick + e) % Math.max(1, ticks(s.every)), gap = Math.max(1, ticks(s.gap));
      // From its mouth.
      if (age % gap === 0 && age / gap < s.breath) fireShot(world, s.fire, NOBODY, e, { x: at.x + sameSin(yaw) * 7, y: at.y + 1, z: at.z + sameCos(yaw) * 7 }, s.prey);
    }
  },
});

/** Metres along the ground to a wizard, or to the walls of a castle. */
function gapTo(world: World, at: Flat, e: Entity): number {
  const castle = world.get(e, Castle), far = flat(at, world.need(e, Transform).position);
  return castle === undefined ? far : Math.max(0, far - halfOf(world, castle));
}

/** True for a wizard it can see, and for a castle that can be hurt, within reach of its den. */
function canBurn(world: World, s: SleeperData, e: Entity): boolean {
  if (e === 0 || !world.isAlive(e) || gapTo(world, s.home, e) > s.roams) return false;
  const castle = world.get(e, Castle);
  return castle === undefined ? isPrey(world, e) : world.tick >= castle.guardUntil;
}

/** Whoever hurt it a moment ago, or the nearest wizard or castle. */
function findPrey(world: World, s: SleeperData, at: Flat): Entity {
  if (world.tick < s.foeUntil && canBurn(world, s, s.foe)) return s.foe;
  let best = 0, least = s.sees;
  for (const e of [...world.query(Wizard, Life).entities(), ...world.query(Castle).entities()]) {
    const d = gapTo(world, at, e);
    if (d < least && canBurn(world, s, e)) { best = e; least = d; }
  }
  return best;
}
