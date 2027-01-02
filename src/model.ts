// Every maker of the game's models (the model contract's module). Their records are in content/models.kdl.

import { type ModelMakers } from 'display-engine/contracts/model';
import { skeleton } from './models/bones.ts';
import { crab, egg } from './models/crab.ts';
import { jinn } from './models/jinn.ts';
import { kraken } from './models/kraken.ts';
import { flyingFish, gullFlock, wasp } from './models/small.ts';
import { arrow, cloud, dart, keystone, lump } from './models/things.ts';
import { drake, griffin } from './models/winged.ts';
import { worm } from './models/worm.ts';

export const models: ModelMakers = [worm, crab, egg, jinn, griffin, drake, kraken, flyingFish, wasp, gullFlock, skeleton, arrow, dart, lump, keystone, cloud];
