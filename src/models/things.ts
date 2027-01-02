// What is thrown, shot and called down: arrows, darts of light, balls of fire, burning rocks, a keepstone and a storm. None of them has states.
// Each stands on the ground as the contract asks, and the game sets its middle where the thing is.

import { BoxGeometry, IcosahedronGeometry, Matrix4, OctahedronGeometry, Vector3 } from 'three';
import { defineKind, t } from 'display-engine/core';
import { defineModelMaker } from 'display-engine/contracts/model';
import { shades, themeColor } from 'display-engine/theme';
import { hash2 } from 'display-engine/procgen/gen';
import { along, Clay, mix, type V, sin, cos, pow } from './clay.ts';

const ArrowKind = defineKind('arrow', { shaft: themeColor('muted'), head: themeColor('text'), fletch: themeColor('accent'), long: t.num(2) });

/** An arrow that flies toward +z. */
export const arrow = defineModelMaker({
  kind: ArrowKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), shaft = shades(look, r.shaft), head = shades(look, r.head), fletch = shades(look, r.fletch), half = r.long / 2, y = 0.16;
    c.tube([{ at: [0, y, -half], wide: 0.035 }, { at: [0, y, half * 0.8], wide: 0.035 }], 5, shaft[2], '');
    c.spike([0, y, half * 0.78], [0, y, half], 0.11, head[3], '', 4);
    for (const way of [0, 1, 2]) {
      const a = (way / 3) * Math.PI * 2 + Math.PI / 2, out = (far: number, z: number): V => [cos(a) * far, y + sin(a) * far, z];
      c.sail([out(0.03, -half * 0.55), out(0.16, -half * 0.8)], [out(0.03, -half), out(0.16, -half)], 0.02, () => fletch[2], '', 1);
    }
    return c.done();
  },
});

const DartKind = defineKind('dart', { core: themeColor('text'), rays: themeColor('accent'), size: t.num(0.5) });

/** A dart of light: a star of eight points, longer the way that it flies. */
export const dart = defineModelMaker({
  kind: DartKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), core = shades(look, r.core), rays = shades(look, r.rays), lit = c.surface('lit', { glow: rays[2] }), s = r.size;
    c.shape(new OctahedronGeometry(s, 0).scale(0.55, 0.55, 1.5).translate(0, s, 0), core[4], '', lit);
    for (const turn of [0, Math.PI / 4]) c.shape(new BoxGeometry(s * 1.15, s * 1.15, s * 0.3).rotateZ(turn).translate(0, s, 0), rays[3], '', lit);
    c.shape(new OctahedronGeometry(s, 0).rotateX(Math.PI / 2).translate(0, s, 0).scale(1, 1, 0.3), rays[2], '', lit);
    return c.done();
  },
});

const LumpKind = defineKind('lump', {
  rock: themeColor('background'),
  fire: themeColor('accent'),
  /** Metres across, how rough it is as a share of that, and the share of it that burns. */
  size: t.num(2),
  rough: t.num(0.25),
  burns: t.num(0.5),
  /** Times that its sides are cut finer. */
  cuts: t.int(2),
  seed: t.int(1),
});

/** A burning lump: cracks of fire in dark rock, or nearly all fire. */
export const lump = defineModelMaker({
  kind: LumpKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), rock = shades(look, r.rock), fire = shades(look, r.fire), lit = c.surface('lit', { glow: fire[2] }), g = new IcosahedronGeometry(1, r.cuts), p = g.getAttribute('position');
    const noise = (x: number, y: number, z: number, n: number): number => hash2(r.seed + n, Math.round(x * 50) + Math.round(z * 50) * 131, Math.round(y * 50));
    const burning: number[] = [], dark: number[] = [], at = new Vector3();
    for (let i = 0; i < p.count; i += 3) {
      const corners = [0, 1, 2].flatMap((k) => {
        at.fromBufferAttribute(p, i + k);
        at.multiplyScalar(1 - r.rough * noise(at.x, at.y, at.z, 0));
        return at.toArray();
      });
      const middle = [0, 1, 2].map((n) => (corners[n]! + corners[n + 3]! + corners[n + 6]!) / 3) as [number, number, number];
      (noise(...middle, 7) < r.burns ? burning : dark).push(...corners);
    }
    // Its lowest corner stands on the ground.
    const all = [...burning, ...dark], low = Math.min(...all.filter((_, i) => i % 3 === 1)), s = r.size / 2;
    for (const [list, paint, surface] of [[burning, fire, lit], [dark, rock, undefined]] as const) {
      if (list.length === 0) continue;
      c.faces(list.map((v, i) => (i % 3 === 1 ? v - low : v) * s), (n) => mix(paint[1], paint[4], hash2(r.seed, n, 3)), '', surface);
    }
    return c.done();
  },
});

