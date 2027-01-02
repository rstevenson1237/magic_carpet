// The great winged beasts: the ridge warden, which is a griffin, and the drakes, which are the cinderwing on two legs and the mountain sleeper on four.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, curve, mirrored, mix, type Swing, turned, type V, sin, pow } from './clay.ts';

const SIDES = [['left', 1], ['right', -1]] as const;
const sided = (x: number) => (v: V): V => (x > 0 ? v : mirrored(v));

const held = ([x, y, z]: V, by: number): Swing[] => [{ axis: 'x', about: x, by }, { axis: 'y', about: y }, { axis: 'z', about: z }];

const GriffinKind = defineKind('griffin', {
  coat: themeColor('muted'),
  plume: themeColor('text'),
  wing: themeColor('muted'),
  beak: themeColor('accent'),
  collar: themeColor('accent'),
  eye: themeColor('focus'),
  /** Metres from wing tip to wing tip. */
  span: t.num(11),
});

export const griffin = defineModelMaker({
  kind: GriffinKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), coat = shades(look, r.coat), plume = shades(look, r.plume), wing = shades(look, r.wing), beak = shades(look, r.beak), collar = shades(look, r.collar), eye = shades(look, r.eye);
    const gold = c.surface('gold', { rough: 0.35, metal: 0.3, glow: collar[0] });
    c.bone('body', [0, 2.2, 0]);
    c.bone('neck', [0, 2.8, 1.2], 'body');
    c.bone('head', [0, 4.1, 1.8], 'neck');
    c.bone('jaw', [0, 4.05, 2.2], 'head');
    c.bone('tail-1', [0, 2.3, -1.7], 'body');
    c.bone('tail-2', [0, 2.0, -3.0], 'tail-1');
    c.tube(along([[0, 2.25, -1.9], [0, 2.2, -1], [0, 2.15, 0.2], [0, 2.4, 1.1], [0, 2.7, 1.5]], 14, (k) => [0.35 + 0.62 * sin(Math.PI * (0.15 + 0.7 * k)) * (0.85 + 0.25 * k), 0.4 + 0.66 * sin(Math.PI * (0.12 + 0.72 * k)) * (0.8 + 0.3 * k)]), 12,
      (k, a) => mix(mix(coat[1], coat[3], 0.5 + 0.5 * sin(a)), plume[2], (k - 0.72) * 5 + 0.4 * sin(a * 6)), 'body');
    c.tube(along([[0, 2.35, 1.0], [0, 3.1, 1.55], [0, 3.8, 1.65], [0, 4.25, 1.85]], 12, (k) => 0.86 - k * 0.36 + 0.07 * (Math.round(k * 11) % 2)), 11, (k, a) => mix(plume[1], plume[4], (Math.round(k * 11) % 2) * 0.55 + 0.2 + 0.25 * sin(a)), ['body', 'neck', 'head']);
    c.tube(along([[0, 2.95, 1.42], [0, 3.15, 1.56]], 3, () => 0.92), 14, (_, a) => (sin(a * 7) > 0 ? collar[4] : collar[2]), 'neck', gold);
    // The head of an eagle: a hooked beak, a heavy brow and a crest.
    c.ball([0, 4.4, 1.95], [1.05, 1.0, 1.3], (up) => plume[up > 0.5 ? 4 : 3], 'head', undefined, 2);
    c.tube(along([[0, 4.42, 2.45], [0, 4.45, 2.95], [0, 4.25, 3.3], [0, 3.85, 3.38]], 8, (k) => [0.34 * (1 - k) + 0.03, 0.32 * (1 - k * 0.9)]), 8, (k) => mix(beak[3], beak[1], k), 'head');
    c.tube(along([[0, 4.12, 2.4], [0, 4.05, 2.8], [0, 4.0, 3.05]], 5, (k) => [0.24 * (1 - k * 0.85), 0.12]), 7, beak[1], 'jaw');
    for (const [side, x] of SIDES) {
      const at = sided(x);
      c.ball(at([0.42, 4.52, 2.3]), [0.2, 0.24, 0.26], eye[3], 'head', gold, 0);
      c.block(at([0.38, 4.72, 2.35]), [0.16, 0.1, 0.42], plume[2], 'head', [0.25, x * 0.15, -x * 0.35]);
      c.spike(at([0.3, 4.75, 1.75]), at([0.5, 5.5, 1.2]), 0.16, plume[2], 'head', 4);
      // Forelegs of an eagle, hind legs of a lion.
      c.bone(`fore-${side}`, at([0.6, 2.0, 0.95]), 'body');
      c.tube(along([[0.6, 2.2, 0.9], [0.7, 1.3, 1.1], [0.68, 0.55, 0.95], [0.68, 0.2, 1.1]].map((v) => at(v as unknown as V)), 9, (k) => 0.4 * (1 - k * 0.68)), 8, (k) => (k > 0.5 ? beak[2] : plume[2]), `fore-${side}`);
      for (const toe of [-0.22, 0, 0.22]) c.spike(at([0.68 + toe * 0.5, 0.16, 1.1]), at([0.68 + toe * 1.5, 0.02, 1.62]), 0.11, beak[1], `fore-${side}`, 4);
      c.bone(`hind-${side}`, at([0.55, 2.1, -1.2]), 'body');
      c.tube(along([[0.5, 2.3, -1.2], [0.72, 1.55, -0.95], [0.72, 0.9, -1.45], [0.72, 0.2, -1.3]].map((v) => at(v as unknown as V)), 9, (k) => 0.58 * (1 - k * 0.66)), 8, (k) => mix(coat[2], coat[1], k), `hind-${side}`);
      c.ball(at([0.72, 0.17, -1.12]), [0.42, 0.32, 0.72], coat[1], `hind-${side}`);
      // A wing of two bones, its feathers in three rows.
      const half = r.span / 2, line: V[] = [[0.5, 3.0, 0.7], [half * 0.45, 3.7, 0.95], [half * 0.75, 3.75, 0.5], [half, 3.5, -0.6]], ends: V[] = [[0.45, 2.85, -0.9], [half * 0.42, 3.3, -1.55], [half * 0.72, 3.35, -1.75], [half * 0.98, 3.35, -1.5]], n = 13;
      const shoulder = c.bone(`wing-${side}`, at(line[0]!), 'body'), hand = c.bone(`hand-${side}`, at(line[1]!), shoulder);
      c.sail(Array.from({ length: n }, (_, i) => at(curve(line, i / (n - 1)))), Array.from({ length: n }, (_, i) => { const [px, py, pz] = curve(ends, i / (n - 1)); return at([px, py, pz - (i % 2) * 0.32]); }), 0.16,
        (out, back) => mix(mix(wing[3], wing[1], back), plume[4], back < 0.4 ? 0.5 : back > 0.9 && out > 0.1 ? 0.3 : Math.round(out * 12) % 2 === 0 ? 0.14 : 0), [shoulder, hand], 4);
      c.tube(along(line.map(at), 9, (k) => 0.24 * (1 - k * 0.75)), 7, plume[3], [shoulder, hand]);
    }
    c.tube(along([[0, 2.3, -1.7], [0, 2.1, -2.6], [0, 1.8, -3.4], [0, 2.0, -4.1]], 9, (k) => 0.19 - k * 0.08), 6, coat[2], ['tail-1', 'tail-2']);
    c.ball([0, 2.15, -4.3], [0.5, 0.5, 0.85], plume[1], 'tail-2');
    const tail = { 'tail-1': [{ axis: 'y', by: 0.18 }], 'tail-2': [{ axis: 'y', by: 0.35, from: -0.2 }, { axis: 'x', by: 0.1 }] } as const;
    // On its nest it folds its wings against its sides, and looks about.
    const folded = Object.fromEntries(SIDES.flatMap(([side, x]) => [
      [`wing-${side}`, held(turned([-1.1, 0, 0], [0, x * 1.2, 0], [0.22, 0, 0]), 0.02)], [`hand-${side}`, held([0, x * 0.1, x * 0.3], 0)],
    ] as [string, Swing[]][]));
    c.loop('idle', 4, { ...tail, ...folded, neck: [{ axis: 'x', by: 0.03 }], head: [{ axis: 'y', by: 0.5 }, { axis: 'x', by: 0.05, times: 2 }] });
    c.loop('walk', 0.9, {
      ...tail, body: [{ axis: 'up', by: 0.14, from: 0.5 }, { axis: 'x', about: 0.05 }], neck: [{ axis: 'x', about: 0.35, by: 0.03 }], head: [{ axis: 'x', about: -0.3 }],
      ...Object.fromEntries(SIDES.flatMap(([side, x]) => [
        [`wing-${side}`, [{ axis: 'z', by: x * 0.55, about: x * 0.1 }]], [`hand-${side}`, [{ axis: 'z', by: x * 0.45, from: -0.2 }]], [`fore-${side}`, [{ axis: 'x', about: 0.75, by: 0.05 }]], [`hind-${side}`, [{ axis: 'x', about: 0.95, by: 0.06 }]],
      ] as [string, Swing[]][])),
    });
    c.once('attack', 0.7, { neck: [[0, 0.35, 0, 0], [0.14, -0.35, 0, 0], [0.3, 0.6, 0, 0], [0.7, 0.35, 0, 0]], head: [[0, -0.3, 0, 0], [0.14, -0.3, 0, 0], [0.3, -0.5, 0, 0], [0.7, -0.3, 0, 0]], jaw: [[0, 0, 0, 0], [0.14, 0.55, 0, 0], [0.45, 0.5, 0, 0], [0.7, 0, 0, 0]] }, 'walk');
    c.once('hurt', 0.45, { body: [[0, 0, 0, 0], [0.1, -0.2, 0, 0.3], [0.45, 0, 0, 0]], neck: [[0, 0.35, 0, 0], [0.1, -0.1, 0.3, 0], [0.45, 0.35, 0, 0]] }, 'walk');
    return c.done();
  },
});

