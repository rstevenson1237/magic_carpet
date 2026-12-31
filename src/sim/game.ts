// The game's rules, as systems. Everything listed here runs inside fixed ticks and is the same in the browser and in Node:
// change state only from commands, other state and `world.random()`, and use the `same*` maths from display-engine/core.

import { type Plugin } from 'display-engine/core';
import { Balloon, balloonSystem, Banked, launchSystem } from './balloons.ts';
import { Bolt, BoltHit, boltSystem, Life } from './bolts.ts';
import { Castle, CastleLevelKind, CastleRaised, CastleRulesKind, Keepstone, KeepstoneLost, keepstoneSystem } from './castle.ts';
import { deathSystem, Slain } from './death.ts';
import { Carpet, Fly, flySystem, steerSystem } from './flight.ts';
import { BalanceRestored, Goal, goalSystem } from './goal.ts';
import { IslandGen, Land } from './island.ts';
import { LandEdits, LandRef, LandRulesKind } from './land.ts';
import { BalloonLook, CarpetLook, CastleLook, GlobeLook, Sea } from './looks.ts';
import { Claimed, Globe, globeSystem, Purse } from './mana.ts';
import { LandShaped, LandToolKind, waterSystem } from './shaping.ts';
import { Fish, fishSystem, Shoal, shoalSystem } from './shoal.ts';
import { castSystem, Choose, chooseSystem, Hands, SpellCast, SpellKind } from './spells.ts';
import { Caster, refillSystem, Refused, Wizard } from './wizard.ts';

/** The game's plugin: every component, command, generator and system it adds. content.config.ts and the page both list it. */
export const game: Plugin = {
  name: 'game',
  requires: ['scene', 'procgen', 'effects'],
  components: [
    Land, Wizard, Caster, Carpet, Hands, Purse, Globe, Life, Bolt, Keepstone, Castle, Balloon, Shoal, Fish, Goal,
    Sea, CarpetLook, GlobeLook, CastleLook, BalloonLook,
  ],
  commands: [Fly, Choose],
  events: [LandShaped, SpellCast, Refused, BoltHit, Claimed, Slain, CastleRaised, KeepstoneLost, Banked, BalanceRestored],
  resources: [LandRef, LandEdits],
  kinds: [LandRulesKind, LandToolKind, SpellKind, CastleRulesKind, CastleLevelKind],
  generators: [IslandGen],
  systems: [
    steerSystem, chooseSystem, launchSystem,
    flySystem, castSystem, keepstoneSystem, boltSystem, deathSystem, shoalSystem, fishSystem,
    globeSystem, balloonSystem, goalSystem, refillSystem, waterSystem,
  ],
};