const KeystoneKind = defineKind('keystone', { stone: themeColor('text'), band: themeColor('accent'), earth: themeColor('muted'), size: t.num(6) });

/** A keepstone: the first block of a castle, carved with a star on each side, with the earth it was torn from under it. */
export const keystone = defineModelMaker({
  kind: KeystoneKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), stone = shades(look, r.stone), band = shades(look, r.band), earth = shades(look, r.earth), s = r.size, glow = c.surface('lit', { rough: 0.4, glow: band[1] });
    c.tube([{ at: [0, 0, 0], wide: 0.1 }, { at: [0.1 * s, 0.3 * s, 0], wide: 0.3 * s }, { at: [0, 0.62 * s, 0.05 * s], wide: 0.46 * s }, { at: [0, 0.85 * s, 0], wide: 0.5 * s }], 7, (k) => mix(earth[0], earth[3], k), '');
    c.block([0, s * 1.15, 0], [s, s * 0.7, s], stone[2], '');
    c.block([0, s * 0.84, 0], [s * 1.12, s * 0.12, s * 1.12], stone[3], '');
    c.block([0, s * 1.5, 0], [s * 1.12, s * 0.14, s * 1.12], stone[3], '');
    // Stepped merlons along its top, and a star on each side.
    for (const x of [-0.45, 0, 0.45]) for (const z of [-0.45, 0, 0.45]) {
      if (x === 0 && z === 0) continue;
      c.block([x * s, s * 1.63, z * s], [s * 0.2, s * 0.16, s * 0.2], stone[3], '');
      c.block([x * s, s * 1.76, z * s], [s * 0.1, s * 0.12, s * 0.1], stone[4], '');
    }
    for (let side = 0; side < 4; side++) for (const turn of [0, Math.PI / 4]) {
      const g = new BoxGeometry(s * 0.34, s * 0.34, s * 0.05).rotateZ(turn).translate(0, s * 1.16, s * 0.5);
      c.shape(g.applyMatrix4(new Matrix4().makeRotationY((side * Math.PI) / 2)), band[3], '', glow);
    }
    return c.done();
  },
});

const CloudKind = defineKind('cloud', { top: themeColor('muted'), base: themeColor('background'), /** Metres across. */ size: t.num(42), puffs: t.int(22), seed: t.int(5) });

/** A storm: heaps of cloud, pale above and dark below. */
export const cloud = defineModelMaker({
  kind: CloudKind, version: 1,
  make: (r, look) => {
    const c = new Clay(), top = shades(look, r.top), base = shades(look, r.base), die = (i: number, n: number): number => hash2(r.seed, i, n);
    for (let i = 0; i < r.puffs; i++) {
      const far = Math.sqrt((i + 0.5) / r.puffs), a = i * 2.39996, big = r.size * (0.34 - far * 0.16 + die(i, 1) * 0.06), tall = big * 0.62;
      const y = tall * 0.5 + (1 - far) * r.size * 0.06 * die(i, 2);
      c.tube(along([[0, y - tall / 2, 0], [0, y + tall / 2, 0]].map(([, h]): V => [cos(a) * far * r.size * 0.36, h!, sin(a) * far * r.size * 0.33]), 8, (k) => (big / 2) * Math.sqrt(Math.max(0.0004, 1 - (2 * k - 1) ** 2 * 0.999))), 11,
        (k) => mix(base[1], top[3], pow(k, 1.3) + (die(i, 3) - 0.5) * 0.25), '');
    }
    return c.done();
  },
});
