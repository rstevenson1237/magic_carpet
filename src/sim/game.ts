// The game's rules, as systems. Everything listed here runs inside fixed ticks and is the same in the browser and in Node:
// change state only from commands, other state and `world.random()`, and use the `same*` maths from display-engine/core.

import { type Plugin } from 'display-engine/core';
import { Carpet, Fly, flySystem, steerSystem, Wizard } from './flight.ts';
import { IslandGen, Land } from './island.ts';
import { LandEdits, LandRef, LandRulesKind } from './land.ts';
import { CarpetLook, Sea } from './looks.ts';
import { Hands, LandShaped, LandToolKind, shapeSystem, waterSystem } from './shaping.ts';

/** The game's plugin: every component, command, generator and system it adds. content.config.ts and the page both list it. */
export const game: Plugin = {
  name: 'game',
  requires: ['scene', 'procgen'],
  components: [Land, Wizard, Carpet, Hands, Sea, CarpetLook],
  commands: [Fly],
  events: [LandShaped],
  resources: [LandRef, LandEdits],
  kinds: [LandRulesKind, LandToolKind],
  generators: [IslandGen],
  systems: [steerSystem, flySystem, shapeSystem, waterSystem],
};
