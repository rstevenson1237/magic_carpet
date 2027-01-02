// What looks and sounds alive: every creature and shot has a model of its own, and whatever strikes says so, which is what moves and sounds it.

import { describe, expect, it } from 'vitest';
import { Sounds } from 'display-engine/audio';
import { Creature, Struck } from './sim/harm.ts';
import { Figure } from './sim/looks.ts';
import { Shot } from './sim/shots.ts';
import { content } from './content.gen.ts';
import { headlessGame } from './headless.ts';
import { playAsBot } from './bot.ts';

describe('figures', () => {
  it('draws every creature and shot as a model, and no prefab as a plain shape', () => {
    for (const [id, { components }] of Object.entries(content.data.kinds['prefab'] as Record<string, { components: Record<string, unknown> }>)) {
      const names = Object.keys(components);
      expect(names, id).not.toContain('Shape');
      if (names.includes(Creature.name) || names.includes(Shot.name)) expect(names, id).toContain(Figure.name);
    }
  });

  it('says who struck and from where, and each of them has a sound for it', async () => {
    const sim = await headlessGame('wild-shore'), { world } = sim;
    const silent = new Set<string>(), seen = new Set<string>();
    sim.on(Struck, ({ by }) => {
      const sounds = world.get(by, Sounds), name = world.get(by, Figure)?.model ?? 'castle';
      seen.add(name);
      if (sounds?.on.some((on) => on.event === Struck.name) !== true) silent.add(name);
    });
    for (let i = 0; i < 4500; i++) {
      playAsBot(sim);
      sim.tick();
    }
    expect([...silent]).toEqual([]);
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
