// Records that say what is heard and which music plays. The rules never read them; `src/view/hearing.ts` does.

import { defineKind, t } from 'display-engine/core';

/** What plays when one of the game's events happens. One of an event's fields may pick which. */
export const HearsKind = defineKind('hears', {
  event: t.str(),
  /** The field that must be `is`, or must not be `not`. Empty takes every one. */
  field: t.str(''),
  is: t.str(''),
  not: t.str(''),
  /** The field that says which wizard it is about: a player's number or an entity. */
  by: t.str('player'),
  whose: t.oneOf('any', 'mine', 'others'),
  /** The field that says where it happened. An event with no such field happens at the wizard in `by`. */
  at: t.str('at'),
  /** Seconds until it may play again. */
  gap: t.num(0),
  cue: t.ref('cue'),
});

/** Which music plays, and what makes it tense. The game reads the record `default`. */
export const ScoreKind = defineKind('score', {
  menu: t.ref('music'),
  /** In a level, and in a level with another wizard. */
  level: t.ref('music'),
  rivals: t.ref('music'),
  /** What warns that a rival has come to the player's castle, and the seconds until it may warn again. */
  raid: t.ref('cue'),
  again: t.num(30),
  /** Metres from the player within which an enemy makes it uneasy, and within which a fight begins. */
  uneasy: t.num(200),
  near: t.num(80),
  /** Seconds that a fight goes on after the last blow or the last enemy near. */
  holds: t.num(8),
});
