// What `npm run content:check`, `npm run art:sync` and the Vite plugin need: the content folders in layer order and
// every plugin whose components, kinds and actions the content may name.
import { defineContentConfig, ENGINE_CONTENT } from 'display-engine/content/node';
import { scenePlugin } from 'display-engine/scene';
import { inputContent } from 'display-engine/input';
import { effectsContent } from 'display-engine/effects/sim';
import { procgenContent } from 'display-engine/procgen/gen';
import { uiContent } from 'display-engine/ui';
import { game } from './src/sim/game.ts';

export default defineContentConfig({
  title: 'The Wind of Wadi Abqar',
  layers: [ENGINE_CONTENT, 'content', 'art.gen'],
  plugins: [scenePlugin, procgenContent, effectsContent, inputContent, uiContent, game],
  pictures: './src/pictures.ts',
  art: { exportDir: 'public/assets' },
});
