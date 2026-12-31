// Gather: pulls the free globes near a wizard, and their own, into one large globe. If any of them was free, the large one is free too, so
// one hit of Claim takes it all, whoever casts it.

import { defineSystem, Transform, type Entity, type World } from 'display-engine/core';
import { Globe, NOBODY, Purse, takeMana } from './mana.ts';
import { type Spell } from './spells.ts';
import { Wizard } from './wizard.ts';

/** Metres a second that a globe flies, and metres from the middle at which it has arrived. */
const PACE = 45, ARRIVED = 1;

/** Starts to pull. The globes meet under the wizard. */
export function gather(world: World, spell: Spell, e: Entity): string | undefined {
  const { player } = world.need(e, Wizard), middle = world.need(e, Transform).position;
  let found = 0;
  for (const g of world.query(Globe, Purse)) {
    const globe = world.need(g, Globe), at = world.need(g, Transform).position;
    const x = at.x - middle.x, z = at.z - middle.z;
    if ((globe.owner !== NOBODY && globe.owner !== player) || x * x + z * z > spell.radius * spell.radius) continue;
    found += 1;
    globe.pulledUntil = world.tick + Math.round(spell.lasts / world.dt);
    globe.pulledBy = player;
    globe.pullTo.set(middle.x, 0, middle.z);
    globe.drawn = globe.ashore = false;
    globe.adrift = 0;
  }
  return found === 0 ? 'nothing-near' : undefined;
}

export const gatherSystem = defineSystem({
  name: 'gather',
  stage: 'after',
  after: ['balloons', 'intake', 'wash'],
  run(world, dt) {
    /** The first globe to reach each middle. The others go into it. */
    const heaps: Entity[] = [];
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe), at = world.need(e, Transform).position;
      if (world.tick >= globe.pulledUntil || world.need(e, Purse).mana === 0) continue;
      if (globe.owner !== NOBODY && globe.owner !== globe.pulledBy) {
        // A rival claimed it on the way.
        globe.pulledUntil = 0;
        continue;
      }
      const x = globe.pullTo.x - at.x, z = globe.pullTo.z - at.z, far = Math.sqrt(x * x + z * z);
      const k = far <= PACE * dt ? 1 : (PACE * dt) / far;
      at.x += x * k;
      at.z += z * k;
      if (far * (1 - k) > ARRIVED) continue;
      const heap = heaps.find((h) => {
        const other = world.need(h, Globe);
        return other.pulledBy === globe.pulledBy && other.pullTo.x === globe.pullTo.x && other.pullTo.z === globe.pullTo.z;
      });
      if (heap === undefined) {
        heaps.push(e);
        continue;
      }
      world.need(heap, Purse).mana += takeMana(world, e, Infinity);
      if (globe.owner === NOBODY) world.need(heap, Globe).owner = NOBODY;
      world.despawn(e);
    }
  },
});
