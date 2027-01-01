// Components that only say how something looks. The rules never read them; `src/view/` draws from them.

import { defineComponent, t } from 'display-engine/core';

/** Draws the sea at height 0, wherever water stands on the level's land and all round the map. */
export const Sea = defineComponent('Sea', {
  /** Metres across: wider than the view from the edge of the map. */
  size: t.num(2400),
  deep: t.color('#1f6a70'),
  shallow: t.color('#4fa39a'),
  foam: t.color('#e6f2ec'),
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
  /** Metres the cloth ripples up and down. */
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
  stone: t.color('#b9ab93'),
  shade: t.color('#8f8272'),
  roof: t.color('#3f6f74'),
});

/** Draws a balloon in its owner's colour, with the mana it carries. */
export const BalloonLook = defineComponent('BalloonLook', {
  basket: t.color('#7a5636'),
  cargo: t.color('#ffc933'),
});

/** Flies a flag over a house, in the colour of the wizard who has claimed it. */
export const HouseLook = defineComponent('HouseLook', {
  pole: t.color('#5d4634'),
  /** The flag of a house that nobody has claimed. */
  free: t.color('#e9e4d6'),
  /** Metres from the ground to the foot of the pole. */
  height: t.num(9.5),
});

/** Draws an undead soldier, with a banner in the colour of the wizard it fights for. One that fights for nobody has none. */
export const SoldierLook = defineComponent('SoldierLook', {
  bone: t.color('#e8e0c8'),
  /** What is left of its clothes: rags, or weed from the sea. */
  rags: t.color('#5a4a42'),
  /** Its eyes, and the fire on its bow. */
  glow: t.color('#ffb04a'),
});

/** Draws a ring of standing stones, and over one that teaches a jar in its spell's colour, until the player has learned it. */
export const StoneLook = defineComponent('StoneLook', {
  stone: t.color('#6d7480'),
  /** The marks cut into the stones. They glow while the stone has something for the player, and beat when something lies in wait. */
  marks: t.color('#7fe3e0'),
});
