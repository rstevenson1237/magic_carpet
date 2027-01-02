// The game with no page: the same simulation plugins the page runs, for Node tests and for replaying a bundle the
// debug panel (`?debug=1`) downloads.

import { createSim, type HeadlessGame, type Sim } from 'display-engine/core';
import { loadLevel } from 'display-engine/content';
import { scenePlugin } from 'display-engine/scene';
import { audioContent } from 'display-engine/audio';
import { effectsContent } from 'display-engine/effects/sim';
import { procgenContent } from 'display-engine/procgen/gen';
import { content } from './content.gen.ts';
import { game } from './sim/game.ts';

/** The game seed the page uses. */
export const SEED = 1;

/** A sim with the page's simulation plugins and no level loaded. */
export async function createGameSim(seed = SEED): Promise<Sim> {
  return createSim({ content, plugins: [scenePlugin, procgenContent, effectsContent, audioContent, game], seed, tickRate: content.game.tickRate });
}

/** A sim with a level loaded: the start level when none is named. */
export async function headlessGame(level = content.game.startLevel!, seed = SEED): Promise<Sim> {
  const sim = await createGameSim(seed);
  loadLevel(sim.world, level);
  return sim;
}

export const HEADLESS: HeadlessGame = { id: 'magic_carpet', seed: SEED, create: () => createGameSim() };
