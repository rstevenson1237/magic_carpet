// The hoarder: a crab that eats loose mana and grows. It spits fire, then learns lightning, and then calls down meteors. A large one lays
// eggs, and pays for them with mana it ate, so the level's mana stays the same. Whoever kills one gets back all that it ate.

import {
  defineComponent, defineEvent, defineSystem, sameAtan2, sameCos, sameSin, setYaw, t, Transform, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { lightning } from './duel.ts';
import { Creature, Life } from './harm.ts';
import { landOf } from './land.ts';
import { Globe, NOBODY, Purse, takeMana } from './mana.ts';
import { flat, type Flat, moveTo, nearestPrey, onCastle } from './seek.ts';
import { fireShot, ShotKind } from './shots.ts';
import { dropRock } from './sky.ts';

export const Hoarder = defineComponent('Hoarder', {
  /** Metres a second. */
  speed: t.num(5),
  /** Metres from its home that it wanders, metres at which it finds loose mana, and the deepest water that it walks through. */
  roams: t.num(70),
  smells: t.num(130),
  wades: t.num(1.5),
  /** Metres at which it attacks a wizard. */
  sees: t.num(60),
  /** Its fire, from the start: what it spits, and seconds between two. */
  fire: t.ref('shot', ''),
  fireEvery: t.num(2),
  /** Its lightning: the mana it must hold, seconds between two, the harm, and metres that it reaches. */
  arcAt: t.int(40),
  arcEvery: t.num(3),
  arcHarm: t.num(10),
  arcReach: t.num(45),
  /** Its meteors: the mana it must hold, the spell that each is, and seconds between two. */
  rockAt: t.int(80),
  rock: t.ref('spell', ''),
  rockEvery: t.num(6),
  /** Its eggs: the mana it must hold, how many it lays, what each is, and the mana that goes into each. */
  eggsAt: t.int(120),
  eggs: t.int(2),
  egg: t.ref('prefab', ''),
  eggMana: t.int(20),
  /** The most hoarders and eggs in a level. At that number none lays. */
  most: t.int(12),
  /** Health with no mana, and for each mana that it holds. */
  health: t.num(30),
  healthPerMana: t.num(1),
  /** Its size as drawn and hit, with no mana and for each mana, as a share of the model's. */
  girth: t.num(0.7),
  girthPerMana: t.num(0.01),

  started: t.bool(false).state(),
  home: t.vec3().state(),
  goal: t.vec3().state(),
  /** Until this tick it looks for no mana, because something stood in its way. */
  lostUntil: t.int(0).state(),
});
type HoarderData = DataOf<typeof Hoarder.schema>;

export const Egg = defineComponent('Egg', {
  /** Seconds until it hatches, and what comes out. */
  hatches: t.num(60),
  creature: t.ref('prefab', ''),
  /** The tick in which it hatches, or 0 before its first. */
  at: t.int(0).state(),
});

/** Raised when a hoarder eats a globe, whose owner may be a player. */
export const Eaten = defineEvent('mana-eaten', { owner: t.int(), mana: t.int(), at: t.vec3() });

/** Raised when a hoarder lays eggs, and when one hatches. */
export const EggsLaid = defineEvent('eggs-laid', { count: t.int(), at: t.vec3() });
export const EggHatched = defineEvent('egg-hatched', { at: t.vec3() });

/** Metres from the middle of a hoarder of full size to its mouth, and from the ground to its eyes. */
const MOUTH = 2, EYES = 3;

export const hoarderSystem = defineSystem({
  name: 'hoarders',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    if (world.query(Hoarder).size === 0) return;
    const land = landOf(world);
    // Eggs laid in this tick appear only when it ends, so they are counted here.
    let count = world.query(Hoarder).size + world.query(Egg).size;
    for (const e of world.query(Hoarder, Life, Purse)) {
      const h = world.need(e, Hoarder), life = world.need(e, Life), purse = world.need(e, Purse), place = world.need(e, Transform), at = place.position;
      if (life.points <= 0) continue;
      if (!h.started) {
        h.started = true;
        h.home.copy(at);
        h.goal.copy(at);
        life.points = h.health + h.healthPerMana * purse.mana;
      }
      const from = { x: at.x, z: at.z };
      walk(world, h, at, dt);
      world.need(e, Creature).velocity.set((at.x - from.x) / dt, 0, (at.z - from.z) / dt);
      eat(world, h, e, at);
      if (purse.mana >= h.eggsAt) count += lay(world, h, e, at, Math.min(h.eggs, h.most - count));
      grow(h, life, place, purse.mana);
      at.y = Math.max(land.groundAt(at.x, at.z), land.surfaceAt(at.x, at.z) - h.wades);
      if (!attack(world, h, e, place, purse.mana) && flat(from, at) > 0.001) setYaw(place.rotation, sameAtan2(at.x - from.x, at.z - from.z));
    }
  },
});

/** Its health and size follow what it holds. A meal gives it the health that comes with it. */
function grow(h: HoarderData, life: DataOf<typeof Life.schema>, place: DataOf<typeof Transform.schema>, mana: number): void {
  const most = h.health + h.healthPerMana * mana, girth = h.girth + h.girthPerMana * mana;
  life.points = Math.min(most, life.points + Math.max(0, most - life.most));
  life.most = most;
  life.size = 2.6 * girth;
  place.scale.set(girth, girth, girth);
}

