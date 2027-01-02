// The small things of the air: glimmer fish, stingers and a flock of gulls.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, backAndBelly, Clay, mirrored, mix, type Swing, type V, sin, pow } from './clay.ts';

const SIDES = [['left', 1], ['right', -1]] as const;
const sided = (v: V, x: number): V => (x > 0 ? v : mirrored(v));

const FishKind = defineKind('flying-fish', {
  back: themeColor('accent'),
  belly: themeColor('text'),
  fin: themeColor('focus'),
  /** Metres from tip to tip of its wings. */
  span: t.num(2.6),
});

export const flyingFish = defineModelMaker({
  kind: FishKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), back = shades(look, r.back), belly = shades(look, r.belly), fin = shades(look, r.fin);
    const shine = c.surface('shine', { rough: 0.35, glow: back[0] });
    c.bone('body', [0, 0.7, 0]);
    // The body is stiff, so that a hundred fish are drawn in one batch for each of their bones.
    c.bone('tail', [0, 0.7, -0.8], 'body');
    c.tube(along([[0, 0.7, -0.95], [0, 0.72, -0.3], [0, 0.7, 0.5], [0, 0.66, 1.15]], 9, (k) => [0.05 + 0.24 * pow(sin(Math.PI * pow(k, 0.8)), 0.8), 0.06 + 0.33 * pow(sin(Math.PI * pow(k, 0.75)), 0.8)]), 8,
      (k, a) => mix(backAndBelly(back[2], belly[4])(k, a), back[0], sin(k * 40) > 0.55 && sin(a) > 0 ? 0.4 : 0), 'body', shine);
    c.sail([[0, 0.72, -0.8], [0, 1.0, -1.15], [0, 1.32, -1.45]], [[0, 0.68, -0.85], [0, 0.5, -1.2], [0, 0.14, -1.5]], 0.05, (out) => fin[3 - Math.round(out)]!, 'tail', 2, shine);
    c.sail([[0, 0.95, 0.25], [0, 1.2, -0.05], [0, 1.3, -0.4]], [[0, 0.95, -0.35], [0, 1.05, -0.4], [0, 1.15, -0.5]], 0.05, () => fin[2], 'body', 1, shine);
    for (const [side, x] of SIDES) {
      c.bone(`fin-${side}`, [x * 0.2, 0.72, 0.4], 'body');
      const tip = r.span / 2;
      c.sail([[x * 0.15, 0.72, 0.6], [x * tip * 0.6, 0.8, 0.5], [x * tip, 0.84, 0.1]], [[x * 0.15, 0.7, 0.05], [x * tip * 0.55, 0.76, -0.25], [x * tip * 0.95, 0.82, -0.2]], 0.05,
        (out, far) => mix(fin[4], fin[1], (Math.round(far * 2) % 2) * 0.35 + out * 0.3), `fin-${side}`, 2, shine);
      c.ball([x * 0.19, 0.79, 0.86], [0.1, 0.15, 0.15], look.line, 'body', shine, 0);
    }
    const beat = (by: number): Record<string, Swing[]> => ({
      tail: [{ axis: 'y', by: 0.6, times: 2 }], body: [{ axis: 'y', by: 0.14, times: 2, from: 0.5 }],
      'fin-left': [{ axis: 'z', by, about: 0.15 }], 'fin-right': [{ axis: 'z', by: -by, about: -0.15 }],
    });
    c.loop('idle', 0.7, beat(0.4));
    return c.done();
  },
});

const WaspKind = defineKind('wasp', {
  band: themeColor('accent'),
  dark: themeColor('background'),
  wing: themeColor('text'),
  eye: themeColor('focus'),
});

