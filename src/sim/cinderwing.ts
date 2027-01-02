// The cinderwing: a fast fire-breather that hunts balloons, and wizards who come near or hurt it. It fights by sight. When land or a castle
// stands between it and its prey for a moment, it loses them, and hangs in the air looking for them. That is the time to strike.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { Balloon } from './balloons.ts';
import { groundOf } from './castle.ts';
import { openTo } from './duel.ts';
import { canHurt, Creature, Hurt, Life } from './harm.ts';
import { NOBODY } from './mana.ts';
import { flat, flyTo, isPrey, nearestPrey } from './seek.ts';
import { fireShot } from './shots.ts';
import { Wizard } from './wizard.ts';

export const Cinderwing = defineComponent('Cinderwing', {
  /** Metres a second, and metres above the ground. */
  speed: t.num(30),
  flies: t.num(14),
  /** Metres from a wizard and from a balloon that it circles. */
  circle: t.num(32),
  swoops: t.num(13),
  /** Metres from its home that it follows its prey, metres from its home at which it finds balloons, and metres at which it goes for a wizard. */
  roams: t.num(300),
  hunts: t.num(240),
  sees: t.num(60),
  /** Seconds that it leaves everyone alone after a hunt, and from the start of the level. Whoever hurts it ends that. */
  rests: t.num(25),
  first: t.num(0),
  /** Its fire: what it breathes, how many in one breath, seconds between them and between two breaths, and metres that it reaches. */
  fire: t.ref('shot', ''),
  breath: t.int(3),
  gap: t.num(0.25),
  every: t.num(2.4),
  reach: t.num(55),
  /** Seconds out of sight after which it has lost its prey, and seconds that it then looks for it. */
  loses: t.num(0.8),
  searches: t.num(6),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  prey: t.entity(),
  /** The last tick in which it saw its prey. */
  seen: t.int(0).state(),
  searchUntil: t.int(0).state(),
  restUntil: t.int(0).state(),
});
type CinderwingData = DataOf<typeof Cinderwing.schema>;

/** Raised when a cinderwing goes for a balloon of a player's, or for the player. */
export const CinderwingHunts = defineEvent('cinderwing-hunts', { player: t.int(), balloon: t.bool(), at: t.vec3() });

/** Raised when it loses sight of its prey. */
export const CinderwingLost = defineEvent('cinderwing-lost', { player: t.int(), at: t.vec3() });

/** True while it hangs in the air and looks for prey that it has lost. */
export const isSearching = (world: World, e: Entity): boolean => world.tick < (world.get(e, Cinderwing)?.searchUntil ?? 0);

const playerOf = (world: World, prey: Entity): number => world.get(prey, Balloon)?.owner ?? world.get(prey, Wizard)?.player ?? NOBODY;

export const cinderwingSystem = defineSystem({
  name: 'cinderwings',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Cinderwing).size === 0) return;
    const ground = groundOf(world), hurts = world.events(Hurt), ticks = (seconds: number): number => Math.round(seconds / dt);
    for (const e of world.query(Cinderwing, Creature, Life)) {
      const c = world.need(e, Cinderwing), place = world.need(e, Transform), at = place.position;
      if (!c.started) {
        c.started = true;
        at.y = ground.surfaceAt(at.x, at.z) + c.flies;
        c.home.copy(at);
        c.restUntil = world.tick + ticks(c.first);
      }
      if (world.need(e, Life).points <= 0) continue;
      if (isSearching(world, e)) {
        // It hangs lower, turning its head this way and that, and notices nothing, not even who strikes it.
        at.y += Math.max(-4 * dt, Math.min(4 * dt, ground.surfaceAt(at.x, at.z) + c.flies * 0.7 - at.y));
        setYaw(place.rotation, world.tick * dt * 1.5);
        continue;
      }
      for (const hurt of hurts) {
        if (hurt.target !== e || hurt.amount <= 0) continue;
        const by = world.query(Wizard).entities().find((w) => world.need(w, Wizard).player === hurt.by);
        if (by !== undefined && by !== c.prey && isPrey(world, by)) setOn(world, c, by, at);
      }
      if (c.prey !== 0 && !canHunt(world, c, c.prey)) {
        c.prey = 0;
        c.restUntil = world.tick + ticks(c.rests);
      }
      if (c.prey === 0 && world.tick >= c.restUntil) {
        const found = findPrey(world, c, at);
        if (found !== 0) setOn(world, c, found, at);
      }
      world.need(e, Creature).hostile = c.prey !== 0;
      const to = world.get(c.prey, Transform)?.position, angle = (world.tick * dt * c.speed * 0.8) / c.circle + e;
      if (to === undefined) {
        flyTo(world, place, { x: c.home.x + sameSin(angle * 0.5) * 30, z: c.home.z + sameCos(angle * 0.5) * 30 }, ground.surfaceAt(at.x, at.z) + c.flies, c.speed * 0.6, c.flies, dt);
        continue;
      }
      const far = flat(at, to), open = openTo(world, at, to) === 1;
      if (open || far > c.reach) c.seen = world.tick;
      else if (world.tick - c.seen >= ticks(c.loses)) {
        world.emit(CinderwingLost, { player: playerOf(world, c.prey), at: at.clone() });
        c.prey = 0;
        c.searchUntil = world.tick + ticks(c.searches);
        continue;
      }
      const balloon = world.has(c.prey, Balloon), round = balloon ? c.swoops : c.circle;
      const height = balloon ? Math.max(to.y + 3, ground.surfaceAt(at.x, at.z) + 3) : ground.surfaceAt(at.x, at.z) + c.flies;
      flyTo(world, place, { x: to.x + sameSin(angle) * round, z: to.z + sameCos(angle) * round }, height, c.speed, c.flies, dt);
      if (far > c.reach) continue;
      setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
      const age = (world.tick + e) % Math.max(1, ticks(c.every)), gap = Math.max(1, ticks(c.gap));
      // A balloon drifts on, so it goes close before it breathes on one.
      if (open && age % gap === 0 && age / gap < c.breath && (!balloon || far < c.swoops * 1.6)) fireShot(world, c.fire, NOBODY, e, at, c.prey);
    }
  },
});

function setOn(world: World, c: CinderwingData, prey: Entity, at: { clone(): CinderwingData['home'] }): void {
  c.prey = prey;
  c.seen = world.tick;
  world.emit(CinderwingHunts, { player: playerOf(world, prey), balloon: world.has(prey, Balloon), at: at.clone() });
}

/** True while its prey is alive, in sight of the world, and not too far from its home. */
function canHunt(world: World, c: CinderwingData, prey: Entity): boolean {
  if (!world.isAlive(prey) || flat(world.need(prey, Transform).position, c.home) > c.roams) return false;
  return world.has(prey, Balloon) ? canHurt(world, prey, NOBODY) : isPrey(world, prey);
}

/** A wizard who is near and in the open, or else the nearest balloon. */
function findPrey(world: World, c: CinderwingData, at: { x: number; y: number; z: number }): Entity {
  const wizard = nearestPrey(world, at, c.sees);
  if (wizard !== 0 && canHunt(world, c, wizard) && openTo(world, at, world.need(wizard, Transform).position) === 1) return wizard;
  let best = 0, least = Infinity;
  for (const b of world.query(Balloon, Life)) {
    const p = world.need(b, Transform).position, d = flat(at, p);
    if (d < least && flat(p, c.home) < c.hunts && canHunt(world, c, b)) { best = b; least = d; }
  }
  return best;
}
