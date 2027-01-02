// Undead soldiers: bones in old mail with a pointed helmet and a burning bow. One that fights for a wizard carries a banner, which the game paints in
// that wizard's colour (see src/view/models.ts).

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, mix, type V, sin, cos, pow } from './clay.ts';

const SkeletonKind = defineKind('skeleton', {
  bone: themeColor('text'),
  rags: themeColor('muted'),
  mail: themeColor('muted'),
  glow: themeColor('focus'),
  banner: themeColor('accent'),
  /** Strands of weed that hang from one that has lain in the sea. */
  weed: t.int(0),
});

export const skeleton = defineModelMaker({
  kind: SkeletonKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), bone = shades(look, r.bone), rags = shades(look, r.rags), mail = shades(look, r.mail), glow = shades(look, r.glow), banner = shades(look, r.banner);
    const lit = c.surface('lit', { glow: glow[2] });
    c.bone('hips', [0, 1.35, 0]);
    c.bone('chest', [0, 1.5, 0], 'hips');
    c.bone('head', [0, 2.5, 0.05], 'chest');
    c.bone('bow', [0.45, 2.2, 0], 'chest');
    c.bone('draw', [-0.45, 2.2, 0], 'chest');
    c.tube(along([[0, 1.25, 0], [0, 1.9, -0.06], [0, 2.5, 0]], 5, () => 0.1), 5, bone[2], 'chest');
    // Ribs, and a coat of scales over one shoulder.
    for (const [y, wide] of [[1.72, 0.34], [1.92, 0.43], [2.12, 0.46]] as const) c.tube([{ at: [0, y - 0.06, 0], wide, tall: 0.27 }, { at: [0, y + 0.06, 0.02], wide: wide + 0.03, tall: 0.29 }], 8, bone[3], 'chest');
    c.tube(along([[0, 2.18, 0], [0, 2.36, 0]], 3, (k) => [0.66 - k * 0.3, 0.36 - k * 0.14]), 8, (_, a) => mail[sin(a * 8) > 0 ? 3 : 2]!, 'chest');
    c.tube(along([[0, 0.75, 0], [0, 1.1, 0], [0, 1.45, 0]], 4, (k) => [0.56 - k * 0.26, 0.42 - k * 0.18]), 8, (k, a) => (sin(a * 4) > 0.2 ? rags[2] : rags[1]), 'hips');
    c.block([0, 1.42, 0], [0.66, 0.13, 0.48], mail[1], 'hips');
    // Skull, jaw, and a pointed helmet with a rim.
    c.ball([0, 2.78, 0.06], [0.56, 0.6, 0.64], bone[3], 'head');
    c.block([0, 2.52, 0.2], [0.32, 0.16, 0.3], bone[2], 'head');
    for (const x of [1, -1]) c.ball([x * 0.13, 2.78, 0.34], [0.15, 0.15, 0.12], glow[4], 'head', lit, 0);
    c.tube(along([[0, 2.86, 0.03], [0, 2.98, 0.02], [0, 3.18, 0], [0, 3.55, 0]], 6, (k) => 0.37 * pow(cos(k * 1.53), 0.8) + 0.01), 8, (k) => mail[k < 0.25 ? 4 : 2]!, 'head');
    for (const [side, x] of [['left', 1], ['right', -1]] as const) {
      c.bone(`leg-${side}`, [x * 0.22, 1.3, 0], 'hips');
      c.tube(along([[x * 0.22, 1.35, 0], [x * 0.25, 0.75, 0.08], [x * 0.25, 0.08, 0]], 5, (k) => (k === 0.5 ? 0.13 : 0.09)), 5, bone[2], `leg-${side}`);
      c.block([x * 0.25, 0.06, 0.1], [0.2, 0.12, 0.42], bone[1], `leg-${side}`);
    }
    // One arm holds the bow out, the other draws it back.
    c.tube(along([[0.45, 2.2, 0], [0.55, 2.05, 0.5], [0.48, 2.12, 1.1]], 5, () => 0.08), 5, bone[3], 'bow');
    c.tube(along([[0.48, 1.12, 0.78], [0.48, 1.45, 1.12], [0.48, 2.12, 1.2], [0.48, 2.79, 1.12], [0.48, 3.12, 0.78]], 9, (k) => 0.03 + 0.045 * sin(Math.PI * k)), 5, rags[3], 'bow');
    c.tube(along([[-0.45, 2.2, 0], [-0.85, 2.05, 0.15], [-0.25, 2.15, 0.6]], 5, () => 0.08), 5, bone[3], 'draw');
    c.ball([0.48, 2.12, 1.36], [0.34, 0.34, 0.5], glow[3], 'bow', lit, 0);
    for (let i = 0; i < r.weed; i++) {
      const a = (i / r.weed) * Math.PI * 2, from: V = [cos(a) * 0.4, 2.25, sin(a) * 0.25];
      c.sail([from, [from[0] * 1.35, 1.7, from[2] * 1.7], [from[0] * 1.2, 1.1 + (i % 3) * 0.15, from[2] * 1.9]], [[from[0] + 0.16, 2.25, from[2]], [from[0] * 1.35 + 0.17, 1.7, from[2] * 1.7], [from[0] * 1.2 + 0.05, 1.1 + (i % 3) * 0.15, from[2] * 1.9]], 0.04, () => rags[3], 'chest', 1);
    }
    // The banner on its back.
    const cloth = c.surface('banner', { rough: 0.9 });
    c.tube([{ at: [0, 1.5, -0.32], wide: 0.05 }, { at: [0, 4.3, -0.42], wide: 0.04 }], 5, rags[1], 'chest', cloth);
    c.sail([[0, 4.2, -0.42], [0.6, 4.15, -0.5], [1.3, 4.05, -0.42]], [[0, 3.3, -0.39], [0.6, 3.25, -0.46], [1.5, 3.3, -0.4]], 0.05, (_, back) => banner[back > 0.9 || back < 0.1 ? 3 : 2]!, 'chest', 3, cloth);
    c.loop('idle', 2, { chest: [{ axis: 'z', by: 0.04 }, { axis: 'x', by: 0.03, from: 0.3 }], head: [{ axis: 'y', by: 0.2, from: 0.1 }], draw: [{ axis: 'y', by: 0.05 }] });
    c.loop('walk', 1, {
      hips: [{ axis: 'z', by: 0.1 }, { axis: 'up', by: 0.05, times: 2 }], chest: [{ axis: 'y', by: 0.14 }, { axis: 'x', about: 0.1 }], head: [{ axis: 'z', by: -0.12 }],
      'leg-left': [{ axis: 'x', by: 0.5, from: 0.25 }], 'leg-right': [{ axis: 'x', by: 0.5, from: 0.75 }],
    });
    c.once('attack', 0.6, { draw: [[0, 0, 0.3, 0], [0.08, 0, 1.1, 0], [0.3, 0, 0.5, 0], [0.6, 0, 0, 0]], bow: [[0, 0, 0, 0], [0.06, -0.14, 0, 0], [0.6, 0, 0, 0]], chest: [[0, 0, -0.25, 0], [0.1, -0.1, 0, 0], [0.6, 0, 0, 0]] });
    c.once('hurt', 0.35, { chest: [[0, 0, 0, 0], [0.08, -0.4, 0.2, 0], [0.35, 0, 0, 0]], head: [[0, 0, 0, 0], [0.08, -0.4, 0, 0.2], [0.35, 0, 0, 0]] });
    return c.done();
  },
});
