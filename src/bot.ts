// The scripted player. It plays a level as a person does, by commands alone, and is the proof that the level can be won. How it decides is
// in sim/mind.ts, which also flies the rivals.

import { type Sim } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Carpet, Fly } from './sim/flight.ts';
import { decide, MindKind } from './sim/mind.ts';
import { Choose, Hands } from './sim/spells.ts';
import { Caster, Wizard } from './sim/wizard.ts';

/** Sends the scripted player's commands for the next tick, when it is time to decide again. `mind` names how it plays. */
export function playAsBot(sim: Sim, player = 0, mind = 'scripted'): void {
  const { world } = sim, how = contentOf(world).content.get(MindKind, mind);
  if (world.tick % Math.max(1, Math.round(how.every / world.dt)) !== 0) return;
  for (const e of world.query(Wizard, Carpet, Hands, Caster)) {
    if (world.need(e, Wizard).player !== player) continue;
    const { fly, hold } = decide(world, e, how);
    if (hold !== undefined) sim.send(Choose, hold, { player });
    sim.send(Fly, fly, { player });
  }
}
