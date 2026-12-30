// The background worker that makes levels' land before they load: the engine's generators and the game's own.

import { ENGINE_GENERATORS } from 'display-engine/procgen/gen';
import { serveGenerators } from 'display-engine/procgen/serve';
import { IslandGen } from './sim/island.ts';

serveGenerators([...ENGINE_GENERATORS, IslandGen]);
