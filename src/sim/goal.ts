// Winning. A level names the mana that a castle must hold to restore the balance.

import { defineComponent, defineEvent, defineSystem, t, type DataOf, type World } from 'display-engine/core';
import { Castle } from './castle.ts';
import { Purse } from './mana.ts';

export const Goal = defineComponent('Goal', {
  /** The mana one castle must hold: at most 60% of the level's total, so that there is always enough. */
  target: t.int(100),
  /** The player who won, and the tick in which they did. -1 until then. */
  winner: t.int(-1).state(),
  wonAt: t.int(-1).state(),
}, { args: ['target'] });

export const BalanceRestored = defineEvent('balance-restored', { player: t.int(), mana: t.int() });

const NONE: Readonly<DataOf<typeof Goal.schema>> = { target: 0, winner: -1, wonAt: -1 };

/** The level's goal. A level with none, such as the practice island, has a target of 0 and cannot be won. */
export function goalOf(world: World): Readonly<DataOf<typeof Goal.schema>> {
  const e = world.query(Goal).first();
  return e === 0 ? NONE : world.need(e, Goal);
}

export const goalSystem = defineSystem({
  name: 'goal',
  stage: 'after',
  after: ['balloons'],
  run(world) {
    for (const e of world.query(Goal)) {
      const goal = world.need(e, Goal);
      if (goal.winner >= 0) continue;
      for (const c of world.query(Castle, Purse)) {
        const { mana } = world.need(c, Purse);
        if (mana < goal.target) continue;
        goal.winner = world.need(c, Castle).owner;
        goal.wonAt = world.tick;
        world.emit(BalanceRestored, { player: goal.winner, mana });
        break;
      }
    }
  },
});
