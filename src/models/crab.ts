// The hoarder: a crab whose shell is crusted with the gold and glass that it has eaten. And its egg.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, mix, TURN, type V, sin, cos, pow } from './clay.ts';

const CrabKind = defineKind('crab', {
  shell: themeColor('accent'),
  limb: themeColor('accent'),
  claw: themeColor('accent'),
  eye: themeColor('text'),
  gold: themeColor('focus'),
  glass: themeColor('muted'),
  /** How many lumps of treasure are in its shell. */
  lumps: t.int(16),
});

const LEGS = 3, SIDES = [['left', 1], ['right', -1]] as const;

export const crab = defineModelMaker({
  kind: CrabKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), shell = shades(look, r.shell), limb = shades(look, r.limb), claw = shades(look, r.claw), eye = shades(look, r.eye), gold = shades(look, r.gold), glass = shades(look, r.glass);
    const shine = c.surface('treasure', { rough: 0.35, metal: 0.3, glow: gold[1] });
    c.bone('body', [0, 1.1, 0]);
    // A broad shell, higher at the back, over a pale underside.
    const wide = (k: number): number => 2.25 * pow(sin(Math.PI * (0.06 + 0.88 * k)), 0.55), dome = (k: number): number => 0.95 * pow(sin(Math.PI * (0.05 + 0.8 * k)), 0.7);
    c.tube(along([[0, 1.35, -1.75], [0, 1.45, -0.6], [0, 1.3, 0.6], [0, 1.15, 1.6]], 13, (k) => [wide(k), dome(k)]), 20,
      (k, a) => (sin(a) < -0.15 ? mix(shell[3], limb[4], 0.5) : mix(shell[2], shell[0], Math.abs(cos(a * 3)) ** 6 * 0.7 + (k < 0.1 || k > 0.93 ? 0.5 : 0))), 'body');
    // Spikes round its rim.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TURN, x = cos(a), z = sin(a);
      if (z > 0.8) continue;
      c.spike([x * 2.05, 1.35, z * 1.5 - 0.05], [x * 2.6, 1.55, z * 1.95 - 0.05], 0.2, shell[1], 'body', 4);
    }
    // Treasure, thickest on top, laid in the turn of a sunflower so that it never lines up.
    c.ball([0, 2.3, -0.3], [2.7, 1.1, 2.0], gold[1], 'body', shine);
    for (let i = 0; i < r.lumps; i++) {
      const far = Math.sqrt((i + 0.5) / r.lumps), a = i * 2.39996, x = cos(a) * far * 1.5, z = sin(a) * far * 1.1 - 0.3, y = 2.95 - far * far * 0.95, big = 0.95 - far * 0.3;
      if (i % 4 === 3) c.ball([x, y + 0.1, z], [big * 0.7, big * 1.3, big * 0.7], glass[3], 'body', shine, 0);
      else if (i % 4 === 1) c.block([x, y, z], [big, 0.16, big], gold[3], 'body', [0.5 * sin(a), a, 0.5 * cos(a)], shine);
      else c.ball([x, y, z], [big, big * 0.8, big], gold[2 + (i % 2)]!, 'body', shine, 0);
    }
    // Eyes on stalks, and a mouth between them.
    for (const [side, x] of SIDES) {
      c.bone(`eye-${side}`, [x * 0.5, 1.7, 1.25], 'body');
      c.tube(along([[x * 0.5, 1.6, 1.2], [x * 0.58, 2.3, 1.45], [x * 0.62, 2.95, 1.5]], 5, (k) => 0.16 - k * 0.05), 6, limb[2], `eye-${side}`);
      c.ball([x * 0.62, 3.1, 1.5], [0.52, 0.56, 0.52], eye[3], `eye-${side}`);
      c.ball([x * 0.62, 3.1, 1.72], [0.22, 0.32, 0.16], look.line, `eye-${side}`);
      c.spike([x * 0.28, 1.0, 1.55], [x * 0.1, 0.75, 1.95], 0.14, shell[0], 'body', 4);
    }
    // Claws: a thick one on each side, held in front.
    for (const [side, x] of SIDES) {
      c.bone(`arm-${side}`, [x * 1.7, 1.1, 1.0], 'body');
      c.bone(`claw-${side}`, [x * 2.35, 1.15, 1.9], `arm-${side}`);
      c.bone(`pinch-${side}`, [x * 2.2, 1.5, 2.5], `claw-${side}`);
      c.tube(along([[x * 1.5, 1.15, 0.8], [x * 2.3, 1.0, 1.3], [x * 2.4, 1.15, 2.0]], 6, (k) => 0.28 + k * 0.15), 7, limb[2], `arm-${side}`);
      c.tube(along([[x * 2.4, 1.1, 1.75], [x * 2.35, 1.15, 2.5], [x * 2.0, 0.95, 3.2], [x * 1.6, 0.95, 3.6]], 9, (k) => [0.62 * sin(Math.PI * (0.22 + 0.74 * k)) + 0.04, 0.5 * sin(Math.PI * (0.22 + 0.76 * k)) + 0.03]), 9,
        (k, a) => mix(claw[1], claw[3], 0.5 + 0.5 * sin(a) - k * 0.3), `claw-${side}`);
      c.tube(along([[x * 2.35, 1.5, 2.35], [x * 2.1, 1.75, 3.0], [x * 1.6, 1.4, 3.55]], 7, (k) => 0.34 * sin(Math.PI * (0.3 + 0.68 * k)) + 0.02), 7, (k) => mix(claw[3], shell[0], k), `pinch-${side}`);
    }
    // Legs, each bent at the knee.
    for (const [side, x] of SIDES) {
      for (let i = 0; i < LEGS; i++) {
        const z = 0.45 - i * 0.75, out = 2.85 - Math.abs(i - 1) * 0.2, name = `leg-${side}-${i + 1}`;
        c.bone(name, [x * 1.6, 1.1, z * 0.8], 'body');
        c.tube(along([[x * 1.5, 1.05, z * 0.8], [x * 2.25, 1.75, z * 1.15], [x * out, 0.9, z * 1.45], [x * (out + 0.15), 0, z * 1.6]], 9, (k) => 0.34 * (1 - k * 0.8)), 6, (k) => mix(limb[3], limb[0], k), name);
      }
    }
    const gait = (big: number, duration: number, state: string): void => c.loop(state, duration, {
      body: [{ axis: 'z', by: 0.03 * big }, { axis: 'up', by: 0.05, about: 0.05, times: 2, from: 0.25 }],
      ...Object.fromEntries(SIDES.flatMap(([side, x]) => [
        ...Array.from({ length: LEGS }, (_, i) => [`leg-${side}-${i + 1}`, [{ axis: 'y', by: 0.24 * big, from: (i + (x > 0 ? 0 : 1)) * 0.5 }, { axis: 'z', by: 0.07 * big, about: x * 0.07 * big, from: (i + (x > 0 ? 0 : 1)) * 0.5 + 0.25 }] as const]),
        [`arm-${side}`, [{ axis: 'y', by: 0.1, from: x * 0.15 }] as const], [`pinch-${side}`, [{ axis: 'x', by: 0.16, about: -0.1, from: x * 0.2 }] as const],
        [`eye-${side}`, [{ axis: 'x', by: 0.14, from: 0.3 }, { axis: 'z', by: 0.1, from: x * 0.2 }] as const],
      ])),
    });
    gait(0.25, 2.4, 'idle');
    gait(1, 0.6, 'walk');
    c.once('attack', 0.6, Object.fromEntries([['body', [[0, 0, 0, 0], [0.12, -0.06, 0, 0], [0.28, 0, 0, 0], [0.6, 0, 0, 0]] as const], ...SIDES.flatMap(([side, x]) => [
      [`arm-${side}`, [[0, 0, 0, 0], [0.12, -0.75, x * 0.25, 0], [0.28, 0.02, -x * 0.35, 0], [0.6, 0, 0, 0]] as const],
      [`pinch-${side}`, [[0, 0, 0, 0], [0.12, -0.85, 0, 0], [0.28, 0, 0, 0], [0.6, -0.1, 0, 0]] as const],
    ])]));
    c.once('hurt', 0.4, Object.fromEntries([['body', [[0, 0, 0, 0], [0.07, -0.02, 0.12, 0.015], [0.2, 0.01, -0.06, -0.01], [0.4, 0, 0, 0]] as const], ...SIDES.map(([side, x]) => [`eye-${side}`, [[0, 0, 0, 0], [0.07, 0.8, 0, -x * 0.3], [0.4, 0, 0, 0]] as const])]));
    return c.done();
  },
});

const EggKind = defineKind('egg', { shell: themeColor('text'), spots: themeColor('accent') });

export const egg = defineModelMaker({
  kind: EggKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), shell = shades(look, r.shell), spots = shades(look, r.spots);
    c.bone('egg', [0, 0, 0]);
    c.tube(along([[0, 0, 0], [0, 1.2, 0], [0, 2.4, 0]], 13, (k) => 0.95 * Math.sqrt(Math.max(0, 1 - (2 * k - 0.92) ** 2 * (k > 0.46 ? 0.86 : 1.18))) + 0.02), 12,
      (k, a) => (sin(a * 3 + k * 23) * sin(k * 15 + a * 2) > 0.45 ? spots[2] : mix(shell[1], shell[3], k)), 'egg');
    c.loop('idle', 2.6, { egg: [{ axis: 'z', by: 0.06, times: 3 }, { axis: 'x', by: 0.03, times: 2 }] });
    c.once('hurt', 0.3, { egg: [[0, 0, 0, 0], [0.06, 0.16, 0, 0.12], [0.3, 0, 0, 0]] });
    return c.done();
  },
});
