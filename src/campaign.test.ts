// The scripted player finishes levels 4 to 8 (docs/PLAN.md, phase 7). `npm test` plays each once as it is and once with balloons alone, and
// `npm run levels` plays all eight more often. Levels 1 to 3 have tests of their own.

import { expect, it } from 'vitest';
import { describeRuns, LEVELS, playLevel } from './campaign.ts';

for (const level of LEVELS.slice(3)) {
  for (const balloonsAlone of [false, true]) {
    it(`${level} is won${balloonsAlone ? ' with balloons alone' : ''}, and holds its mana`, { timeout: 300_000 }, async () => {
      const run = await playLevel(level, 1, balloonsAlone);
      console.log(describeRuns([run]));
      expect(run.winner).toBe(0);
      expect(run.manaHeld).toBe(true);
      if (balloonsAlone) expect(run.drawn).toBe(0);
    });
  }
}
