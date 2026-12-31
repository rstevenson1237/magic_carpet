import { defineConfig } from 'vitest/config';

// Tests run in Node with no browser: the game's rules, played with the commands the page sends.
// Whole matches are played, which takes seconds: a build machine needed 8 for the scripted match.
const shared = { environment: 'node', testTimeout: 30_000 } as const;
const BALANCE = 'src/balance.*.test.ts';

export default defineConfig({
  test: {
    projects: [
      { test: { ...shared, name: 'rules', include: ['src/**/*.test.ts'], exclude: [BALANCE], sequence: { groupOrder: 0 } } },
      // These keep a processor busy for half a minute, so they wait until the tests that measure time are done.
      { test: { ...shared, name: 'balance', include: [BALANCE], sequence: { groupOrder: 1 } } },
    ],
  },
});
