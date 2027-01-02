// The game's rules, as systems. Everything listed here runs inside fixed ticks and is the same in the browser and in Node:
// change state only from commands, other state and `world.random()`, and use the `same*` maths from display-engine/core.

import { type Plugin } from 'display-engine/core';
import { Balloon, balloonSystem, Banked, launchSystem } from './balloons.ts';
import { Bolt, BoltHit, boltSystem, Mirrored } from './bolts.ts';
import { Burrower, burrowerSystem, Surfaced } from './burrower.ts';
import { Castle, CastleLevelKind, CastleRingKind, CastleRaised, CastleRulesKind, Crushed, Keepstone, KeepstoneLost, keepstoneSystem } from './castle.ts';
import { LevelClock } from './clock.ts';
import { Cinderwing, CinderwingHunts, CinderwingLost, cinderwingSystem } from './cinderwing.ts';
import { BalloonLost, deathSystem, Slain } from './death.ts';
import { Difficulty, DifficultyKind, difficultySystem, SetDifficulty } from './difficulty.ts';
import { ArcStruck, Grappled, Siphoned } from './duel.ts';
import { Eruption, EruptionComing, eruptionSystem } from './eruption.ts';
import { Carpet, Fly, flySystem, steerSystem } from './flight.ts';
import { gatherSystem } from './gather.ts';
import { Gulls, gullSystem } from './gulls.ts';
import { BalanceNear, BalanceRestored, Goal, goalSystem } from './goal.ts';
import { Creature, Hurt, Life, Shrugged, Struck } from './harm.ts';
import { Eaten, Egg, EggHatched, EggsLaid, eggSystem, Hoarder, hoarderSystem } from './hoarder.ts';
import { intakeSystem } from './intake.ts';
import { IslandGen, Land } from './island.ts';
import { LandEdits, LandRef, LandRulesKind } from './land.ts';
import { BalloonLook, CarpetLook, CastleLook, ClothKind, GlobeLook, Groves, HouseLook, Sea, SignsKind, Figure, StoneLook, SurfaceKind } from './looks.ts';
import { Maw, MawGathers, mawSystem } from './maw.ts';
import { Claimed, Globe, globeSystem, Purse } from './mana.ts';
import { MindKind, Rival, rivalSystem } from './mind.ts';
import { Mirage, MirageCame, mirageSystem } from './mirage.ts';
import { CastleShaken, LandShaped, LandToolKind, waterSystem } from './shaping.ts';
import { Fish, fishSystem, Shoal, shoalSystem } from './shoal.ts';
import { seatSystem, TakeSeat } from './seats.ts';
import { Shot, ShotHit, ShotKind, shotSystem } from './shots.ts';
import { archerSystem, CastleBroken, CastleHurt, siegeSystem } from './siege.ts';
import { Sleeper, SleeperSettled, SleeperWoke, sleeperSystem } from './sleeper.ts';
import { Rock, RockLanded, skyfallSystem, squallSystem, Storm, StormStruck } from './sky.ts';
import { castSystem, Choose, chooseSystem, Hands, SpellCast, SpellKind } from './spells.ts';
import { Stinger, stingerSystem, Swarm, swarmSystem } from './stingers.ts';
import { Stone, stoneSystem, StoneVisited } from './stones.ts';
import { Tide, TideRises, TideStands, tideSystem } from './tide.ts';
import { Grave, riseSystem, Soldier, soldierSystem, UndeadFell, UndeadKind, UndeadRose } from './undead.ts';
import { House, HouseClaimed, HouseLost, houseSystem, HouseWavers } from './village.ts';
import { Warden, wardenSystem } from './warden.ts';
import { washSystem, WaterRulesKind } from './water.ts';
import { Body, bodySystem, Caster, refillSystem, Refused, Wizard, WizardBack, WizardFell, WizardHome } from './wizard.ts';
import { HearsKind, ScoreKind } from './sounds.ts';
import { FriendKind } from './friend.ts';

/** The game's plugin: every component, command, generator and system it adds. content.config.ts and the page both list it. */
export const game: Plugin = {
  name: 'game',
  requires: ['scene', 'procgen', 'effects'],
  components: [
    Land, Wizard, Caster, Carpet, Hands, Purse, Globe, Life, Bolt, Keepstone, Castle, Balloon, Shoal, Fish, Goal,
    Body, Creature, Burrower, Shot, Rock, Storm, Rival, Eruption, Stone,
    Gulls, Swarm, Stinger, Hoarder, Egg, Mirage, Warden, House, Soldier, Grave, Maw, Cinderwing, Sleeper, Tide,
    Sea, CarpetLook, GlobeLook, CastleLook, BalloonLook, StoneLook, HouseLook, Figure, Groves,
  ],
  commands: [Fly, Choose, SetDifficulty, TakeSeat],
  events: [LandShaped, CastleShaken, SpellCast, Refused, BoltHit, Claimed, Slain, CastleRaised, KeepstoneLost, Banked, BalanceRestored, BalanceNear,
    Hurt, Struck, ShotHit, CastleHurt, CastleBroken, Crushed, BalloonLost, WizardFell, WizardBack, RockLanded, StormStruck, Surfaced,
    ArcStruck, Grappled, Siphoned, Mirrored, EruptionComing, WizardHome, StoneVisited,
    Shrugged, Eaten, EggsLaid, EggHatched, MirageCame, HouseClaimed, HouseWavers, HouseLost, UndeadRose, UndeadFell,
    MawGathers, CinderwingHunts, CinderwingLost, SleeperWoke, SleeperSettled, TideRises, TideStands],
  resources: [LandRef, LandEdits, LevelClock, Difficulty],
  kinds: [LandRulesKind, LandToolKind, SpellKind, CastleRulesKind, CastleLevelKind, CastleRingKind, ShotKind, WaterRulesKind, MindKind, UndeadKind, DifficultyKind, SurfaceKind, ClothKind, SignsKind, HearsKind, ScoreKind, FriendKind],
  generators: [IslandGen],
  systems: [
    difficultySystem, seatSystem, steerSystem, chooseSystem, rivalSystem, launchSystem,
    flySystem, castSystem, keepstoneSystem, boltSystem, burrowerSystem, hoarderSystem, eggSystem, mirageSystem, wardenSystem, swarmSystem, stingerSystem, gullSystem, mawSystem, cinderwingSystem, sleeperSystem, soldierSystem, archerSystem, shotSystem, skyfallSystem, squallSystem, eruptionSystem, siegeSystem,
    stoneSystem, riseSystem, houseSystem,
    deathSystem, shoalSystem, fishSystem,
    globeSystem, balloonSystem, intakeSystem, washSystem, gatherSystem, goalSystem, bodySystem, refillSystem, tideSystem, waterSystem,
  ],
};
