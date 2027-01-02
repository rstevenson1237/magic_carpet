// Which wizard the person at this computer flies: player 0, or in a match between two people the seat that the room gave them. Everything that draws or
// says something "for the player" asks here.

import { type Entity, type World } from 'display-engine/core';
import { Wizard } from '../sim/wizard.ts';

let seat = 0;

/** Takes the seat of a player's number, for all that follows. */
export const sitAt = (player: number): void => { seat = player; };

/** The wizard of the person at this computer, or 0 when the level has none. */
export function myWizard(world: World): Entity {
  for (const e of world.query(Wizard)) if (world.need(e, Wizard).player === seat) return e;
  return 0;
}
