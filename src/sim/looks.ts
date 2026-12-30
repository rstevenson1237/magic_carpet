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
