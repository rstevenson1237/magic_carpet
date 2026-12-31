// A scripted player. It plays a level as a person does, by commands alone, and is the proof that the level can be won. It uses only
// maths that is the same everywhere, so every browser and Node see it play the same match.

import { sameAtan2, Transform, type DataOf, type Entity, type Sim, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { findTarget, Life } from './sim/bolts.ts';
import { castleOf, groundOf, hasLevel, keepstoneAt, manaFor } from './sim/castle.ts';
import { Carpet, Fly } from './sim/flight.ts';
import { Globe, Purse } from './sim/mana.ts';
import { aimAt, Choose, Hands, SpellKind } from './sim/spells.ts';
import { Caster, Wizard } from './sim/wizard.ts';

/** Ticks between two decisions: ten a second, as a quick person might. */
const EVERY = 3;
/** Metres it likes to fly above the ground, and to come within before it casts. */
const LIFT = 12, NEAR = 55;

interface Vec { x: number; y: number; z: number }
interface Plan {
  /** Where it goes and looks. */
  to: Vec;
  /** What it casts there, and the metres from which it does. */
  spell: 'spark' | 'claim' | 'keepstone' | undefined;
  within: number;
}

const flat = (a: Vec, b: Vec): number => {
  const x = a.x - b.x, z = a.z - b.z;
  return Math.sqrt(x * x + z * z);
};

function nearest(world: World, from: Vec, among: Iterable<Entity>): Vec | undefined {
  let best: Vec | undefined, least = Infinity;
  for (const e of among) {
    const { position } = world.need(e, Transform), d = flat(from, position);
    if (d < least) { best = position; least = d; }
  }
  return best;
}

/** The nearest place, looking outwards ring by ring, where a castle can stand. */
function site(world: World, player: number, from: Vec): Vec | undefined {
  const step = 20;
  for (let ring = 0; ring <= 25; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]] as const) {
        const x = from.x + dx * step, z = from.z + dz * step;
        if (Math.max(Math.abs(x), Math.abs(z)) < 400 && keepstoneAt(world, player, x, z).does === 'build') {
          return { x, y: groundOf(world).surfaceAt(x, z), z };
        }
      }
    }
  }
  return undefined;
}

function planFor(world: World, player: number, at: Vec): Plan {
  const home = castleOf(world, player);
  const free = nearest(world, at, world.query(Globe, Purse).entities().filter((e) => world.need(e, Globe).owner !== player));
  if (home === undefined) {
    const place = site(world, player, at);
    if (place !== undefined) return { to: place, spell: 'keepstone', within: NEAR };
  } else if (hasLevel(world, home.castle.level + 1)
    && world.need(home.e, Purse).mana >= manaFor(world, home.castle.level + 1)) {
    // It waits by the castle, where it recovers fastest, until it can pay.
    return { to: { x: home.at.x, y: groundOf(world).surfaceAt(home.at.x, home.at.z), z: home.at.z }, spell: 'keepstone', within: NEAR };
  }
  const prey = nearest(world, at, world.query(Life));
  if (free !== undefined && (prey === undefined || flat(at, free) < flat(at, prey) + 40)) return { to: free, spell: 'claim', within: 80 };
  if (prey !== undefined) return { to: prey, spell: 'spark', within: 70 };
  return { to: home?.at ?? at, spell: undefined, within: 0 };
}

/** Sends the scripted player's commands for the next tick, when it is time to decide again. */
export function playAsBot(sim: Sim, player = 0): void {
  const { world } = sim;
  if (world.tick % EVERY !== 0) return;
  for (const e of world.query(Wizard, Carpet, Hands, Caster)) {
    if (world.need(e, Wizard).player !== player) continue;
    const { position: at } = world.need(e, Transform), carpet = world.need(e, Carpet), hands = world.need(e, Hands);
    const plan = planFor(world, player, at);
    const hand = plan.spell === 'spark' ? 'left' : 'right';
    if (plan.spell !== undefined && hands[hand] !== plan.spell) sim.send(Choose, { hand, spell: plan.spell }, { player });
    sim.send(Fly, decide(world, player, at, carpet, plan), { player });
  }
}

function decide(world: World, player: number, at: Vec, carpet: DataOf<typeof Carpet.schema>, plan: Plan): DataOf<typeof Fly.schema> {
  const eye = { x: at.x, y: at.y + carpet.eye, z: at.z };
  const far = flat(plan.to, at);
  const yaw = sameAtan2(plan.to.x - eye.x, plan.to.z - eye.z), pitch = sameAtan2(plan.to.y - eye.y, far);
  let cast = plan.spell !== undefined && far < plan.within;
  if (cast && plan.spell === 'keepstone') {
    // Only when the look really lands where it is meant to: a hill may be in the way.
    const aim = aimAt(groundOf(world), at, carpet.eye, yaw, pitch, 90);
    const { does } = keepstoneAt(world, player, aim.x, aim.z);
    cast = does === 'build' || does === 'grow';
  } else if (cast) {
    cast = findTarget(world, contentOf(world).content.get(SpellKind, plan.spell!), player, eye, yaw, pitch) !== 0;
  }
  return {
    yaw, pitch,
    climb: Math.max(-1, Math.min(1, (LIFT - carpet.lift) / 5)),
    forward: far > plan.within * 0.6 ? 1 : 0.25,
    right: 0,
    leftHand: cast && plan.spell === 'spark',
    rightHand: cast && plan.spell !== 'spark',
  };
}
