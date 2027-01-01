// Puts buildings together from simple shapes, each with a colour and a surface. What it makes is one geometry for the material in surfaces.ts.

import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, LatheGeometry, Shape, ShapeGeometry, SphereGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { starEdge } from './patterns.ts';
import { type Surfaces } from './surfaces.ts';

/** How a part looks: its colour, and the surface it wears. */
export interface Wears { color: number; surface?: string }

/** The side of a building that something is on: the way it faces, as a turn about y. 0 faces +z. */
export type Facing = number;
export const SIDES: readonly Facing[] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Half the outline of a pointed arch with its foot at 0, from the top down, as x and y. `k` is 0 at the point and 1 where the arch meets its posts. */
function archSide(wide: number, tall: number, steps = 6): [number, number][] {
  const r = wide / 2, rise = Math.min(tall, wide * 0.72), out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    // A little wider than its posts just above them, as in a horseshoe.
    out.push([r * (Math.sin(k * Math.PI * 0.5) ** 0.85 + Math.sin(k * Math.PI) * 0.05), tall - rise + rise * (1 - k) ** 0.9]);
  }
  return out;
}

export class Builder {
  readonly #parts: BufferGeometry[] = [];
  readonly #surfaces: Surfaces;

  constructor(surfaces: Surfaces) {
    this.#surfaces = surfaces;
  }

