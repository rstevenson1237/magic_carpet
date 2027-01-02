import { defineConfig, type Plugin } from 'vite';
import { contentPlugin } from 'display-engine/content/vite';
import config from './content.config.ts';

/**
 * The engine's review page sees only 80 metres far, and its fog ends there too. Every level's fog begins about 250 metres off, so the fog ended before
 * it began and hid every model. It also cuts off what comes near the camera, such as a claw or the point of an arrow. This lets the page see as far as
 * the game does, and gives a wide model more room. The engine's report is feedback/2027-01-02-the-review-page-hides-models-in-fog.md.
 */
const clearReview: Plugin = {
  name: 'clear-review',
  enforce: 'pre',
  transform(code, id) {
    if (!/display-engine\/dist\/review\/stage\.js/.test(id)) return undefined;
    let clear = code;
    for (const [was, now] of [
      ['new EnvironmentView(this.#lit)', 'Object.assign(new EnvironmentView(this.#lit), { drawDistance: 1000 })'],
      ['Math.max(distance * 10, 100)', 'Math.max(distance * 10, 1000)'],
      ['(2.1 * Math.max(reach.max.y - centre, centre - reach.min.y)) / tall', '(2.1 * Math.max(reach.max.y - centre, centre - reach.min.y) + 0.7 * far) / tall'],
    ] as const) {
      if (!clear.includes(was)) throw new Error('The review page has changed: see whether it still needs `clearReview` in vite.config.ts.');
      clear = clear.replace(was, now);
    }
    return { code: clear, map: null };
  },
};

// The content plugin compiles content/ at build start and, in development, sends changed content to the page.
// BASE_PATH is set by the Pages workflow, which serves the game under /<repo>/.
export default defineConfig({
  base: process.env['BASE_PATH'] ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 4096 },
  plugins: [clearReview, contentPlugin(config)],
});
