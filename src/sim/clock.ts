// How long this level has been played. The world's own tick goes on counting from one level to the next, so whatever a level does at a time of its
// own, such as a tide or a first raid, must ask here.

import { defineResource, t, type World } from 'display-engine/core';

export const LevelClock = defineResource('LevelClock', { start: t.int(0).state() });

/** Starts the level's time from now. */
export const startClock = (world: World): void => { world.resource(LevelClock).start = world.tick; };

/** Ticks since this level started. */
export const levelTick = (world: World): number => world.tick - world.resource(LevelClock).start;

/** Seconds since this level started. */
export const levelTime = (world: World): number => levelTick(world) * world.dt;