  /**
   * Adds a shape. Its surface lies flat on each side, in metres. With `round`, it goes round an upright axis through that place instead, and comes back to
   * where it began without a seam.
   */
  add(g: BufferGeometry, { color, surface = '' }: Wears, round?: { x: number; z: number; radius: number }): void {
    const flat = g.index === null ? g : g.toNonIndexed();
    if (flat !== g) g.dispose();
    const p = flat.getAttribute('position'), n = flat.getAttribute('normal'), count = p.count;
    const colors = new Float32Array(count * 3), uv = new Float32Array(count * 2), size = this.#surfaces.sizeOf(surface), c = new Color(color);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    for (let i = 0; i < count; i += 3) {
      if (round !== undefined) {
        const repeats = Math.max(1, Math.round((Math.PI * 2 * round.radius) / size));
        const turns = [0, 1, 2].map((k) => Math.atan2(p.getX(i + k) - round.x, p.getZ(i + k) - round.z) / (Math.PI * 2));
        const onAxis = [0, 1, 2].map((k) => Math.hypot(p.getX(i + k) - round.x, p.getZ(i + k) - round.z) < 1e-3);
        const first = turns[onAxis.indexOf(false)] ?? 0;
        // All three corners on the same side of the line where the turn jumps from a half to minus a half.
        const near = turns.map((t, k) => (onAxis[k] ? NaN : t - Math.round(t - first)));
        const known = near.filter((t) => !Number.isNaN(t)), middle = known.reduce((a, b) => a + b, 0) / Math.max(1, known.length);
        // Across the top of a round shape there is no height to go by, so the way out from the axis counts as well.
        for (let k = 0; k < 3; k++) {
          const out = Math.hypot(p.getX(i + k) - round.x, p.getZ(i + k) - round.z);
          uv.set([(Number.isNaN(near[k]) ? middle : near[k]!) * repeats, (p.getY(i + k) - out * 0.6) / size], (i + k) * 2);
        }
        continue;
      }
      let nx = 0, ny = 0, nz = 0;
      for (let k = 0; k < 3; k++) { nx += Math.abs(n.getX(i + k)); ny += Math.abs(n.getY(i + k)); nz += Math.abs(n.getZ(i + k)); }
      for (let k = 0; k < 3; k++) {
        const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
        uv.set(ny > nx && ny > nz ? [x / size, z / size] : nx > nz ? [z / size, y / size] : [x / size, y / size], (i + k) * 2);
      }
    }
    const made = new BufferGeometry();
    made.setAttribute('position', p);
    made.setAttribute('normal', n);
    made.setAttribute('color', new BufferAttribute(colors, 3));
    made.setAttribute('surfaceUv', new BufferAttribute(uv, 2));
    made.setAttribute('layer', new BufferAttribute(new Float32Array(count).fill(this.#surfaces.layer(surface)), 1));
    this.#parts.push(made);
  }

  /** A block that stands on `y`. */
  box(wide: number, tall: number, deep: number, x: number, y: number, z: number, wears: Wears): void {
    this.add(new BoxGeometry(wide, tall, deep).translate(x, y + tall / 2, z), wears);
  }

  /** A round post or tower from `y` up, `r` metres across its foot and `top` across its head. */
  post(r: number, top: number, tall: number, x: number, y: number, z: number, wears: Wears, sides = 14): void {
    this.add(new CylinderGeometry(top, r, tall, sides).translate(x, y + tall / 2, z), wears, { x, z, radius: r });
  }

  ball(r: number, x: number, y: number, z: number, wears: Wears): void {
    this.add(new SphereGeometry(r, 8, 6).translate(x, y, z), wears);
  }

  /** A pointed dome whose foot is at `y`, a little wider above its foot, with a golden ball and spike on top. */
  dome(r: number, tall: number, x: number, y: number, z: number, wears: Wears, tip: number, sides = 16): void {
    const line: Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      line.push(new Vector2(i === 10 ? 0 : r * (Math.cos(k * Math.PI * 0.5) ** 0.72 + Math.sin(Math.min(1, k * 1.9) * Math.PI) * 0.08), tall * (k * 0.82 + k ** 5 * 0.18)));
    }
    this.add(new LatheGeometry(line, sides).translate(x, y, z), wears, { x, z, radius: r });
    this.post(0.05 * r, 0.03 * r, r * 0.55, x, y + tall - r * 0.04, z, { color: tip }, 5);
    this.ball(r * 0.1, x, y + tall + r * 0.14, z, { color: tip });
    this.ball(r * 0.07, x, y + tall + r * 0.32, z, { color: tip });
  }

  /** A pointed arch on a wall, seen from outside: a dark opening or a door, in a frame. (x, y, z) is the middle of its foot. */
  arch(wide: number, tall: number, x: number, y: number, z: number, facing: Facing, inside: Wears, frame?: Wears, border = wide * 0.16): void {
    const put = (w: number, h: number, out: number, wears: Wears): void => {
      const side = archSide(w, h), shape = new Shape([...side.map(([u, v]) => new Vector2(u, v)), new Vector2(w / 2, 0), new Vector2(-w / 2, 0), ...side.slice(1).reverse().map(([u, v]) => new Vector2(-u, v))]);
      this.add(new ShapeGeometry(shape).translate(0, 0, out).rotateY(facing).translate(x, y, z), wears);
    };
    if (frame !== undefined) put(wide + border * 2, tall + border, 0.04, frame);
    put(wide, tall, 0.1, inside);
  }

  /** A star of eight points, flat on a wall. */
  star(r: number, x: number, y: number, z: number, facing: Facing, wears: Wears): void {
    const points = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      let reach = r;
      while (i % 2 === 1 && starEdge(Math.sin(a) * reach, Math.cos(a) * reach, r) > 0) reach -= r * 0.01;
      return new Vector2(Math.sin(a) * reach, Math.cos(a) * reach);
    });
    this.add(new ShapeGeometry(new Shape(points)).translate(0, 0, 0.06).rotateY(facing).translate(x, y, z), wears);
  }

  /** A merlon of three steps, as along the top of an Arab wall. `wide` runs along the wall. */
  merlon(wide: number, tall: number, deep: number, x: number, y: number, z: number, along: 'x' | 'z', wears: Wears): void {
    for (const [share, from] of [[1, 0], [0.62, 0.4], [0.26, 0.72]] as const) {
      const w = wide * share, h = tall * (1 - from);
      this.box(along === 'x' ? w : deep, h, along === 'x' ? deep : w, x, y + tall * from, z, wears);
    }
  }

  done(): BufferGeometry {
    if (this.#parts.length === 0) return new BufferGeometry();
    const g = mergeGeometries(this.#parts);
    for (const p of this.#parts) p.dispose();
    return g;
  }
}