export const wasp = defineModelMaker({
  kind: WaspKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), band = shades(look, r.band), dark = shades(look, r.dark), wing = shades(look, r.wing), eye = shades(look, r.eye);
    c.bone('body', [0, 0.9, 0.2]);
    c.bone('tail', [0, 0.95, -0.25], 'body');
    c.ball([0, 0.95, 0.15], [0.72, 0.68, 0.8], (up) => (up > 0.45 ? band[3] : dark[2]), 'body');
    c.ball([0, 0.9, 0.72], [0.56, 0.52, 0.5], dark[2], 'body');
    c.tube(along([[0, 0.97, -0.2], [0, 0.98, -0.6], [0, 0.72, -1.05], [0, 0.35, -1.3]], 13, (k) => 0.04 + 0.36 * pow(sin(Math.PI * (0.12 + 0.84 * k)), 0.8)), 8, (k) => (sin(k * 21) > -0.1 ? band[2] : dark[2]), 'tail');
    c.spike([0, 0.4, -1.27], [0, 0, -1.25], 0.09, dark[1], 'tail', 4);
    for (const [side, x] of SIDES) {
      c.ball([x * 0.2, 0.98, 0.84], [0.22, 0.32, 0.28], eye[3], 'body', undefined, 0);
      c.spike([x * 0.1, 1.12, 0.9], [x * 0.3, 1.42, 1.25], 0.04, dark[3], 'body', 3);
      c.spike([x * 0.1, 0.72, 0.88], [x * 0.03, 0.58, 1.08], 0.07, band[4], 'body', 3);
      for (const z of [0.35, 0.05]) c.tube([{ at: [x * 0.25, 0.7, z], wide: 0.05 }, { at: [x * 0.5, 0.5, z - 0.1], wide: 0.045 }, { at: [x * 0.42, 0.18, z - 0.3], wide: 0.02 }], 4, dark[3], 'body');
      c.bone(`wing-${side}`, [x * 0.2, 1.22, 0.2], 'body');
      c.sail([[x * 0.15, 1.24, 0.35], [x * 0.9, 1.3, 0.35], [x * 1.55, 1.34, -0.05]], [[x * 0.15, 1.24, 0.05], [x * 0.85, 1.28, -0.25], [x * 1.4, 1.32, -0.35]], 0.03, (out, far) => mix(wing[4], wing[1], far * 0.5 + (Math.round(out * 2) % 2) * 0.2), `wing-${side}`, 2);
      c.sail([[x * 0.15, 1.2, 0.05], [x * 0.65, 1.24, -0.15], [x * 1.0, 1.26, -0.5]], [[x * 0.15, 1.2, -0.1], [x * 0.5, 1.22, -0.45], [x * 0.8, 1.24, -0.7]], 0.03, () => wing[3], `wing-${side}`, 1);
    }
    c.loop('idle', 0.24, { 'wing-left': [{ axis: 'z', by: 0.75, about: 0.2, times: 2 }], 'wing-right': [{ axis: 'z', by: -0.75, about: -0.2, times: 2 }], tail: [{ axis: 'x', by: 0.07 }], body: [{ axis: 'up', about: 0.1, by: 0.03 }] });
    c.once('attack', 0.36, { body: [[0, 0, 0, 0], [0.1, -0.7, 0, 0], [0.22, -0.3, 0, 0], [0.36, 0, 0, 0]], tail: [[0, 0, 0, 0], [0.1, 1.1, 0, 0], [0.22, 0.5, 0, 0], [0.36, 0, 0, 0]] }, 'idle');
    c.once('hurt', 0.24, { body: [[0, 0, 0, 0], [0.06, 0.1, 0, 0.3], [0.24, 0, 0, 0]] }, 'idle');
    return c.done();
  },
});

const FlockKind = defineKind('gull-flock', {
  body: themeColor('text'),
  wing: themeColor('muted'),
  tip: themeColor('background'),
  beak: themeColor('accent'),
  /** Metres from wing tip to wing tip of each. */
  span: t.num(3.6),
});
/** Where each gull flies in the flock, and where in its beat it begins. */
const PLACES: readonly (readonly [x: number, y: number, z: number, from: number])[] = [[0, 1.2, 3, 0], [4, 1.8, 0, 0.3], [-4.2, 0.8, -0.6, 0.62], [1.4, 0.35, -3, 0.85]];

export const gullFlock = defineModelMaker({
  kind: FlockKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), body = shades(look, r.body), wing = shades(look, r.wing), tip = shades(look, r.tip), beak = shades(look, r.beak), swings: Record<string, Swing[]> = {};
    c.bone('flock', [0, 0, 0]);
    PLACES.forEach(([px, py, pz, from], n) => {
      const at = ([x, y, z]: V): V => [px + x, py + y, pz + z], bird = c.bone(`gull-${n + 1}`, at([0, 0, 0]), 'flock');
      c.tube(along([at([0, 0, -0.75]), at([0, 0, -0.1]), at([0, 0.02, 0.5]), at([0, 0.08, 0.78])], 8, (k) => 0.03 + 0.2 * pow(sin(Math.PI * pow(k, 0.8)), 0.7)), 7, backAndBelly(body[3], body[4]), bird);
      c.spike(at([0, 0.08, 0.72]), at([0, 0.02, 1.02]), 0.07, beak[2], bird, 4);
      c.sail([at([-0.05, 0.02, -0.6]), at([0.05, 0.02, -0.6])], [at([-0.24, 0.02, -1.05]), at([0.24, 0.02, -1.05])], 0.03, () => body[3], bird, 1);
      swings[bird] = [{ axis: 'up', by: 0.1, about: 0.4, from: from + 0.5 }];
      for (const [side, x] of SIDES) {
        const half = r.span / 2, root = c.bone(`${bird}-${side}`, at([x * 0.1, 0.08, 0.1]), bird), hand = c.bone(`${bird}-${side}-hand`, at([x * half * 0.5, 0.2, 0.15]), root);
        c.sail([[0.08, 0.08, 0.32], [half * 0.5, 0.2, 0.42], [half * 0.8, 0.17, 0.2], [half, 0.12, -0.22]].map((v) => at(sided(v as unknown as V, x))), [[0.08, 0.08, -0.16], [half * 0.5, 0.18, -0.08], [half * 0.78, 0.15, -0.14], [half * 0.97, 0.11, -0.28]].map((v) => at(sided(v as unknown as V, x))),
          0.05, (out) => (out > 0.7 ? tip[1] : wing[3]), [root, hand], 2);
        swings[root] = [{ axis: 'z', by: x * 0.42, about: x * 0.12, from }];
        swings[hand] = [{ axis: 'z', by: x * 0.4, about: -x * 0.15, from: from - 0.18 }];
      }
    });
    c.loop('idle', 1.1, swings);
    return c.done();
  },
});
