// Components that only say how something looks. The rules never read them; `src/view/` draws from them.

import { defineComponent, defineKind, t } from 'display-engine/core';

/** Draws the sea at height 0, wherever water stands on the level's land and all round the map. */
export const Sea = defineComponent('Sea', {
  /** Metres across: wider than the view from the edge of the map. */
  size: t.num(2400),
  deep: t.color('#1f6a70'),
  shallow: t.color('#4fa39a'),
  foam: t.color('#e6f2ec'),
  /** What it mirrors toward the horizon. */
  sky: t.color('#cfe3e6'),
  /** Metres of depth at which the shallow colour has gone. */
  clear: t.num(6),
});

/** Draws a carpet and the wizard on it. */
export const CarpetLook = defineComponent('CarpetLook', {
  /** Metres from side to side, and from front to back. */
  width: t.num(2.6),
  length: t.num(4),
  cloth: t.color('#a8324a'),
  trim: t.color('#e8c169'),
  robe: t.color('#2f4a8a'),
  skin: t.color('#a8754e'),
  beard: t.color('#3a2a22'),
  turban: t.color('#f6efe0'),
  jewel: t.color('#2fb0a0'),
  /** How much the wind ruffles the cloth: about the metres it ripples up and down in level flight. */
  ripple: t.num(0.16),
});

/** Draws a mana globe: gold while it is free, then in its owner's colour with bands round it. */
export const GlobeLook = defineComponent('GlobeLook', {
  free: t.color('#ffc933'),
  /** The bands of a claimed globe, which tell it from a free one without its colour. */
  bands: t.color('#fff6df'),
});

/** Draws a castle, which grows with its level. Its banners take its owner's colour. */
export const CastleLook = defineComponent('CastleLook', {
  stone: t.color('#dcb684'),
  shade: t.color('#e9d3a8'),
  roof: t.color('#2f9aa6'),
  door: t.color('#8a5a34'),
  /** What is behind its windows. */
  inside: t.color('#2a1a14'),
  gold: t.color('#e8b64a'),
});

/** Draws a balloon in its owner's colour, with the mana it carries. */
export const BalloonLook = defineComponent('BalloonLook', {
  basket: t.color('#a8743f'),
  /** Mixed with its owner's colour in every other gore. */
  pale: t.color('#fff1d6'),
  gold: t.color('#e8b64a'),
  cargo: t.color('#ffc933'),
});

/** Draws a village house, with a flag over it in the colour of the wizard who has claimed it. */
export const HouseLook = defineComponent('HouseLook', {
  wall: t.color('#f4ead8'),
  foot: t.color('#d0a878'),
  roof: t.color('#2f9aa6'),
  door: t.color('#7a5234'),
  inside: t.color('#2a1a14'),
  awning: t.color('#b5482f'),
  gold: t.color('#e8b64a'),
  /** The flag of a house that nobody has claimed. */
  free: t.color('#e9e4d6'),
  /** Metres from the ground to the foot of the pole. */
  height: t.num(9.5),
});

/** Draws a model that the game makes (src/models/), such as a creature or a shot, and moves it as the thing moves, strikes and is hurt. */
export const Figure = defineComponent('Figure', {
  model: t.ref('model'),
  /** Metres from the thing's own place down to the model's foot. Most things are where their middle is, and a model stands on the ground. */
  drop: t.num(0),
  /** True for what points the way that it flies, and the turns a second that it makes as it does. */
  aims: t.bool(false),
  spins: t.num(0),
  /** Seconds into its `attack` at which the blow falls. What raises `strikes` begins it there, so that the picture is not behind the shot. */
  strikeAt: t.num(0),
  shadow: t.bool(true),
}, { args: ['model'] });

/** Draws a ring of standing stones, and over one that teaches a jar in its spell's colour, until the player has learned it. */
export const StoneLook = defineComponent('StoneLook', {
  stone: t.color('#6d7480'),
  /** The marks cut into the stones. They glow while the stone has something for the player, and beat when something lies in wait. */
  marks: t.color('#7fe3e0'),
});

