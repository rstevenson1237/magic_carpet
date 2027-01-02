import { defineConfig } from 'vite';
import { contentPlugin } from 'display-engine/content/vite';
import config from './content.config.ts';

// The content plugin compiles content/ at build start and, in development, sends changed content to the page.
// BASE_PATH is set by the Pages workflow, which serves the game under /<repo>/.
export default defineConfig({
  base: process.env['BASE_PATH'] ?? '/',
  // The commit that the page is built from: two players check that they have the same game.
  define: { __BUILD__: JSON.stringify(process.env['GITHUB_SHA'] ?? 'local') },
  build: { target: 'es2022', chunkSizeWarningLimit: 4096 },
  plugins: [contentPlugin(config)],
});
