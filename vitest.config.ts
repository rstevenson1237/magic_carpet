import { defineConfig } from 'vitest/config';

// Tests run in Node with no browser: the game's rules, played with the commands the page sends.
export default defineConfig({
  // Whole matches are played, which takes seconds: a build machine needed 8 for the scripted match.
  test: { include: ['src/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
