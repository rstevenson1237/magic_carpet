// How hard the computer wizards play, and how much harm a person takes. The player chooses it in the settings, at any time. It is part of the
// game's state, set by a command, so that saves and replays go on the same.

import { defineCommand, defineKind, defineResource, defineSystem, t, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';

/** One difficulty. The scripted tests and two-player use `fair`, which changes nothing. */
export const DifficultyKind = defineKind('difficulty', {
  /** How busy and how ready rivals are, as a share of what their mind says. */
  busy: t.num(1),
  eager: t.num(1),
  /** Seconds by which their first raid comes later. */
  later: t.num(0),
  /** The share of each harm that a wizard takes whom no computer flies. */
  harm: t.num(1),
});

export const SetDifficulty = defineCommand('set-difficulty', { difficulty: t.ref('difficulty', 'fair') });

export const Difficulty = defineResource('Difficulty', { id: t.ref('difficulty', 'fair').state() });

export const difficultyOf = (world: World) => contentOf(world).content.get(DifficultyKind, world.resource(Difficulty).id);

export const difficultySystem = defineSystem({
  name: 'difficulty',
  stage: 'before',
  run(world) {
    for (const { data } of world.commands(SetDifficulty)) {
      if (contentOf(world).content.has(DifficultyKind, data.difficulty)) world.resource(Difficulty).id = data.difficulty;
    }
  },
});
