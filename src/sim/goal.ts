// Winning. A level names the mana that a castle must hold to restore the balance.

import { defineComponent, defineEvent, defineSystem, t, type DataOf, type World } from 'display-engine/core';
import { Castle } from './castle.ts';
import { levelTick } from './clock.ts';
import { Purse } from './mana.ts';

export const Goal = defineComponent('Goal', {
  /** The mana one castle must hold: at most 60% of the level's total, so that there is always enough. */
  target: t.int(100),
  /** The mana a castle must hold to grow to level 2. Each level after that needs twice as much, so this sets how high a castle must grow to hold the target. */
  first: t.int(4),
  /** The player who won, and the level's tick in which they did. -1 until then. */
  winner: t.int(-1).state(),
  wonAt: t.int(-1).state(),
  /** The share of the target at which everyone is warned about a castle, and the players it was given for. */
  warnAt: t.num(0.75),
  warned: t.list(t.int()).state(),
}, { args: ['target'] });

export const BalanceRestored = defineEvent('balance-restored', { player: t.int(), mana: t.int() });

/** Raised once for each player whose castle comes near the target. */
export const BalanceNear = defineEvent('balance-near', { player: t.int(), mana: t.int() });

const NONE: Readonly<DataOf<typeof Goal.schema>> = { target: 0, first: 0, winner: -1, wonAt: -1, warnAt: 1, warned: [] };

/** The level's goal. A level with none, such as the practice island, has a target of 0 and cannot be won. */
export function goalOf(world: World): Readonly<DataOf<typeof Goal.schema>> {
  const e = world.query(Goal).first();
  return e === 0 ? NONE : world.need(e, Goal);
}

export const goalSystem = defineSystem({
  name: 'goal',
  stage: 'after',
  after: ['balloons', 'intake'],
  run(world) {
    for (const e of world.query(Goal)) {
      const goal = world.need(e, Goal);
      if (goal.winner >= 0) continue;
      for (const c of world.query(Castle, Purse)) {
        const { mana } = world.need(c, Purse), { owner } = world.need(c, Castle);
        if (mana >= goal.target * goal.warnAt && !goal.warned.includes(owner)) {
          goal.warned.push(owner);
          world.emit(BalanceNear, { player: owner, mana });
        }
        if (mana < goal.target) continue;
        goal.winner = world.need(c, Castle).owner;
        goal.wonAt = levelTick(world);
        world.emit(BalanceRestored, { player: goal.winner, mana });
        break;
      }
    }
  },
});
