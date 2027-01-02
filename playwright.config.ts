import { existsSync } from 'node:fs';
import { defineConfig, firefox } from '@playwright/test';

const PORT = 4173;

const CI = Boolean(process.env['CI']);
// Firefox plays the scripted match only, to compare its hashes. CI always has it; a computer may not.
const withFirefox = CI || existsSync(firefox.executablePath());
if (!withFirefox) console.warn('Firefox is not installed, so it does not play the match: npx playwright install firefox');

// Browser checks: `npm run accept` builds the game, serves the build and opens it in headless Chromium. WebGL is drawn
// in software, because build machines have no graphics card.
export default defineConfig({
  testDir: 'tests/accept',
  outputDir: 'test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  workers: 1,
  retries: 0,
  // Long, because pictures drawn in software are slow: the textured land takes about twice as long as plain triangles did.
  timeout: 120_000,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
      },
    },
    ...(withFirefox ? [{ name: 'firefox', testMatch: 'match.spec.ts', use: { browserName: 'firefox' as const } }] : []),
  ],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2, animations: 'disabled', stylePath: 'tests/accept/picture.css' } },
  webServer: [
    {
      command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    // The room server as Cloudflare runs it, for the match between two browsers. It needs `npm ci --prefix rooms` once.
    {
      command: 'npm --prefix rooms run dev',
      url: 'http://localhost:8787/',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { WRANGLER_SEND_METRICS: 'false', CI: '1' },
    },
  ],
});
