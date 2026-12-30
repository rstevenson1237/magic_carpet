// The game's rules, as systems. There are none yet: phase 0 loads an empty island. Everything listed here runs inside
// fixed ticks and is the same in the browser and in Node: change state only from commands, other state and
// `world.random()`, and use the `same*` maths from display-engine/core.

import { type Plugin } from 'display-engine/core';
import { IslandGen } from './island.ts';

/** The game's plugin: every component, command, generator and system it adds. content.config.ts and the page both list it. */
export const game: Plugin = {
  name: 'game',
  requires: ['scene', 'procgen'],
  generators: [IslandGen],
};
