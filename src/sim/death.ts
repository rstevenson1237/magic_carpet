// What happens to a creature with no life left: it goes, and the mana it held falls as a globe.

import { defineEvent, defineSystem, t, Transform } from 'display-engine/core';
import { Life } from './bolts.ts';
import { dropGlobe, Purse, takeMana } from './mana.ts';

export const Slain = defineEvent('creature-slain', { mana: t.int(), at: t.vec3() });

export const deathSystem = defineSystem({
  name: 'death',
  stage: 'step',
  after: ['bolts'],
  run(world) {
    for (const e of world.query(Life)) {
      if (world.need(e, Life).points > 0) continue;
      const at = world.need(e, Transform).position;
      const mana = world.has(e, Purse) ? takeMana(world, e, Infinity) : 0;
      if (mana > 0) dropGlobe(world, at, mana);
      world.emit(Slain, { mana, at: at.clone() });
      world.despawn(e);
    }
  },
});
