// The burrower: a worm in rings of hide, whose mouth opens in four. The lower part stays in the ground.

import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { along, Clay, mix, type V, sin, cos } from './clay.ts';

const WormKind = defineKind('worm', {
  hide: themeColor('accent'),
  belly: themeColor('text'),
  gullet: themeColor('background'),
  tooth: themeColor('text'),
  /** Metres from its foot to the top of its head, and how thick it is at its thickest. */
  height: t.num(10),
  girth: t.num(1.7),
  rings: t.int(13),
});

const JAWS = ['jaw-up', 'jaw-down', 'jaw-left', 'jaw-right'] as const;

export const worm = defineModelMaker({
  kind: WormKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), s = r.height / 10, hide = shades(look, r.hide), belly = shades(look, r.belly), gullet = shades(look, r.gullet), tooth = shades(look, r.tooth);
    const line: V[] = ([[0, 0, 0], [0, 2, -0.1], [0, 4.2, -0.3], [0, 6.2, -0.6], [0, 8, -0.3], [0, 8.9, 0.8], [0, 8.9, 2.1]] as V[]).map(([x, y, z]) => [x, y * s, z * s]);
    c.bone('foot', [0, 0, 0]);
    c.bone('waist', line[2]!, 'foot');
    c.bone('chest', line[3]!, 'waist');
    c.bone('neck', line[4]!, 'chest');
    c.bone('head', line[5]!, 'neck');
    // Each ring of its hide swells and then dips, darker in the dip.
    const swell = (k: number): number => Math.abs(sin(k * Math.PI * r.rings));
    const thick = (k: number): number => r.girth * s * (0.98 - 0.22 * k + (k > 0.8 ? (k - 0.8) * 0.5 : 0)) * (0.86 + 0.14 * swell(k));
    c.tube(along(line, r.rings * 4 + 1, thick), 14,
      (k, a) => mix(mix(hide[0], hide[k > 0.5 ? 3 : 2], 0.25 + 0.75 * swell(k)), belly[2], Math.max(0, -sin(a) - 0.35) * 1.3), ['foot', 'waist', 'chest', 'neck', 'head']);
    // The gullet, and the four jaws round it.
    const mouth = line[6]!, wide = thick(1);
    c.tube([{ at: [0, mouth[1], mouth[2] - 0.05 * s], wide: wide * 0.9 }, { at: [0, mouth[1], mouth[2] + 0.06 * s], wide: wide * 0.8 }], 14, gullet[1], 'head');
    JAWS.forEach((name, i) => {
      const a = [0.25, 0.75, 0.5, 0][i]! * Math.PI * 2, out: V = [cos(a), sin(a), 0];
      const at = (off: number, ahead: number): V => [out[0] * off * s, mouth[1] + out[1] * off * s, mouth[2] + ahead * s];
      c.bone(name, at(wide / s, -0.1), 'head');
      const petal = along([at(1.05, -0.35), at(1.25, 0.5), at(0.95, 1.25), at(0.3, 1.75)], 7, (k) => {
        const w = 0.95 * s * sin(Math.PI * (0.3 + 0.68 * k)), t = 0.2 * s * (1.1 - k * 0.6);
        return i < 2 ? [w, t] : [t, w];
      });
      c.tube(petal, 8, (k, angle) => (sin(angle) * (out[1] || 0) + cos(angle) * (out[0] || 0) > 0.2 ? hide[2] : mix(gullet[3], gullet[2], k)), name);
      for (const [off, ahead, side] of [[0.95, 0.55, -0.5], [0.95, 0.55, 0.5], [0.72, 1.1, -0.25], [0.72, 1.1, 0.25]] as const) {
        const foot = at(off, ahead), shift: V = [foot[0] + out[1] * side * s, foot[1] + out[0] * side * s, foot[2]];
        c.spike(shift, [shift[0] - out[0] * 0.55 * s, shift[1] - out[1] * 0.55 * s, shift[2] + 0.3 * s], 0.13 * s, tooth[3], name, 4);
      }
    });
    // Spines down its back.
    for (let i = 0; i < 6; i++) {
      const k = 0.5 + i * 0.075, [, y, z] = along(line, 101, thick)[Math.round(k * 100)]!.at, bone = k > 0.78 ? 'head' : k > 0.66 ? 'neck' : 'chest', off = thick(k) * 0.9;
      const back: V = k > 0.8 ? [0, y + off, z - off * 0.2] : [0, y + off * (k - 0.5), z - off];
      c.spike(back, [0, back[1] + 0.75 * s, back[2] - 0.45 * s], 0.28 * s, hide[1], bone, 4);
    }
    const shut: Record<(typeof JAWS)[number], V> = { 'jaw-up': [1, 0, 0], 'jaw-down': [-1, 0, 0], 'jaw-left': [0, 1, 0], 'jaw-right': [0, -1, 0] };
    // A jaw opens away from the middle of the mouth.
    const open = (name: (typeof JAWS)[number], by: number): V => [-shut[name][0] * by, -shut[name][1] * by, 0];
    c.loop('idle', 2.4, {
      waist: [{ axis: 'z', by: 0.07 }, { axis: 'x', by: 0.05, from: 0.25 }], chest: [{ axis: 'z', by: 0.09, from: 0.1 }], neck: [{ axis: 'x', by: 0.1, from: 0.4 }, { axis: 'y', by: 0.16, from: 0.2 }],
      ...Object.fromEntries(JAWS.map((name) => [name, [{ axis: shut[name][0] !== 0 ? 'x' : 'y', by: 0.16, about: open(name, 0.2)[0] + open(name, 0.2)[1], from: 0.3 } as const]])),
    });
    c.once('attack', 0.7, {
      chest: [[0, 0, 0, 0], [0.1, 0.3, 0, 0], [0.3, -0.16, 0, 0], [0.7, 0, 0, 0]], neck: [[0, 0, 0, 0], [0.1, 0.25, 0, 0], [0.3, -0.25, 0, 0], [0.7, 0, 0, 0]],
      ...Object.fromEntries(JAWS.map((name) => {
        const at = (time: number, by: number): readonly [number, number, number, number] => [time, ...open(name, by)];
        return [name, [at(0, 0.5), at(0.1, 0.95), at(0.35, 0.8), at(0.7, 0.2)]];
      })),
    });
    c.once('hurt', 0.45, { waist: [[0, 0, 0, 0], [0.08, -0.12, 0, 0.14], [0.45, 0, 0, 0]], chest: [[0, 0, 0, 0], [0.1, -0.22, 0, 0.2], [0.25, 0.1, 0, -0.1], [0.45, 0, 0, 0]], neck: [[0, 0, 0, 0], [0.1, -0.3, 0.3, 0], [0.45, 0, 0, 0]] });
    return c.done();
  },
});
