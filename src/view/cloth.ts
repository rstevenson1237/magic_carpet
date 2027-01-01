// Cloth that moves as cloth does: points joined by threads that hardly stretch, pushed by the air that flows over them. It is for show only, so it
// may use any maths and any clock. Everything is in the frame of what carries the cloth, where the air comes at it as it flies.

import { type DataOf } from 'display-engine/core';
import { valueNoise } from 'display-engine/procgen/gen';
import { type ClothKind } from '../sim/looks.ts';

export type ClothData = DataOf<typeof ClothKind.schema>;
interface Vec { x: number; y: number; z: number }

/** Seconds in one step, and the most steps in a frame: after a pause longer than that, it just goes on from where it was. */
const STEP = 1 / 90, MOST = 12;
/** The fastest that a point moves, in metres a second, so that no jolt can tear the cloth. */
const FASTEST = 14;

export class Cloth {
  /** x, y and z of each point, row by row from the back (-z) to the front. */
  readonly points: Float32Array;
  readonly #before: Float32Array;
  readonly #rest: Float32Array;
  /** How firmly each point is held at rest: 1 is fixed. */
  readonly #hold: Float32Array;
  /** Pairs of points that a thread joins, its length, and how stiff it is. */
  readonly #threads: { a: number; b: number; long: number; stiff: number }[] = [];
  readonly #across: number;
  readonly #rows: number;
  readonly #settings: ClothData;
  #owed = 0;
  #time = 0;
  /** How far the gusts have run along the cloth. */
  #run = 0;

  /** `rest` and `hold` are given the place of a point as shares from 0 to 1: across, and from the back to the front. */
  constructor(settings: ClothData, across: number, rows: number, rest: (u: number, v: number) => Vec, hold: (u: number, v: number) => number) {
    this.#settings = settings;
    this.#across = across;
    this.#rows = rows;
    const count = across * rows;
    this.points = new Float32Array(count * 3);
    this.#hold = new Float32Array(count);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < across; i++) {
        const u = i / (across - 1), v = j / (rows - 1), { x, y, z } = rest(u, v);
        this.points.set([x, y, z], (j * across + i) * 3);
        this.#hold[j * across + i] = hold(u, v);
      }
    }
    this.#before = this.points.slice();
    this.#rest = this.points.slice();
    const join = (i: number, j: number, di: number, dj: number, stiff: number): void => {
      if (i + di < 0 || i + di >= across || j + dj >= rows) return;
      const a = j * across + i, b = (j + dj) * across + i + di, p = this.#rest;
      this.#threads.push({ a, b, stiff, long: Math.hypot(p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!) });
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < across; i++) {
        join(i, j, 1, 0, 1);
        join(i, j, 0, 1, 1);
        join(i, j, 1, 1, 0.5);
        join(i, j, -1, 1, 0.5);
        join(i, j, 2, 0, settings.stiffness);
        join(i, j, 0, 2, settings.stiffness);
      }
    }
  }

  /** Moves the cloth on. `air` is the wind that it feels, and `pull` what its carrier's own speeding up, slowing and turning does to it, in metres a second squared. */
  move(seconds: number, air: Vec, pull: Vec): void {
    this.#owed = Math.min(this.#owed + Math.max(0, seconds), STEP * MOST);
    for (; this.#owed >= STEP; this.#owed -= STEP) this.#step(air, pull);
  }

  #step(air: Vec, pull: Vec): void {
    const { points: p, settings: s } = { points: this.points, settings: this.#settings }, before = this.#before, across = this.#across, rows = this.#rows;
    const speed = Math.hypot(air.x, air.y, air.z), keep = 1 - Math.min(0.9, s.damping * STEP);
    this.#time += STEP;
    // Gusts cross the cloth more slowly than the air does, held back by it. Much faster, and the eye would see only a flicker.
    this.#run += (s.gustSpeed + speed * s.gustShare) * STEP;
    const sx = speed > 0.01 ? air.x / speed : 0, sz = speed > 0.01 ? air.z / speed : -1, strength = s.gusts * (s.stillAir + speed);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < across; i++) {
        const k = j * across + i, hold = this.#hold[k]!, n = k * 3;
        if (hold >= 1) continue;
        const x = p[n]!, y = p[n + 1]!, z = p[n + 2]!;
        // The way the cloth faces here, from the points beside it.
        const l = (j * across + Math.max(0, i - 1)) * 3, r = (j * across + Math.min(across - 1, i + 1)) * 3, d = (Math.max(0, j - 1) * across + i) * 3, f = (Math.min(rows - 1, j + 1) * across + i) * 3;
        const ax = p[r]! - p[l]!, ay = p[r + 1]! - p[l + 1]!, az = p[r + 2]! - p[l + 2]!, bx = p[f]! - p[d]!, by = p[f + 1]! - p[d + 1]!, bz = p[f + 2]! - p[d + 2]!;
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const size = Math.hypot(nx, ny, nz) || 1;
        nx /= size; ny /= size; nz /= size;
        let vx = ((x - before[n]!) / STEP) * keep, vy = ((y - before[n + 1]!) / STEP) * keep, vz = ((z - before[n + 2]!) / STEP) * keep;
        // A place in the stream of gusts: along the wind they run, and across it they differ.
        const along = (x * sx + z * sz) - this.#run, side = x * sz - z * sx;
        const gust = (valueNoise(7, along / s.gustLength + 500, side / (s.gustLength * 1.6) + this.#time * 0.4 + 50) - 0.5) * 2 * strength;
        // Air pushes only on the face that it meets.
        const push = ((air.x - vx) * nx + (air.y - vy) * ny + (air.z - vz) * nz + gust) * s.drag;
        const back = s.hold * hold * hold + s.looseHold;
        vx += (nx * push + pull.x + (this.#rest[n]! - x) * back) * STEP;
        vy += (ny * push + pull.y - s.weight + (this.#rest[n + 1]! - y) * back) * STEP;
        vz += (nz * push + pull.z + (this.#rest[n + 2]! - z) * back) * STEP;
        const fast = Math.hypot(vx, vy, vz), share = fast > FASTEST ? FASTEST / fast : 1;
        before[n] = x; before[n + 1] = y; before[n + 2] = z;
        p[n] = x + vx * share * STEP; p[n + 1] = y + vy * share * STEP; p[n + 2] = z + vz * share * STEP;
      }
    }
    for (let round = 0; round < s.rounds; round++) {
      for (const { a, b, long, stiff } of this.#threads) {
        const i = a * 3, k = b * 3, wa = this.#hold[a]! >= 1 ? 0 : 1, wb = this.#hold[b]! >= 1 ? 0 : 1;
        if (wa + wb === 0) continue;
        const dx = p[k]! - p[i]!, dy = p[k + 1]! - p[i + 1]!, dz = p[k + 2]! - p[i + 2]!, now = Math.hypot(dx, dy, dz) || 1e-6;
        const fix = ((now - long) / now / (wa + wb)) * stiff;
        p[i]! += dx * fix * wa; p[i + 1]! += dy * fix * wa; p[i + 2]! += dz * fix * wa;
        p[k]! -= dx * fix * wb; p[k + 1]! -= dy * fix * wb; p[k + 2]! -= dz * fix * wb;
      }
    }
  }
}