/** Plants date palms on low ground, in groves. They are for show: nothing hits them, and one goes when its ground is dug, raised or built on. */
export const Groves = defineComponent('Groves', {
  /** The most palms on the land, and the share of it that groves cover. */
  most: t.int(420),
  cover: t.num(0.3),
  /** Metres above the sea between which they grow, and the steepest ground, as metres up for each metre along. */
  lowest: t.num(1.6),
  highest: t.num(13),
  steepest: t.num(0.35),
  /** Metres to the crown of the shortest and the tallest. */
  short: t.num(5),
  tall: t.num(9),
  trunk: t.color('#8a6a48'),
  leaf: t.color('#5f7f3a'),
  dates: t.color('#b5622a'),
});

/** A texture that the game paints for itself (src/view/patterns.ts), by the name that `src/view/` asks for. */
export const SurfaceKind = defineKind('surface', {
  pattern: t.oneOf('courses', 'plaster', 'stars', 'screen', 'planks', 'weave', 'ripples', 'beds', 'scrub'),
  /** Metres that one repeat covers. */
  size: t.num(4),
  /** Metres that its highest points stand out, for light and shade. Nothing really stands out. */
  depth: t.num(0.05),
  /** How many blocks, tiles or threads one repeat has each way. */
  across: t.int(4),
  rows: t.int(4),
  seed: t.int(1),
  /** They multiply the colour of what wears the surface, so stone and sand are near white here and tiles have their own colours. */
  main: t.color('#ffffff'),
  second: t.color('#d8d0c4'),
  line: t.color('#8a8076'),
});

/** How a piece of cloth moves in the wind (src/view/cloth.ts). It is for show only. `carpet` is the carpet, and `scarf` the tail of a turban. */
export const ClothKind = defineKind('cloth', {
  /** How hard it is to bend, from 0 to 1. */
  stiffness: t.num(0.2),
  /** How hard the air pushes it, and how fast it loses its swing, each second. */
  drag: t.num(6),
  damping: t.num(1.5),
  /** What is left of its weight, in metres a second squared. The magic in a carpet carries the rest. */
  weight: t.num(1),
  /** How firmly it goes back to its shape: where it is held, and everywhere. */
  hold: t.num(400),
  looseHold: t.num(8),
  /** How uneven the air is, as a share of its speed, and the metres a second at which it moves even when nothing flies. */
  gusts: t.num(0.2),
  stillAir: t.num(5),
  /** Metres from one gust to the next, and how fast gusts cross the cloth: always, and for each metre a second of wind. */
  gustLength: t.num(1),
  gustSpeed: t.num(2),
  gustShare: t.num(0.2),
  /** How often a step pulls the threads to their length. More is stiffer, and costs more. */
  rounds: t.int(4),
});

/** The signs that tell a player what just happened (src/view/signs.ts). The game reads the record `default`. */
export const SignsKind = defineKind('signs', {
  /** A spell with a shorter wait, in seconds, opens no star: quick ones would fill the sky with them. */
  slowSpell: t.num(1),
  /** Metres from tip to tip of the star under a carpet, over mana or a house that is claimed, and round a castle that grew, and the seconds that one shows. */
  castStar: t.num(8),
  claimStar: t.num(5),
  houseStar: t.num(15),
  castleStar: t.num(70),
  starLasts: t.num(0.9),
  /** Seconds that the cross for a hit and the arc for a wound show. */
  hitLasts: t.num(0.25),
  arcLasts: t.num(1.1),
  /** Health below which the edges of the view pulse. */
  faint: t.num(30),
  /** The share of its health below which a castle smokes, and below which it burns. */
  smokes: t.num(0.67),
  burns: t.num(0.34),
  /** Metres within which a falling castle shakes the view in full, and the same for a rock that lands. Twice as far off, neither does. */
  castleShakes: t.num(120),
  rockShakes: t.num(35),
});
