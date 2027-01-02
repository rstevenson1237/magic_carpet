// Runs the model contract's checks on this game's module. The rules are in .claude/skills/model-contract/SKILL.md.
// A rule under "exceptions" in contracts.json is expected to fail. If it passes, take the exception out.

import { describe, it } from 'vitest';
import { modelChecks } from 'display-engine/contracts/model/checks';
import contracts from '../contracts.json';
import { content } from './content.gen.ts';
import { models } from './model.ts';

const exceptions: Record<string, string> = contracts['model'].exceptions;

describe('the model makers', () => {
  for (const c of modelChecks) {
    const run = c.rule in exceptions ? it.fails : it;
    run(`${c.rule} ${c.name}`, () => c.run({ makers: models, content }), 60_000);
  }
});
