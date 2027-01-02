// Who flies a wizard: a person or the computer. In a match between two people, each says so for their own wizard, and the computer takes the seat
// of one who has gone. It is a command, so that both computers, saves and replays do it in the same tick.

import { defineCommand, defineSystem, t } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { Carpet } from './flight.ts';
import { MindKind, Rival } from './mind.ts';
import { Hands } from './spells.ts';
import { Wizard } from './wizard.ts';

/** Sent for the wizard of the player who sends it. `mind` names how the computer flies it, and is empty for a person. */
export const TakeSeat = defineCommand('take-seat', { mind: t.str(''), name: t.str('') });

export const seatSystem = defineSystem({
  name: 'seats',
  stage: 'before',
  before: ['rivals'],
  run(world) {
    for (const { player, data: { mind, name } } of world.commands(TakeSeat)) {
      for (const e of world.query(Wizard, Carpet, Hands).entities()) {
        if (world.need(e, Wizard).player !== player) continue;
        const person = mind === '', { content } = contentOf(world);
        if (world.has(e, Rival)) world.remove(e, Rival);
        if (!person && content.has(MindKind, mind)) world.add(e, Rival, { mind, name });
        // People get a spell's help with near targets, and computers none (content/prefabs/world.kdl).
        world.need(e, Hands).aimHelp = person ? 1 : 0;
        // Whoever flew until now lets go of the buttons.
        Object.assign(world.need(e, Carpet).want, { forward: 0, right: 0, climb: 0, leftHand: false, rightHand: false });
      }
    }
  },
});