const canStand = (world: World, h: HoarderData, to: Flat): boolean => landOf(world).depthAt(to.x, to.z) <= h.wades && !onCastle(world, to, 2);

/** Goes to the nearest loose mana, or wanders round its home. Deep water and castles are in its way. */
function walk(world: World, h: HoarderData, at: { x: number; z: number }, dt: number): void {
  const meal = world.tick < h.lostUntil ? undefined : nearestMeal(world, h, at);
  const to = meal ?? h.goal, next = { x: at.x, z: at.z };
  const there = moveTo(next, to, h.speed * dt);
  // One that a castle or a flood came down on may walk out of it.
  if (!canStand(world, h, next) && canStand(world, h, at)) {
    h.lostUntil = world.tick + Math.round(8 / dt);
    wander(world, h);
    return;
  }
  at.x = next.x;
  at.z = next.z;
  if (meal === undefined && there) wander(world, h);
}

function wander(world: World, h: HoarderData): void {
  const angle = world.random() * 2 * Math.PI, far = Math.sqrt(world.random()) * h.roams;
  h.goal.set(h.home.x + sameSin(angle) * far, 0, h.home.z + sameCos(angle) * far);
}

function nearestMeal(world: World, h: HoarderData, at: Flat): Flat | undefined {
  let best: Flat | undefined, least = h.smells;
  for (const e of world.query(Globe, Purse)) {
    const { position } = world.need(e, Transform), d = flat(at, position);
    if (d >= least || world.need(e, Purse).mana === 0 || !canStand(world, h, position)) continue;
    best = position;
    least = d;
  }
  return best;
}

function eat(world: World, h: HoarderData, e: Entity, at: { x: number; y: number; z: number }): void {
  const purse = world.need(e, Purse);
  for (const g of world.query(Globe, Purse)) {
    const globe = world.need(g, Globe), { position } = world.need(g, Transform);
    // Not out of the air, nor what something else has emptied in this tick.
    if (globe.fall > 0 || world.need(g, Purse).mana === 0) continue;
    if (flat(at, position) > MOUTH * (h.girth + h.girthPerMana * purse.mana)) continue;
    const mana = takeMana(world, g, Infinity);
    purse.mana += mana;
    world.emit(Eaten, { owner: globe.owner, mana, at: position.clone() });
    world.despawn(g);
  }
}

/** Lays up to so many eggs behind it, and returns how many. */
function lay(world: World, h: HoarderData, e: Entity, at: { x: number; y: number; z: number }, count: number): number {
  if (count <= 0) return 0;
  const turn = world.random() * 2 * Math.PI, place = Transform.schema.position.create();
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * 2 * Math.PI, x = at.x + sameSin(angle) * 4, z = at.z + sameCos(angle) * 4;
    const mana = takeMana(world, e, h.eggMana);
    world.instantiate(h.egg, Transform.with({ position: place.clone().set(x, landOf(world).groundAt(x, z), z) }), Purse.with({ mana }));
  }
  world.emit(EggsLaid, { count, at: place.set(at.x, at.y, at.z) });
  return count;
}

/** Attacks the nearest wizard in sight with all that it has learned. Returns false when there is none. */
function attack(world: World, h: HoarderData, e: Entity, place: DataOf<typeof Transform.schema>, mana: number): boolean {
  const at = place.position, prey = nearestPrey(world, at, h.sees);
  if (prey === 0) return false;
  const to = world.need(prey, Transform).position, far = flat(at, to);
  setYaw(place.rotation, sameAtan2(to.x - at.x, to.z - at.z));
  // Each of its weapons has its own beat, a little apart for each hoarder.
  const due = (every: number): boolean => (world.tick + e * 7) % Math.max(1, Math.round(every / world.dt)) === 0;
  const from = { x: at.x, y: at.y + EYES * place.scale.y, z: at.z };
  if (due(h.fireEvery) && far < contentOf(world).content.get(ShotKind, h.fire).range) fireShot(world, h.fire, NOBODY, e, from, prey);
  if (mana >= h.arcAt && due(h.arcEvery) && far < h.arcReach) lightning(world, e, from, prey, h.arcHarm);
  if (mana >= h.rockAt && due(h.rockEvery)) dropRock(world, h.rock, NOBODY, to);
  return true;
}

export const eggSystem = defineSystem({
  name: 'eggs',
  stage: 'step',
  after: ['hoarders'],
  run(world, dt) {
    for (const e of world.query(Egg, Life, Purse)) {
      const egg = world.need(e, Egg), at = world.need(e, Transform).position;
      at.y = landOf(world).groundAt(at.x, at.z);
      if (egg.at === 0) egg.at = world.tick + Math.round(egg.hatches / dt);
      if (world.need(e, Life).points <= 0 || world.tick < egg.at) continue;
      world.instantiate(egg.creature, Transform.with({ position: at.clone() }), Purse.with({ mana: takeMana(world, e, Infinity) }));
      world.emit(EggHatched, { at: at.clone() });
      world.despawn(e);
    }
  },
});
