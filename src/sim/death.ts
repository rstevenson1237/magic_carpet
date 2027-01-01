// What happens to a creature or a balloon with no life left: it goes, and the mana it held falls as a globe that anyone can claim.

import { defineEvent, defineSystem, t, Transform } from 'display-engine/core';
import { Balloon } from './balloons.ts';
import { Castle, castleRules } from './castle.ts';
import { Life } from './harm.ts';
import { dropGlobe, Purse, takeMana } from './mana.ts';
import { Soldier, UndeadFell } from './undead.ts';
import { Wizard } from './wizard.ts';

export const Slain = defineEvent('creature-slain', { mana: t.int(), at: t.vec3() });

/** Raised when a balloon is shot down. */
export const BalloonLost = defineEvent('balloon-lost', { owner: t.int(), mana: t.int(), at: t.vec3() });

export const deathSystem = defineSystem({
  name: 'death',
  stage: 'step',
  after: ['bolts', 'shots', 'keepstone', 'skyfall', 'squall', 'burrowers', 'hoarders', 'mirages', 'wardens', 'maws', 'cinderwings', 'sleepers'],
  run(world) {
    for (const e of world.query(Life)) {
      // A wizard comes back: see `bodySystem`.
      if (world.need(e, Life).points > 0 || world.has(e, Wizard)) continue;
      const at = world.need(e, Transform).position;
      const mana = world.has(e, Purse) ? takeMana(world, e, Infinity) : 0;
      if (mana > 0) dropGlobe(world, at, mana);
      const balloon = world.get(e, Balloon), castle = world.get(balloon?.home ?? 0, Castle);
      if (balloon === undefined) world.emit(Slain, { mana, at: at.clone() });
      else world.emit(BalloonLost, { owner: balloon.owner, mana, at: at.clone() });
      const soldier = world.get(e, Soldier);
      if (soldier !== undefined) world.emit(UndeadFell, { owner: soldier.owner, at: at.clone() });
      castle?.waiting.push(world.tick + Math.round(castleRules(world).newBalloon / world.dt));
      world.despawn(e);
    }
  },
});
