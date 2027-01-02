// Castles draw in their owner's mana. A globe that a wizard has claimed, lying near the walls of their castle, rolls to it over land or
// water, and the castle takes it in at the wall. At a full castle it waits there until the castle grows. Balloons bring home the rest (docs/PLAN.md, "The castle").

import { defineSystem, Transform } from 'display-engine/core';
import { Banked } from './balloons.ts';
import { castleOf, castleRules, halfOf, roomIn } from './castle.ts';
import { Globe, NOBODY, Purse, takeMana } from './mana.ts';

export const intakeSystem = defineSystem({
  name: 'intake',
  stage: 'after',
  after: ['globes', 'balloons'],
  run(world, dt) {
    const { intake, intakeSpeed } = castleRules(world);
    for (const e of world.query(Globe, Purse)) {
      const globe = world.need(e, Globe);
      // A balloon may have emptied it in this tick, and Gather pulls harder than a castle.
      if (globe.owner === NOBODY || world.need(e, Purse).mana === 0 || world.tick < globe.pulledUntil) continue;
      const home = castleOf(world, globe.owner), at = world.need(e, Transform).position;
      const x = home === undefined ? 0 : home.at.x - at.x, z = home === undefined ? 0 : home.at.z - at.z;
      // Metres from the wall, below 0 inside it.
      const out = Math.max(Math.abs(x), Math.abs(z)) - (home === undefined ? 0 : halfOf(world, home.castle));
      // It starts to roll once it lies still, and may then drop down a slope on its way.
      if (home === undefined || out > intake || (!globe.drawn && globe.fall > 0)) {
        globe.drawn = false;
        continue;
      }
      globe.drawn = true;
      const far = Math.sqrt(x * x + z * z), step = intakeSpeed * dt;
      if (out > step) {
        at.x += (x / far) * step;
        at.z += (z / far) * step;
        continue;
      }
      const mana = takeMana(world, e, roomIn(world, home.e));
      if (mana === 0) continue;
      world.need(home.e, Purse).mana += mana;
      world.emit(Banked, { owner: globe.owner, mana, by: 'castle', at: at.clone() });
      if (world.need(e, Purse).mana === 0) world.despawn(e);
    }
  },
});
