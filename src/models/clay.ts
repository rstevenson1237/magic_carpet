// What the game's models are shaped from: bodies drawn along a line, wings, horns and blocks, each in the colours of its record, and the ways
// that their bones move. It makes plain data for the engine (`MadeModel`), and the model contract checks the result.

import { BoxGeometry, type BufferGeometry, ConeGeometry, Euler, IcosahedronGeometry, Quaternion, Vector3 } from 'three';
import { sameCos, sameSin } from 'display-engine/core';
import { type Bone, type Clip, type MadeModel, type ModelPart, type Skin, type Surface, type Track } from 'display-engine/contracts/model';

/** Sines and powers that are the same in every browser, so that a model made in the page is the one that was approved. */
export const sin = sameSin, cos = sameCos;
export const pow = (a: number, b: number): number => Math.round(Math.pow(a, b) * 1e8) / 1e8;

export type V = readonly [number, number, number];
/** A colour for a whole part, or by how far along it is (0 to 1) and the angle round it: 0 is its left side, and a quarter turn its top. */
export type Paint = number | ((along: number, angle: number) => number);
/** One ring of a body: where its middle is, and half its width and height. */
export interface Ring { at: V; wide: number; tall?: number }
/** The bones that a part follows: one, or several along it, which share the bends. */
type Follows = string | readonly string[];

export const TURN = Math.PI * 2;
const vec = (v: V): Vector3 => new Vector3(...v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const between = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** The same place on the other side of the body. */
export const mirrored = ([x, y, z]: V): V => [-x, y, z];

/** A blend of two colours. */
export function mix(a: number, b: number, k: number): number {
  let out = 0;
  for (const shift of [16, 8, 0]) out |= Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, Math.max(0, Math.min(1, k)))) << shift;
  return out;
}

/** A back in one colour that runs into a belly in another. */
export const backAndBelly = (back: number, belly: number, edge = -0.25) => (_: number, angle: number): number => mix(belly, back, (sin(angle) - edge) * 2.5 + 0.5);

/** A smooth line through places, at `k` from 0 to 1. */
export function curve(places: readonly V[], k: number): V {
  const at = Math.max(0, Math.min(1, k)) * (places.length - 1), i = Math.min(places.length - 2, Math.floor(at)), t = at - i;
  const p = (n: number): V => places[Math.max(0, Math.min(places.length - 1, n))]!;
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  const one = (n: 0 | 1 | 2): number => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
  return [one(0), one(1), one(2)];
}

/** Rings along a smooth line, as thick at each place as `thick` says. */
export const along = (places: readonly V[], count: number, thick: (k: number) => number | [number, number]): Ring[] =>
  Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1), t = thick(k), [wide, tall] = typeof t === 'number' ? [t, t] : t;
    return { at: curve(places, k), wide, tall };
  });

/** How a bone turns (radians about x, y and z) and shifts (metres) at a time. */
interface Key { time: number; turn?: V; move?: V }
/** How a bone swings in a loop: for each axis how far, where in the swing it begins (0 to 1), how many swings there are, and what it swings about. */
export interface Swing { axis: 'x' | 'y' | 'z' | 'up'; by?: number; from?: number; times?: number; about?: number }

/** Keys in one swing of a loop. */
const KEYS = 12;

export class Clay {
  readonly #bones: Bone[] = [];
  readonly #parts: ModelPart[] = [];
  readonly #surfaces: Record<string, Surface> = {};
  readonly #clips: Record<string, Clip> = {};

  bone(name: string, at: V, parent?: string): string {
    this.#bones.push({ name, at: [...at], ...(parent === undefined ? {} : { parent }) });
    return name;
  }

  surface(name: string, surface: Surface): string {
    this.#surfaces[name] = surface;
    return name;
  }

