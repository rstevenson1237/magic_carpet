// Village houses. Each stands on a stone footing and holds mana that counts in the level's total. A house that a wizard has claimed gives them a
// little of it every minute. Fire or a flood destroys a house, and what it still held falls as globes that anyone can claim.

import { defineComponent, defineEvent, defineSystem, sameCos, sameSin, t, Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { landOf } from './land.ts';
import { dropGlobe, Globe, NOBODY, Purse, takeMana } from './mana.ts';
import { flat } from './seek.ts';

export const House = defineComponent('House', {
  /** Metres from its middle that a shot hits, and metres up to that middle. */
  size: t.num(4.5),
  middle: t.num(4.5),
  /** Health at the start, and how much comes back in a second once it has had no harm for 10 seconds. */
  most: t.num(60),
  mends: t.num(2),
  /** What it gives its owner, and seconds between two gifts. */
  gives: t.int(2),
  every: t.num(60),
  /** Claims that it takes to win it from a rival, and seconds after which it forgets one. */
  loyal: t.int(3),
  forgets: t.num(10),
  /** The depth of water in metres that its footing stands in, and the harm in a second of deeper water. */
  stands: t.num(1.5),
  drowns: t.num(20),
  /** The most mana in each globe that it spills. */
  spillGlobe: t.int(20),

  health: t.num(60).state(),
  owner: t.int(NOBODY).state(),
  /** Who last cast Claim on it without winning it yet, how often, and when. */
  claimant: t.int(NOBODY).state(),
  claims: t.int(0).state(),
  claimedAt: t.int(0).state(),
  hurtAt: t.int(-100000).state(),
  /** The tick of its next gift, and the globe of the last one. */
  next: t.int(0).state(),
  gift: t.entity(),
  /** Once undead have burned it down: the kind that rises from it, for which player, and until which tick. */
  raises: t.ref('undead', '').state(),
  raisesFor: t.int(NOBODY).state(),
  raisesUntil: t.int(0).state(),
});
type HouseData = DataOf<typeof House.schema>;

/** Raised when a house changes sides. `from` is who had it, or -1. */
export const HouseClaimed = defineEvent('house-claimed', { player: t.int(), from: t.int(), at: t.vec3() });

/** Raised for a claim on a rival's house that needs `left` more. */
export const HouseWavers = defineEvent('house-wavers', { player: t.int(), owner: t.int(), left: t.int(), at: t.vec3() });

/** Raised when a house is destroyed and spills `mana`. */
export const HouseLost = defineEvent('house-lost', { owner: t.int(), flooded: t.bool(), mana: t.int(), at: t.vec3() });

/** True when a house is not a player's own. Nobody's fire, such as a meteor's, burns any house. */
export const isFoeHouse = (house: HouseData, by: number): boolean => house.health > 0 && (by === NOBODY || house.owner !== by);

/** Burns or batters a house. */
export function harmHouse(world: World, e: Entity, amount: number): void {
  const house = world.need(e, House);
  house.health = Math.max(0, house.health - amount);
  house.hurtAt = world.tick;
}

/** One Claim on a house: it wins a free one at once, and a rival's after as many as the house is loyal. */
export function claimHouse(world: World, e: Entity, player: number): void {
  const house = world.need(e, House), at = world.need(e, Transform).position;
  if (house.claimant !== player || (world.tick - house.claimedAt) * world.dt > house.forgets) house.claims = 0;
  house.claimant = player;
  house.claimedAt = world.tick;
  house.claims += 1;
  const left = house.owner === NOBODY ? 0 : house.loyal - house.claims;
  if (left > 0) {
    world.emit(HouseWavers, { player, owner: house.owner, left, at: at.clone() });
    return;
  }
  world.emit(HouseClaimed, { player, from: house.owner, at: at.clone() });
  house.owner = player;
  house.claimant = NOBODY;
  house.claims = 0;
  house.next = world.tick + Math.round(house.every / world.dt);
}

export const houseSystem = defineSystem({
  name: 'houses',
  stage: 'step',
  after: ['bolts', 'shots', 'skyfall', 'squall', 'eruptions', 'rising'],
  run(world, dt) {
    if (world.query(House).size === 0) return;
    const land = landOf(world);
    for (const e of world.query(House, Purse)) {
      const house = world.need(e, House), at = world.need(e, Transform).position;
      at.y = land.groundAt(at.x, at.z);
      const flooded = land.depthAt(at.x, at.z) > house.stands;
      if (flooded) harmHouse(world, e, house.drowns * dt);
      else if ((world.tick - house.hurtAt) * dt > 10) house.health = Math.min(house.most, house.health + house.mends * dt);
      if (house.health <= 0) fall(world, e, house, at, flooded);
      else if (house.owner !== NOBODY && world.tick >= house.next) give(world, e, house, at);
    }
  },
});

/** Gives its owner some of its mana, on top of the last gift when that still lies there, so that gifts do not pile up as many globes. */
function give(world: World, e: Entity, house: HouseData, at: { x: number; y: number; z: number }): void {
  house.next = world.tick + Math.round(house.every / world.dt);
  const mana = takeMana(world, e, house.gives);
  if (mana === 0) return;
  const last = world.get(house.gift, Globe), lies = world.get(house.gift, Transform)?.position;
  const angle = (e % 8) * 0.8, place = Transform.schema.position.create().set(at.x + sameSin(angle) * 7, at.y + 3, at.z + sameCos(angle) * 7);
  if (last !== undefined && lies !== undefined && last.owner === house.owner && !last.drawn && flat(lies, place) < 2) {
    world.need(house.gift, Purse).mana += mana;
    return;
  }
  house.gift = world.instantiate('globe', Transform.with({ position: place }), Purse.with({ mana }), Globe.with({ owner: house.owner }));
}

function fall(world: World, e: Entity, house: HouseData, at: { x: number; y: number; z: number }, flooded: boolean): void {
  const over = landOf(world).surfaceAt(at.x, at.z);
  const { mana } = world.need(e, Purse), count = Math.ceil(mana / Math.max(1, house.spillGlobe)), turn = world.random();
  for (let i = 0; i < count; i++) {
    const part = takeMana(world, e, Math.ceil(world.need(e, Purse).mana / (count - i))), angle = ((i + turn) / count) * 2 * Math.PI;
    dropGlobe(world, { x: at.x + sameSin(angle) * 4, y: over + 4, z: at.z + sameCos(angle) * 4 }, part);
  }
  const at0 = Transform.schema.position.create().set(at.x, over, at.z);
  world.emit(HouseLost, { owner: house.owner, flooded, mana, at: at0 });
  world.despawn(e);
}
