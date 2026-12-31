// Shaping land: the tools that raise it or dig it, and the water that runs into what they dig.

import {
  defineEvent, defineKind, defineSystem, sameCos, sameSin, t, type DataOf, type Entity, type World,
} from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { fixedSquares } from './castle.ts';
import { LandRef, landOf, landRules, saveLand, type Stroke } from './land.ts';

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
  /** Metres from sea level that it does not dig below, when that is higher than the land's own limit. */
  floor: t.num(-1000),
});
export type LandTool = DataOf<typeof LandToolKind.schema>;

/** Raised when a tool changed the land. */
export const LandShaped = defineEvent('land-shaped', { tool: t.str(), by: t.entity(), at: t.vec3(), posts: t.int() });

/** The line that a tool draws on the land, for a wizard looking `yaw` and aiming at `at`. */
export function strokeOf(tool: LandTool, at: { x: number; z: number }, yaw: number): Omit<Stroke, 'lowest' | 'highest'> {
  const s = sameSin(yaw), c = sameCos(yaw), half = tool.length / 2;
  const x = (tool.across ? -c : s) * half, z = (tool.across ? s : c) * half;
  return { ax: at.x - x, az: at.z - z, bx: at.x + x, bz: at.z + z, radius: tool.radius, flat: tool.flat, change: tool.change };
}

/** Uses a tool at a place on the land. The ground under castles stays as it is. */
export function shapeLand(world: World, by: Entity, tool: string, at: { x: number; z: number }, yaw: number): void {
  const land = landOf(world);
  const { lowest, highest } = landRules(world);
  const record = contentOf(world).content.get(LandToolKind, tool);
  const stroke = strokeOf(record, at, yaw);
  const posts = land.shape({ ...stroke, lowest: Math.max(lowest, record.floor), highest, fixed: fixedSquares(world) });
  if (posts === 0) return;
  const place = LandShaped.schema.at.create().set(at.x, land.groundAt(at.x, at.z), at.z);
  world.emit(LandShaped, { tool, by, at: place, posts });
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