  /** A body along a line of rings, closed at both ends. With several bones it bends with them. */
  tube(rings: readonly Ring[], sides: number, paint: Paint, follows: Follows, surface?: string): void {
    const positions: number[] = [], color: number[] = [], triangles: number[] = [], places = rings.map((r) => vec(r.at)), last = rings.length - 1;
    const colorAt = (k: number, a: number): number => (typeof paint === 'number' ? paint : paint(k, a));
    const side = new Vector3();
    places.forEach((at, i) => {
      const way = places[Math.min(last, i + 1)]!.clone().sub(places[Math.max(0, i - 1)]!).normalize();
      // Each ring's side comes from the one before it, so that the body does not twist.
      if (i === 0) side.copy(Math.abs(way.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0).cross(way));
      side.addScaledVector(way, -side.dot(way)).normalize();
      const up = way.clone().cross(side), { wide, tall = wide } = rings[i]!;
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * TURN, p = at.clone().addScaledVector(side, cos(a) * wide).addScaledVector(up, sin(a) * tall);
        positions.push(p.x, p.y, p.z);
        color.push(colorAt(i / last, a));
      }
    });
    for (let i = 0; i < last; i++) {
      for (let j = 0; j < sides; j++) {
        const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
        triangles.push(a, b, d, a, d, c);
      }
    }
    for (const end of [0, last]) {
      const middle = positions.length / 3, at = places[end]!;
      positions.push(at.x, at.y, at.z);
      color.push(colorAt(end / last, TURN / 4));
      for (let j = 0; j < sides; j++) {
        const a = end * sides + j, b = end * sides + ((j + 1) % sides);
        triangles.push(middle, ...(end === 0 ? [b, a] : [a, b]));
      }
    }
    const ring = positions.map((_, v) => Math.min(last, v < rings.length * sides ? Math.floor(v / sides) : v === rings.length * sides ? 0 : last)).slice(0, positions.length / 3);
    const normals = smooth(positions, triangles), ringOf = (v: number): number => ring[v]!;
    crease(positions, triangles, normals, (v) => { color.push(color[v]!); ring.push(ring[v]!); });
    this.#parts.push({
      positions, triangles, color, normals, ...(surface === undefined ? {} : { surface }),
      ...this.#follow(follows, places, positions.length / 3, ringOf),
    });
  }

  /**
   * A wing or a fin: a thin sheet between a front edge and a back edge, each given from its root to its tip. `paint` takes how far out it is and,
   * in place of the angle, how far back.
   */
  sail(front: readonly V[], back: readonly V[], thick: number, paint: (out: number, back: number) => number, follows: Follows, rows = 3, surface?: string): void {
    const positions: number[] = [], color: number[] = [], triangles: number[] = [], n = front.length, wide = rows + 1;
    const line = vec(front.at(-1)!).sub(vec(front[0]!)), up = vec(back[0]!).sub(vec(front[0]!)).cross(line).normalize();
    if (up.y < 0) up.negate();
    const facesUp = vec(back[0]!).sub(vec(front[0]!)).cross(line).dot(up) > 0;
    for (const face of [1, -1]) {
      front.forEach((f, i) => {
        for (let j = 0; j <= rows; j++) {
          const edge = i === 0 || i === n - 1 || j === 0 || j === rows, p = vec(between(f, back[i]!, j / rows)).addScaledVector(up, edge ? 0 : (face * thick) / 2);
          positions.push(p.x, p.y, p.z);
          color.push(paint(i / (n - 1), j / rows));
        }
      });
      const first = face === 1 ? 0 : n * wide;
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < rows; j++) {
          const a = first + i * wide + j, b = a + 1, c = a + wide, d = c + 1;
          triangles.push(...((face === 1) === facesUp ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
        }
      }
    }
    this.#parts.push({
      positions, triangles, color, ...(surface === undefined ? {} : { surface }),
      ...this.#follow(follows, front.map(vec), positions.length / 3, (v) => Math.floor((v % (n * wide)) / wide)),
    });
  }

  /** A shape of three.js, flat on every side, in one colour or by its height from 0 to 1. */
  shape(g: BufferGeometry, paint: number | ((up: number) => number), bone: string, surface?: string): void {
    const flat = g.index === null ? g : g.toNonIndexed(), positions = Array.from(flat.getAttribute('position').array), count = positions.length / 3;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < positions.length; i += 3) { low = Math.min(low, positions[i]!); high = Math.max(high, positions[i]!); }
    const color = typeof paint === 'number' ? paint : Array.from({ length: count }, (_, v) => {
      const first = (v - (v % 3)) * 3, middle = (positions[first + 1]! + positions[first + 4]! + positions[first + 7]!) / 3;
      return paint((middle - low) / Math.max(1e-6, high - low));
    });
    this.#parts.push({ positions, triangles: Array.from({ length: count }, (_, i) => i), color, ...this.#rigid(bone), ...(surface === undefined ? {} : { surface }) });
  }

  /** Loose triangles, each in the colour that `paint` gives for its number. */
  faces(positions: number[], paint: (n: number) => number, bone: string, surface?: string): void {
    const count = positions.length / 3;
    this.#parts.push({
      positions, triangles: Array.from({ length: count }, (_, i) => i), color: Array.from({ length: count }, (_, i) => paint(Math.floor(i / 3))),
      ...this.#rigid(bone), ...(surface === undefined ? {} : { surface }),
    });
  }

  ball(at: V, size: V, paint: number | ((up: number) => number), bone: string, surface?: string, detail = 1): void {
    this.shape(new IcosahedronGeometry(0.5, detail).scale(...size).translate(...at), paint, bone, surface);
  }

  block(at: V, size: V, paint: number, bone: string, turn: V = [0, 0, 0], surface?: string): void {
    this.shape(new BoxGeometry(...size).applyQuaternion(quaternion(turn)).translate(...at), paint, bone, surface);
  }

  /** A horn, claw or tooth from its foot to its tip. */
  spike(from: V, to: V, thick: number, paint: number, bone: string, sides = 5, surface?: string): void {
    const way = vec(to).sub(vec(from)), long = way.length();
    const g = new ConeGeometry(thick, long, sides).translate(0, long / 2, 0).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.normalize()));
    this.shape(g.translate(...from), paint, bone, surface);
  }

  /** A state that goes round and round: each bone swings. */
  loop(state: string, duration: number, swings: Readonly<Record<string, readonly Swing[]>>): void {
    const tracks = Object.entries(swings).flatMap(([bone, list]) => {
      const steps = KEYS * Math.max(1, ...list.map((s) => s.times ?? 1)), lifts = list.some((s) => s.axis === 'up');
      const keys = Array.from({ length: steps + 1 }, (_, i): Key => {
        const k = i / steps, turn: [number, number, number] = [0, 0, 0];
        let up = 0;
        for (const { axis, by = 0, from = 0, times = 1, about = 0 } of list) {
          const value = about + by * sin((k * times + from) * TURN);
          if (axis === 'up') up += value;
          else turn['xyz'.indexOf(axis)]! += value;
        }
        return { time: k * duration, turn, ...(lifts ? { move: [0, up, 0] as V } : {}) };
      });
      return tracksOf(bone, keys);
    });
    this.#clips[state] = { duration, loop: true, tracks };
  }

  /** A state that plays once: where each bone is at each time. `over` is a loop that goes on meanwhile, such as the beat of wings. */
  once(state: string, duration: number, poses: Readonly<Record<string, readonly (readonly [time: number, x: number, y: number, z: number])[]>>, over?: string): void {
    const tracks = Object.entries(poses).flatMap(([bone, keys]) => tracksOf(bone, keys.map(([time, x, y, z]) => ({ time, turn: [x, y, z] }))));
    const beat = over === undefined ? undefined : this.#clips[over];
    for (const t of beat?.tracks ?? []) {
      if (t.what === 'turn' && poses[t.bone] !== undefined) continue;
      // As much of the loop as there is time for.
      const keep = Array.from(t.times).filter((time) => time <= duration).length, width = t.what === 'turn' ? 4 : 3;
      tracks.push({ bone: t.bone, what: t.what, times: Array.from(t.times).slice(0, keep), values: Array.from(t.values).slice(0, keep * width) });
    }
    this.#clips[state] = { duration, loop: false, tracks };
  }

  /** The model, set down so that its lowest corner is on the ground. */
  done(): MadeModel {
    let low = Infinity;
    for (const p of this.#parts) for (let i = 1; i < p.positions.length; i += 3) low = Math.min(low, p.positions[i]!);
    for (const p of this.#parts) for (let i = 1; i < p.positions.length; i += 3) (p.positions as number[])[i]! -= low;
    for (const b of this.#bones) (b.at as unknown as number[])[1]! -= low;
    const some = (o: object): boolean => Object.keys(o).length > 0;
    return {
      parts: this.#parts, ...(some(this.#surfaces) ? { surfaces: this.#surfaces } : {}),
      ...(this.#bones.length > 0 ? { bones: this.#bones } : {}), ...(some(this.#clips) ? { clips: this.#clips } : {}),
    };
  }

  #rigid(bone: string): { bone?: string } {
    return bone === '' ? {} : { bone };
  }

  /** The weights of a part that follows several bones: each holds the rings from its own place on, and shares those close to the next one's. */
  #follow(follows: Follows, line: readonly Vector3[], count: number, ringOf: (v: number) => number): { bone?: string } | { skin: Skin } {
    if (typeof follows === 'string') return this.#rigid(follows);
    const far = [0];
    for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + line[i]!.distanceTo(line[i - 1]!));
    const starts = follows.map((name) => {
      const at = vec(this.#bones.find((b) => b.name === name)!.at);
      let best = 0;
      line.forEach((p, i) => { if (p.distanceTo(at) < line[best]!.distanceTo(at)) best = i; });
      return far[best]!;
    });
    const weights: number[] = [];
    for (let v = 0; v < count; v++) {
      const at = far[ringOf(v)]!, own = follows.map(() => 0);
      let rest = 1;
      for (let b = follows.length - 1; b > 0; b--) {
        const room = Math.max(1e-6, Math.min(starts[b]! - starts[b - 1]!, (starts[b + 1] ?? far.at(-1)!) - starts[b]!) * 0.5);
        const k = Math.max(0, Math.min(1, (at - starts[b]!) / (room * 2) + 0.5)), share = rest * k * k * (3 - 2 * k);
        own[b] = share;
        rest -= share;
      }
      own[0] = rest;
      // Four bones at most.
      const least = [...own].sort((a, b) => b - a)[3] ?? 0, kept = own.map((w) => (w >= least ? w : 0)), sum = kept.reduce((a, b) => a + b, 0);
      weights.push(...kept.map((w) => w / sum));
    }
    return { skin: { bones: [...follows], weights } };
  }
}

/** Several turns as one, the first of them made first. */
export function turned(...turns: readonly V[]): V {
  const q = new Quaternion();
  for (const t of turns) q.premultiply(quaternion(t));
  const e = new Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

const quaternion = ([x, y, z]: V): Quaternion => new Quaternion().setFromEuler(new Euler(x, y, z));

function tracksOf(bone: string, keys: readonly Key[]): Track[] {
  const times = keys.map((k) => k.time), out: Track[] = [];
  if (keys.some((k) => k.turn !== undefined)) out.push({ bone, what: 'turn', times, values: keys.flatMap((k) => quaternion(k.turn ?? [0, 0, 0]).toArray()) });
  if (keys.some((k) => k.move !== undefined)) out.push({ bone, what: 'move', times: [...times], values: keys.flatMap((k) => [...(k.move ?? [0, 0, 0])]) });
  return out;
}

/** One direction for each corner: the mean of the sides that meet there. */
function smooth(positions: readonly number[], triangles: readonly number[]): number[] {
  const sums = new Map<string, Vector3>(), at = (v: number): Vector3 => new Vector3().fromArray(positions as number[], v * 3);
  const key = (v: number): string => [0, 1, 2].map((i) => Math.round(positions[v * 3 + i]! * 1e4)).join();
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!], side = at(b).sub(at(a)).cross(at(c).sub(at(a)));
    for (const v of [a, b, c]) {
      const sum = sums.get(key(v));
      if (sum === undefined) sums.set(key(v), side.clone());
      else sum.add(side);
    }
  }
  return Array.from({ length: positions.length / 3 }, (_, v) => {
    const n = sums.get(key(v))!;
    return (n.lengthSq() > 1e-18 ? n.clone().normalize() : new Vector3(0, 1, 0)).toArray();
  }).flat();
}

/** Where a body turns sharply, such as at its ends, gives the side its own corners, so that it is lit as it stands. `copy` hears which corner was doubled. */
function crease(positions: number[], triangles: number[], normals: number[], copy: (from: number) => void): void {
  const at = (list: readonly number[], v: number): Vector3 => new Vector3(list[v * 3], list[v * 3 + 1], list[v * 3 + 2]);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = at(positions, triangles[t]!), side = at(positions, triangles[t + 1]!).sub(a).cross(at(positions, triangles[t + 2]!).sub(a));
    if (side.lengthSq() < 1e-18) continue;
    side.normalize();
    for (let i = t; i < t + 3; i++) {
      const v = triangles[i]!;
      if (at(normals, v).dot(side) > 0.5) continue;
      triangles[i] = positions.length / 3;
      positions.push(...at(positions, v).toArray());
      normals.push(...side.toArray());
      copy(v);
    }
  }
}
