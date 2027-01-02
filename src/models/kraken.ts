// The harbour maw: a kraken that shows its head, its beak and its arms above the water.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, mix, TURN, type Swing, type V, sin, cos, pow } from './clay.ts';

const KrakenKind = defineKind('kraken', {
  skin: themeColor('accent'),
  spots: themeColor('muted'),
  under: themeColor('text'),
  mouth: themeColor('background'),
  eye: themeColor('focus'),
  tooth: themeColor('text'),
  arms: t.int(8),
  /** Metres from its middle that its arms reach at rest. */
  reach: t.num(8.5),
});

export const kraken = defineModelMaker({
  kind: KrakenKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), skin = shades(look, r.skin), spots = shades(look, r.spots), under = shades(look, r.under), mouth = shades(look, r.mouth), eye = shades(look, r.eye), tooth = shades(look, r.tooth);
    const lit = c.surface('lit', { rough: 0.3, glow: eye[2] }), wet = c.surface('wet', { rough: 0.4 });
    c.bone('body', [0, 2, 0]);
    c.bone('crown', [0, 7, -0.8], 'body');
    c.bone('beak-up', [0, 5.0, 2.6], 'body');
    c.bone('beak-down', [0, 3.9, 2.6], 'body');
    const spotted = (k: number, a: number): number => mix(mix(skin[1], skin[3], k), spots[3], sin(a * 5 + k * 9) * sin(k * 24 - a * 2) > 0.5 ? 0.75 : 0);
    // A tall mantle that leans back to a point.
    c.tube(along([[0, 0, -0.4], [0, 2, 0], [0, 5, 0], [0, 7.5, -0.9], [0, 10, -2.6], [0, 12, -4.2]], 20, (k) => [3.9 * pow(sin(Math.PI * (0.24 + 0.755 * k)), 0.75) + 0.05, 3.7 * pow(sin(Math.PI * (0.24 + 0.755 * k)), 0.75) + 0.05]), 18, spotted, ['body', 'crown'], wet);
    for (const x of [1, -1]) {
      c.sail([[x * 1.1, 11, -3.5], [x * 2.6, 10.4, -3.6], [x * 3.3, 8.6, -3]], [[x * 0.9, 9, -2.4], [x * 2.0, 8.6, -2.3], [x * 2.5, 7.9, -2]], 0.3, (out) => mix(skin[2], spots[3], out), 'crown', 2, wet);
      c.ball([x * 2.35, 5.9, 2.55], [1.7, 1.5, 1.1], skin[1], 'body', wet, 2);
      c.ball([x * 2.4, 5.9, 2.85], [1.25, 1.15, 0.8], eye[3], 'body', lit, 2);
      c.ball([x * 2.4, 5.9, 3.2], [0.24, 0.95, 0.3], mouth[0], 'body');
      c.tube(along([[x * 1.3, 6.25, 3.35], [x * 2.35, 6.8, 3.35], [x * 3.5, 7.15, 2.3]], 6, (k) => 0.36 * sin(Math.PI * (0.15 + 0.7 * k))), 7, skin[0], 'body', wet);
    }
    // The mouth: a dark ring with teeth, and a hooked beak in it.
    c.tube(along([[0, 4.3, 2.9], [0, 4.3, 3.75]], 4, (k) => [2.0 - k * 0.12, 1.5 - k * 0.1]), 16, (k) => (k > 0.9 ? mouth[1] : skin[0]), 'body', wet);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TURN, x = cos(a), y = sin(a);
      c.spike([x * 1.72, 4.3 + y * 1.25, 3.65], [x * 1.1, 4.3 + y * 0.75, 4.45], 0.24, tooth[3], 'body', 4);
    }
    c.tube(along([[0, 5.0, 3.1], [0, 4.95, 4.3], [0, 4.1, 5.0]], 7, (k) => [0.85 * (1 - k * 0.94), 0.5 * (1 - k * 0.9)]), 8, (k) => mix(tooth[1], mouth[1], k), 'beak-up');
    c.tube(along([[0, 3.75, 3.1], [0, 3.6, 4.0], [0, 3.95, 4.6]], 6, (k) => [0.7 * (1 - k * 0.92), 0.38 * (1 - k * 0.88)]), 8, (k) => mix(tooth[0], mouth[1], k), 'beak-down');
    // Arms all round, each of three bones, that rise out of the water and curl.
    const calm: Record<string, Swing[]> = {}, strike: Record<string, (readonly [number, number, number, number])[]> = {}, flinch: typeof strike = {};
    for (let i = 0; i < r.arms; i++) {
      // None right in front of its mouth.
      const a = (0.13 + (i / (r.arms - 1)) * 0.74) * TURN, s = sin(a), z = cos(a), far = r.reach * (0.86 + 0.14 * ((i * 5) % 3) / 2), tall = 4.5 + ((i * 7) % 4);
      const at = (out: number, y: number): V => [s * out, y, z * out - 0.3], line = [at(2.6, 0.9), at(far * 0.55, 0.7), at(far * 0.85, tall * 0.55), at(far * 0.92, tall), at(far * 0.72, tall + 0.9), at(far * 0.62, tall + 0.1)];
      const bones = [c.bone(`arm-${i + 1}`, line[0]!, 'body'), c.bone(`arm-${i + 1}-b`, line[2]!, `arm-${i + 1}`), c.bone(`arm-${i + 1}-c`, line[3]!, `arm-${i + 1}-b`)];
      // The side with the suckers is pale. It is the one nearest the middle, up where the arm stands.
      c.tube(along(line, 17, (k) => 0.95 * pow(1 - k, 0.8) + 0.1), 9, (k, angle) => mix(mix(skin[2], skin[3], k), under[2], k > 0.25 && sin(angle) > 0.45 ? (sin(k * 75) > 0 ? 1 : 0.55) : 0), bones, wet);
      const bend = (by: number): [number, number, number] => [z * by, 0, -s * by], from = (i * 0.37) % 1;
      const swing = (by: number, later: number, about: number): Swing[] => [{ axis: 'x', by: z * by, about: z * about, from: from + later }, { axis: 'z', by: -s * by, about: -s * about, from: from + later }];
      calm[bones[0]!] = swing(0.1, 0, 0);
      calm[bones[1]!] = swing(0.2, -0.15, 0);
      calm[bones[2]!] = swing(0.34, -0.3, 0);
      // They draw up while it gathers lightning, and fall outward as it strikes.
      strike[bones[0]!] = [[0, 0, 0, 0], [0.6, ...bend(-0.22)], [0.85, ...bend(0.1)], [1.3, 0, 0, 0]];
      strike[bones[1]!] = [[0, 0, 0, 0], [0.6, ...bend(-0.45)], [0.85, ...bend(0.6)], [1.3, 0, 0, 0]];
      strike[bones[2]!] = [[0, 0, 0, 0], [0.6, ...bend(0.2)], [0.85, ...bend(0.9)], [1.3, 0, 0, 0]];
      flinch[bones[1]!] = [[0, 0, 0, 0], [0.12, ...bend(-0.5)], [0.5, 0, 0, 0]];
      flinch[bones[2]!] = [[0, 0, 0, 0], [0.12, ...bend(-0.5)], [0.5, 0, 0, 0]];
    }
    c.loop('idle', 3.2, { ...calm, crown: [{ axis: 'x', by: 0.05 }, { axis: 'z', by: 0.06, from: 0.25 }], 'beak-up': [{ axis: 'x', by: 0.08, about: -0.05 }], 'beak-down': [{ axis: 'x', by: 0.1, about: 0.08 }] });
    c.once('attack', 1.3, { ...strike, crown: [[0, 0, 0, 0], [0.6, -0.2, 0, 0], [0.85, 0.28, 0, 0], [1.3, 0, 0, 0]], 'beak-up': [[0, 0, 0, 0], [0.6, -0.5, 0, 0], [1.3, 0, 0, 0]], 'beak-down': [[0, 0, 0, 0], [0.6, 0.6, 0, 0], [1.3, 0, 0, 0]] });
    c.once('hurt', 0.5, { ...flinch, crown: [[0, 0, 0, 0], [0.1, -0.18, 0, 0.16], [0.5, 0, 0, 0]] });
    return c.done();
  },
});