const DrakeKind = defineKind('drake', {
  hide: themeColor('accent'),
  belly: themeColor('text'),
  wing: themeColor('accent'),
  horn: themeColor('text'),
  fire: themeColor('focus'),
  /** Metres from wing tip to wing tip, and from its feet to the top of its horns. */
  span: t.num(15),
  height: t.num(4),
  /** How stout its body and neck are, as a share of the model's. */
  stout: t.num(1),
  legs: t.int(2),
  /** Plates down its back. */
  plates: t.int(9),
}, { check: (d) => (d.legs === 2 || d.legs === 4 ? [] : ['legs must be 2 or 4']) });

export const drake = defineModelMaker({
  kind: DrakeKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), s = r.height / 4, f = r.stout, hide = shades(look, r.hide), belly = shades(look, r.belly), wing = shades(look, r.wing), horn = shades(look, r.horn), fire = shades(look, r.fire);
    const lit = c.surface('lit', { rough: 0.5, glow: fire[2] });
    const at = (x: number, y: number, z: number): V => [x * s, y * s, z * s];
    c.bone('body', at(0, 1.5, 0));
    c.bone('neck-1', at(0, 1.7, 1.5), 'body');
    c.bone('neck-2', at(0, 2.3, 2.7), 'neck-1');
    c.bone('head', at(0, 2.9, 3.7), 'neck-2');
    c.bone('jaw', at(0, 2.75, 3.9), 'head');
    c.bone('tail-1', at(0, 1.5, -1.6), 'body');
    c.bone('tail-2', at(0, 1.35, -3.2), 'tail-1');
    c.bone('tail-3', at(0, 1.35, -4.7), 'tail-2');
    // One body from the tip of the tail to the back of the head.
    const spine: V[] = [at(0, 1.5, -6), at(0, 1.35, -4.2), at(0, 1.4, -2.4), at(0, 1.55, -0.8), at(0, 1.6, 0.8), at(0, 1.95, 2.1), at(0, 2.55, 3.1), at(0, 2.9, 3.75)];
    const thick = (k: number): number => s * (0.06 + (k < 0.45 ? 1.0 * f * pow(k / 0.45, 1.35) : k < 0.62 ? 1.0 * f : lerpTo(1.0 * f, 0.36 * (0.5 + f / 2), (k - 0.62) / 0.3)));
    const count = 34;
    c.tube(along(spine, count, (k) => [thick(k) * 0.92, thick(k)]), 12,
      (k, a) => (sin(a) < -0.45 ? mix(belly[2], belly[1], Math.round(k * (count - 1)) % 2) : mix(mix(hide[3], hide[0], Math.max(0, sin(a)) ** 2 * 0.8), hide[1], Math.round(k * (count - 1)) % 3 === 0 ? 0.5 : 0)),
      ['tail-3', 'tail-2', 'tail-1', 'body', 'neck-1', 'neck-2', 'head']);
    // Plates down the back, and a barb on the tail.
    for (let i = 0; i < r.plates; i++) {
      const k = 0.2 + (i / (r.plates - 1)) * 0.68, [x, y, z] = curve(spine, k), up = thick(k) * 0.9, big = s * (0.34 + 0.3 * sin(Math.PI * (k - 0.1)));
      const bone = k < 0.24 ? 'tail-3' : k < 0.34 ? 'tail-2' : k < 0.42 ? 'tail-1' : k < 0.66 ? 'body' : k < 0.8 ? 'neck-1' : 'neck-2';
      c.sail([[x, y + up * 0.85, z + big * 0.8], [x, y + up + big, z - big * 0.5]], [[x, y + up * 0.85, z - big * 0.6], [x, y + up + big * 0.98, z - big * 0.62]], 0.16 * s, () => horn[1], bone, 2);
    }
    for (const x of [1, -1]) c.spike(at(0, 1.5, -5.8), at(x * 0.55, 1.5, -6.5), 0.2 * s, horn[1], 'tail-3', 4);
    // The head: a wedge with a heavy jaw, horns that sweep back, and eyes that burn.
    c.tube(along([at(0, 2.95, 3.35), at(0, 3.1, 3.9), at(0, 2.98, 4.6), at(0, 2.85, 5.15)], 9, (k) => [s * (0.5 - 0.26 * k + 0.05 * sin(Math.PI * k * 2)), s * (0.42 - 0.24 * k)]), 9, (k, a) => mix(hide[2], hide[0], Math.max(0, sin(a)) * 0.5 + (k > 0.9 ? 0.4 : 0)), 'head');
    c.tube(along([at(0, 2.68, 3.6), at(0, 2.55, 4.2), at(0, 2.6, 4.95)], 7, (k) => [s * (0.42 - 0.24 * k), s * (0.17 - 0.07 * k)]), 8, (k, a) => (sin(a) > 0.2 ? fire[2] : mix(belly[1], hide[1], 0.5)), 'jaw');
    for (const [side, x] of SIDES) {
      c.ball(at(x * 0.37, 3.2, 4.0), [0.16 * s, 0.17 * s, 0.3 * s], fire[4], 'head', lit, 0);
      c.block(at(x * 0.34, 3.34, 4.0), [0.24 * s, 0.1 * s, 0.56 * s], hide[0], 'head', [0.2, 0, -x * 0.35]);
      c.tube(along([at(x * 0.25, 3.25, 3.6), at(x * 0.45, 3.7, 3.1), at(x * 0.6, 3.85, 2.5)], 7, (k) => s * (0.17 * (1 - k) + 0.01)), 6, (k) => mix(horn[1], horn[4], k), 'head');
      c.spike(at(x * 0.42, 2.95, 3.6), at(x * 0.95, 3.0, 3.05), 0.15 * s, horn[2], 'head', 4);
      c.spike(at(x * 0.12, 3.02, 5.0), at(x * 0.16, 3.25, 5.12), 0.07 * s, hide[0], 'head', 4);
      for (const z of [4.35, 4.65, 4.95]) c.spike(at(x * 0.26 * (1.3 - (z - 4.35) * 0.7), 2.82, z), at(x * 0.24 * (1.3 - (z - 4.35) * 0.7), 2.56, z + 0.05), 0.06 * s, horn[4], 'head', 3);
      // Legs, tucked up in flight by the clips.
      const leg = (name: string, z: number, big: number): void => {
        c.bone(`${name}-${side}`, at(x * 0.7 * f, 1.4, z), 'body');
        c.tube(along([at(x * 0.6 * f, 1.6, z), at(x * 1.0 * f, 1.1, z + 0.35), at(x * 0.95 * f, 0.6, z - 0.25), at(x * 0.95 * f, 0.15, z + 0.05)], 9, (k) => s * big * (0.44 - 0.3 * k)), 7, (k) => mix(hide[2], hide[0], k), `${name}-${side}`);
        for (const toe of [-0.28, 0, 0.28]) c.spike(at(x * 0.95 * f + toe * 0.5, 0.14, z), at(x * 0.95 * f + toe * 1.4, 0.02, z + 0.65), 0.11 * s, horn[2], `${name}-${side}`, 4);
      };
      leg('hind', -0.9, 1);
      if (r.legs === 4) leg('fore', 1.05, 0.85);
      // A wing of skin between three fingers.
      const half = r.span / 2 / s, line: V[] = [at(x * 0.6 * f, 2.1, 0.9), at(x * half * 0.36, 3.0, 1.3), at(x * half * 0.68, 3.1, 0.9), at(x * half, 2.8, -0.7)];
      const ends: V[] = [at(x * 0.5 * f, 1.75, -1.5), at(x * half * 0.3, 2.3, -2.1), at(x * half * 0.58, 2.4, -2.3), at(x * half * 0.97, 2.72, -0.95)], n = 13;
      const shoulder = c.bone(`wing-${side}`, line[0]!, 'body'), hand = c.bone(`hand-${side}`, line[1]!, shoulder), tip = c.bone(`tip-${side}`, line[2]!, hand), bones = [shoulder, hand, tip];
      const front = Array.from({ length: n }, (_, i) => curve(line, i / (n - 1)));
      // The skin is drawn in between the fingers.
      const back = Array.from({ length: n }, (_, i): V => { const k = i / (n - 1), [bx, by, bz] = curve(ends, k); return [bx, by, bz + s * 0.75 * Math.abs(sin(k * Math.PI * 4)) * (1 - k * 0.5)]; });
      c.sail(front, back, 0.14 * s, (out, far) => mix(mix(wing[1], wing[3], far), hide[0], Math.round(out * 12) % 3 === 0 ? 0.5 : far < 0.1 ? 0.6 : 0), bones, 4);
      c.tube(along(line, 11, (k) => s * (0.24 * (1 - k) + 0.05)), 7, hide[1], bones);
      for (const i of [3, 6, 9]) c.tube([{ at: front[i]!, wide: 0.1 * s }, { at: back[i]!, wide: 0.03 * s }], 5, hide[1], i < 5 ? hand : tip);
      c.spike(line[1]!, [line[1]![0], line[1]![1] + 0.55 * s, line[1]![2] + 0.35 * s], 0.11 * s, horn[3], shoulder, 4);
    }
    const legs = r.legs === 4 ? ['hind', 'fore'] : ['hind'], beat = r.legs === 4 ? 1.7 : 0.95;
    c.loop('idle', beat, {
      body: [{ axis: 'up', by: 0.16 * s, about: 1.1 * s, from: 0.5 }], 'neck-1': [{ axis: 'x', by: 0.05, from: 0.3 }], 'neck-2': [{ axis: 'x', by: 0.06, from: 0.1 }], head: [{ axis: 'x', by: 0.05, from: 0.6 }],
      'tail-1': [{ axis: 'x', by: 0.08, from: 0.2 }, { axis: 'y', by: 0.06 }], 'tail-2': [{ axis: 'x', by: 0.12 }, { axis: 'y', by: 0.12, from: -0.15 }], 'tail-3': [{ axis: 'x', by: 0.16, from: -0.2 }, { axis: 'y', by: 0.2, from: -0.3 }],
      ...Object.fromEntries(SIDES.flatMap(([side, x]) => [
        [`wing-${side}`, [{ axis: 'z', by: x * 0.55, about: x * 0.12 }]], [`hand-${side}`, [{ axis: 'z', by: x * 0.35, about: -x * 0.05, from: -0.16 }]], [`tip-${side}`, [{ axis: 'z', by: x * 0.35, from: -0.3 }]],
        ...legs.map((name) => [`${name}-${side}`, [{ axis: 'x', about: 0.85, by: 0.05 }]]),
      ] as [string, Swing[]][])),
    });
    // It draws its head back, then throws it forward with its jaws wide, for as long as a breath lasts.
    c.once('attack', 1.1, {
      'neck-1': [[0, 0, 0, 0], [0.12, -0.3, 0, 0], [0.3, 0.22, 0, 0], [0.8, 0.18, 0, 0], [1.1, 0, 0, 0]], 'neck-2': [[0, 0, 0, 0], [0.12, -0.35, 0, 0], [0.3, 0.2, 0, 0], [0.8, 0.15, 0, 0], [1.1, 0, 0, 0]],
      head: [[0, 0, 0, 0], [0.12, 0.3, 0, 0], [0.3, -0.35, 0, 0], [0.8, -0.3, 0, 0], [1.1, 0, 0, 0]], jaw: [[0, 0.1, 0, 0], [0.12, 0.45, 0, 0], [0.3, 0.75, 0, 0], [0.8, 0.7, 0, 0], [1.1, 0, 0, 0]],
    }, 'idle');
    c.once('hurt', 0.5, { body: [[0, 0, 0, 0], [0.1, -0.12, 0, 0.28], [0.5, 0, 0, 0]], 'neck-1': [[0, 0, 0, 0], [0.1, -0.3, 0.3, 0], [0.5, 0, 0, 0]], head: [[0, 0, 0, 0], [0.1, -0.3, 0, 0.3], [0.5, 0, 0, 0]], jaw: [[0, 0, 0, 0], [0.1, 0.6, 0, 0], [0.5, 0, 0, 0]] }, 'idle');
    return c.done();
  },
});

/** From one size to another, slowly at both ends. */
function lerpTo(a: number, b: number, k: number): number {
  const t = Math.max(0, Math.min(1, k));
  return a + (b - a) * t * t * (3 - 2 * t);
}
