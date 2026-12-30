// Shaping land: what each hand holds, where it points, and the tick that changes the land. Phase 1 has two plain tools to try the
// feel. The spells that dig and raise, with their costs, come in phase 3.

import {
  defineComponent, defineEvent, defineKind, defineSystem, sameCos, sameSin, t, Transform, type DataOf, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Carpet, Wizard, type CarpetData } from './flight.ts';
import { LandRef, landOf, landRules, saveLand, type LandGrid, type Stroke } from './land.ts';

/** A tool that raises land or digs it. */
export const LandToolKind = defineKind('land-tool', {
  /** Metres to raise the land by, or to dig when below 0. */
  change: t.num(-4),
  /** Metres from the middle line to the edge, and the share of that which gets the whole change. */
  radius: t.num(10),
  flat: t.num(0.5),
  /** Metres from one end of the middle line to the other. */
  length: t.num(28),
  /** False: the line runs away from the wizard. True: it lies across their way. */
  across: t.bool(false),
  /** Metres it reaches. */
  range: t.num(90),
  /** Seconds before the same hand can do it again. */
  wait: t.num(0.5),
  /** The colour of its outline on the land. */
  color: t.color('#ffffff'),
});
export type LandTool = DataOf<typeof LandToolKind.schema>;

export const Hands = defineComponent('Hands', {
  left: t.ref('land-tool'),
  right: t.ref('land-tool'),
  /** The first tick in which each hand can act again. */
  leftReady: t.int().state(),
  rightReady: t.int().state(),
});

/** Raised when a tool changed the land. */
export const LandShaped = defineEvent('land-shaped', { tool: t.str(), by: t.entity(), at: t.vec3(), posts: t.int() });

/** Metres between looks along the line of sight. */
const STRIDE = 2;

/** Where a look from a carpet meets the land or water, or the ground below the end of its range. */
export function aimAt(land: LandGrid, from: { x: number; y: number; z: number }, eye: number, yaw: number, pitch: number, range: number):
{ x: number; z: number } {
  const level = sameCos(pitch);
  const dx = sameSin(yaw) * level, dy = sameSin(pitch), dz = sameCos(yaw) * level;
  const y0 = from.y + eye;
  const under = (s: number): boolean => y0 + dy * s <= land.surfaceAt(from.x + dx * s, from.z + dz * s);
  let near = 0, far = range;
  for (let s = STRIDE; s <= range; s += STRIDE) {
    if (under(s)) { far = s; break; }
    near = s;
  }
  for (let i = 0; i < 5; i++) {
    const middle = (near + far) / 2;
    if (under(middle)) far = middle;
    else near = middle;
  }
  return { x: from.x + dx * far, z: from.z + dz * far };
}

/** The line that a tool draws on the land, for a wizard looking `yaw` and aiming at `at`. */
export function strokeOf(tool: LandTool, at: { x: number; z: number }, yaw: number): Omit<Stroke, 'lowest' | 'highest'> {
  const s = sameSin(yaw), c = sameCos(yaw), half = tool.length / 2;
  const x = (tool.across ? -c : s) * half, z = (tool.across ? s : c) * half;
  return { ax: at.x - x, az: at.z - z, bx: at.x + x, bz: at.z + z, radius: tool.radius, flat: tool.flat, change: tool.change };
}

export const shapeSystem = defineSystem({
  name: 'shape-land',
  stage: 'step',
  after: ['fly'],
  run(world) {
    for (const e of world.query(Wizard, Carpet, Hands)) {
      const hands = world.need(e, Hands);
      const carpet = world.need(e, Carpet);
      if (carpet.want.leftHand && world.tick >= hands.leftReady) hands.leftReady = use(world, e, hands.left, carpet);
      if (carpet.want.rightHand && world.tick >= hands.rightReady) hands.rightReady = use(world, e, hands.right, carpet);
    }
  },
});

/** Uses a tool where the wizard looks, and returns the tick in which it can be used again. */
function use(world: World, e: number, id: string, carpet: CarpetData): number {
  const { content } = contentOf(world);
  if (!content.has(LandToolKind, id)) return world.tick;
  const tool = content.get(LandToolKind, id);
  const land = landOf(world);
  const { yaw, pitch } = carpet.want;
  const at = aimAt(land, world.need(e, Transform).position, carpet.eye, yaw, pitch, tool.range);
  const { lowest, highest } = landRules(world);
  const posts = land.shape({ ...strokeOf(tool, at, yaw), lowest, highest });
  if (posts > 0) {
    const place = LandShaped.schema.at.create().set(at.x, land.groundAt(at.x, at.z), at.z);
    world.emit(LandShaped, { tool: id, by: e, at: place, posts });
  }
  return world.tick + Math.max(1, Math.round(tool.wait / world.dt));
}

/** Runs water into new low ground, then brings the save up to date. After everything that changes land. */
export const waterSystem = defineSystem({
  name: 'water',
  stage: 'after',
  run(world) {
    const land = world.resource(LandRef).grid;
    if (land === undefined) return;
    const { floodEvery, floodCells } = landRules(world);
    if (world.tick % Math.max(1, floodEvery) === 0) land.flood(floodCells);
    saveLand(world, land);
  },
});
