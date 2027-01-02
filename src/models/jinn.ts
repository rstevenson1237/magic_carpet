// The mirage: a jinn of blue smoke in a turban, with gold on its arms. Below its sash it has no legs, only a curl of smoke.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, mix, type V, sin, pow } from './clay.ts';

const JinnKind = defineKind('jinn', {
  skin: themeColor('accent'),
  smoke: themeColor('text'),
  cloth: themeColor('text'),
  sash: themeColor('accent'),
  gold: themeColor('focus'),
  eye: themeColor('focus'),
  /** How broad its shoulders are, as a share of the model's. */
  broad: t.num(1),
});

export const jinn = defineModelMaker({
  kind: JinnKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), b = r.broad, skin = shades(look, r.skin), smoke = shades(look, r.smoke), cloth = shades(look, r.cloth), sash = shades(look, r.sash), gold = shades(look, r.gold), eye = shades(look, r.eye);
    const lit = c.surface('lit', { rough: 0.5, glow: eye[2] }), glows = c.surface('smoky', { glow: skin[0] });
    c.bone('hips', [0, 2.7, 0]);
    c.bone('tail-1', [0, 2.2, -0.05], 'hips');
    c.bone('tail-2', [0.1, 1.4, -0.3], 'tail-1');
    c.bone('tail-3', [-0.1, 0.6, -0.1], 'tail-2');
    c.bone('chest', [0, 3.3, 0], 'hips');
    c.bone('head', [0, 4.75, 0.05], 'chest');
    // The smoke curls up from a point and widens to its hips.
    c.tube(along([[0.35, 0, 0.35], [-0.2, 0.45, 0.2], [-0.15, 0.95, -0.35], [0.25, 1.5, -0.3], [0.05, 2.15, 0], [0, 2.75, 0]], 22, (k) => 0.03 + 0.72 * pow(k, 1.15)), 12,
      (k, a) => mix(smoke[3], skin[2], k * 0.9 + 0.25 * sin(a * 2 + k * 14)), ['tail-3', 'tail-2', 'tail-1', 'hips'], glows);
    c.tube(along([[0, 2.6, 0], [0, 3.1, 0.02], [0, 3.8, 0], [0, 4.25, -0.02], [0, 4.5, 0]], 11, (k) => [b * (0.66 + 0.5 * sin(Math.PI * pow(k, 1.4))) * (k > 0.9 ? 0.55 : 1), 0.52 + 0.16 * sin(Math.PI * k)]), 14,
      (k, a) => mix(skin[2], skin[4], Math.max(0, sin(a + 1.57)) * 0.3 + k * 0.25), ['hips', 'chest'], glows);
    // A sash with a knot, and an open waistcoat.
    c.tube(along([[0, 2.55, 0], [0, 2.95, 0.02]], 4, (k) => [0.94 - k * 0.04, 0.78]), 14, (_, a) => (sin(a * 7) > 0 ? sash[2] : sash[3]), 'hips');
    c.block([0, 2.75, 0.8], [0.34, 0.34, 0.16], gold[3], 'hips', [0, 0, Math.PI / 4]);
    for (const x of [1, -1]) c.tube(along([[x * 0.55 * b, 2.95, 0.58], [x * 0.66 * b, 3.6, 0.6], [x * 0.5 * b, 4.2, 0.48]], 6, () => [0.26, 0.14]), 6, cloth[2], 'chest');
    // Head: a long face with a pointed beard, and a turban with a jewel and a plume.
    c.tube(along([[0, 4.35, 0], [0, 4.7, 0.03]], 3, () => 0.3), 8, skin[2], 'chest', glows);
    c.ball([0, 5.0, 0.1], [0.84, 1.0, 0.9], (up) => mix(skin[1], skin[3], up + 0.2), 'head', glows, 2);
    c.spike([0, 4.72, 0.36], [0, 4.15, 0.72], 0.24, skin[0], 'head', 6);
    c.spike([0, 5.08, 0.5], [0, 4.86, 0.72], 0.1, skin[3], 'head', 4);
    for (const x of [1, -1]) {
      c.ball([x * 0.19, 5.1, 0.5], [0.2, 0.12, 0.12], eye[4], 'head', lit, 0);
      c.block([x * 0.2, 5.24, 0.52], [0.28, 0.07, 0.1], skin[0], 'head', [0, 0, x * 0.35]);
      c.spike([x * 0.42, 5.02, 0.05], [x * 0.72, 5.3, -0.1], 0.13, skin[2], 'head', 4);
    }
    for (const [y, wide, turn] of [[5.38, 0.62, 0.18], [5.58, 0.6, -0.2], [5.76, 0.46, 0.12]] as const) {
      c.tube(along([[-0.03, y - 0.16, 0.02], [0.03, y + 0.16, 0.02]], 5, (k) => wide * (0.72 + 0.28 * sin(Math.PI * k))), 12, (k, a) => mix(cloth[2], cloth[4], 0.5 + 0.5 * sin(a * 4 + k * 5 + turn * 9)), 'head');
    }
    c.ball([0, 5.6, 0.62], [0.22, 0.28, 0.16], gold[3], 'head', lit, 0);
    c.spike([0, 5.7, 0.55], [0, 6.4, 0.3], 0.1, sash[3], 'head', 4);
    for (const [side, x] of [['left', 1], ['right', -1]] as const) {
      const at = (v: V): V => [v[0] * x * (v[0] > 0.9 ? 1 : b), v[1], v[2]], line = ([[1.02, 4.12, 0], [1.42, 3.5, 0.1], [1.5, 2.95, 0.55], [1.42, 2.75, 0.95]] as V[]).map(at);
      c.bone(`arm-${side}`, line[0]!, 'chest');
      c.bone(`fore-${side}`, line[1]!, `arm-${side}`);
      c.ball([x * 0.98 * b, 4.1, 0], [0.72, 0.68, 0.68], skin[3], 'chest', glows);
      c.tube(along(line, 10, (k) => 0.3 - k * 0.1 + 0.06 * sin(Math.PI * k * 2)), 8, (k) => mix(skin[3], skin[2], k), [`arm-${side}`, `fore-${side}`], glows);
      c.ball([x * 1.4, 2.7, 1.05], [0.4, 0.34, 0.44], skin[3], `fore-${side}`, glows);
      for (const k of [0.3, 0.84]) {
        const [p, q] = along(line, 41, () => 0).filter((_, i) => i === Math.round(k * 40) - 1 || i === Math.round(k * 40) + 1) as unknown as [{ at: V }, { at: V }];
        c.tube([{ at: p.at, wide: k < 0.5 ? 0.4 : 0.33 }, { at: q.at, wide: k < 0.5 ? 0.4 : 0.33 }], 8, gold[3], k < 0.5 ? `arm-${side}` : `fore-${side}`);
      }
    }
    const curl = { 'tail-1': [{ axis: 'x', by: 0.1 }, { axis: 'z', by: 0.12, from: 0.25 }], 'tail-2': [{ axis: 'x', by: 0.2, from: 0.8 }, { axis: 'z', by: 0.2, from: 0.05 }], 'tail-3': [{ axis: 'x', by: 0.3, from: 0.6 }, { axis: 'z', by: 0.3, from: 0.85 }] } as const;
    c.loop('idle', 3, { ...curl, hips: [{ axis: 'up', by: 0.14, about: 0.25 }], chest: [{ axis: 'x', by: 0.03, from: 0.2 }], head: [{ axis: 'y', by: 0.16, from: 0.1 }], 'arm-left': [{ axis: 'z', by: 0.06, about: 0.05 }], 'arm-right': [{ axis: 'z', by: -0.06, about: -0.05 }] });
    // Both arms held out to what it drains, with its hands beckoning.
    c.loop('drain', 1, {
      ...curl, chest: [{ axis: 'x', by: 0.04, about: 0.14 }], head: [{ axis: 'x', by: 0.04, about: -0.1 }],
      'arm-left': [{ axis: 'x', by: 0.06, about: -0.95 }, { axis: 'z', about: 0.1 }], 'arm-right': [{ axis: 'x', by: 0.06, about: -0.95, from: 0.5 }, { axis: 'z', about: -0.1 }],
      'fore-left': [{ axis: 'x', by: 0.22, about: 0.1 }], 'fore-right': [{ axis: 'x', by: 0.22, about: 0.1, from: 0.5 }],
    });
    c.once('attack', 0.6, {
      chest: [[0, 0, 0, 0], [0.12, -0.1, 0.5, 0], [0.28, 0.16, -0.35, 0], [0.6, 0, 0, 0]], 'arm-right': [[0, -0.3, 0, 0], [0.12, -2.5, 0, -0.3], [0.28, -1.1, 0, 0], [0.6, 0, 0, 0]], 'fore-right': [[0, 0, 0, 0], [0.12, -0.7, 0, 0], [0.28, 0.3, 0, 0], [0.6, 0, 0, 0]],
      'arm-left': [[0, 0, 0, 0], [0.2, 0.3, 0, 0.3], [0.6, 0, 0, 0]],
    }, 'idle');
    c.once('hurt', 0.45, { chest: [[0, 0, 0, 0], [0.09, -0.4, 0.2, 0.1], [0.45, 0, 0, 0]], head: [[0, 0, 0, 0], [0.09, -0.35, 0, 0], [0.45, 0, 0, 0]], 'arm-left': [[0, 0, 0, 0], [0.1, 0, 0, 0.8], [0.45, 0, 0, 0]], 'arm-right': [[0, 0, 0, 0], [0.1, 0, 0, -0.8], [0.45, 0, 0, 0]] }, 'idle');
    return c.done();
  },
});
