// Every sound and tune of the game, rendered in Node and measured: none is silent, clipped, off its level, or jumps where it loops. Whether one
// is good is a person's to say. Also that what plays them names events and fields that exist.

import { describe, expect, it } from 'vitest';
import { checkRequest, listenItems, recipeRequest } from 'display-engine/audio';
import { content } from './content.gen.ts';
import { createGameSim } from './headless.ts';
import { HearsKind } from './sim/sounds.ts';

describe('sounds', () => {
  for (const item of listenItems(content.data)) {
    it(`${item.type} "${item.id}" passes the engine's checks`, () => {
      const bad = checkRequest(recipeRequest(item.type, item.id, item.kept)).filter((c) => c.status === 'fail');
      expect(bad.map((c) => `${c.id}: ${c.detail}`)).toEqual([]);
    }, 120_000);
  }

  it('names an event and fields that the game has', async () => {
    const { registry } = await createGameSim();
    for (const id of content.ids(HearsKind)) {
      const { event, field, whose, by } = content.get(HearsKind, id), type = registry.events.get(event);
      expect(type, `${id}: ${event}`).toBeDefined();
      if (field !== '') expect(Object.keys(type!.schema), id).toContain(field);
      if (whose !== 'any') expect(Object.keys(type!.schema), id).toContain(by);
    }
  });
});
