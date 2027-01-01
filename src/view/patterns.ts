// Paints the game's textures: stone courses, tiles, woven cloth, sand and rock, each from a `surface` record, and the carpet's own pattern.
// Plain arithmetic on a grid of pixels, with no canvas, so that Node paints the same pictures for the review page and the tests. Every surface
// repeats without a seam, because all its noise does.

import { type DataOf } from 'display-engine/core';
import { hash2 } from 'display-engine/procgen/gen';
import { type SurfaceKind } from '../sim/looks.ts';

export type SurfaceData = DataOf<typeof SurfaceKind.schema>;
/** Red, green, blue and alpha for each pixel. In a surface, alpha is how high the pixel stands, for its light and shade. */
export interface Painting { width: number; height: number; data: Uint8ClampedArray }
type Rgb = readonly [number, number, number];

export const rgb = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const blend = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const lit = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const smooth = (from: number, to: number, v: number): number => {
  const k = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** Smooth noise from 0 to 1 that repeats every `cells` cells. */
function noise(seed: number, x: number, y: number, cells: number, rows = cells): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = smooth(0, 1, x - x0), v = smooth(0, 1, y - y0);
  const at = (i: number, j: number): number => hash2(seed, wrap(i, cells), wrap(j, rows));
  return mix(mix(at(x0, y0), at(x0 + 1, y0), u), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), u), v);
}

/** Layers of noise over a picture from 0 to 1 each way. It repeats at the edges. */
function cloud(seed: number, u: number, v: number, cells: number, octaves = 4, rows = cells): number {
  let sum = 0, share = 0.5, all = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(seed + o * 17, u * (cells << o), v * (rows << o), cells << o, rows << o) * share;
    all += share;
    share *= 0.5;
  }
  return sum / all;
}

/** How far a point is inside an eight-pointed star, below 0, or outside it. The star's points are `r` from its middle. */
export function starEdge(x: number, y: number, r: number): number {
  const ax = Math.abs(x), ay = Math.abs(y);
  return Math.min(Math.max(ax, ay) - r * Math.SQRT1_2, (ax + ay) * Math.SQRT1_2 - r * Math.SQRT1_2);
}

/** The colour of a surface at a point, and how high it stands there, from 0 to 1. */
type Paint = (s: SurfaceData, a: Rgb, b: Rgb, c: Rgb, u: number, v: number) => readonly [Rgb, number];

const PAINTS: Record<SurfaceData['pattern'], Paint> = {
  // Courses of cut stone, every other one moved by half a block. No two blocks have quite the same colour.
  courses(s, a, b, c, u, v) {
    const row = Math.floor(v * s.rows), x = u * s.across + (row % 2) * 0.5, block = wrap(Math.floor(x), s.across);
    const wear = cloud(s.seed, u, v, 8) - 0.5;
    const edge = Math.min((0.5 - Math.abs(x - Math.floor(x) - 0.5)) / s.across, (0.5 - Math.abs(v * s.rows - row - 0.5)) / s.rows) + wear * 0.006;
    const stone = smooth(0.003, 0.009, edge), tone = hash2(s.seed, block, row);
    const face = lit(blend(a, b, tone * 0.75 + wear * 0.6), 1 + wear * 0.18);
    return [blend(c, face, stone), stone * (0.72 + tone * 0.2) + wear * 0.35];
  },
  // Lime plaster: smooth, with the sweep of the trowel, stains and a few hairline cracks.
  plaster(s, a, b, c, u, v) {
    const stain = cloud(s.seed, u, v, 3, 5), sweep = cloud(s.seed + 5, u + v * 0, v, 4, 3, 16);
    const crack = smooth(0.012, 0, Math.abs(cloud(s.seed + 9, u, v, 5, 3) - 0.5)) * smooth(0.55, 0.7, cloud(s.seed + 11, u, v, 4, 2));
    return [blend(blend(a, b, smooth(0.45, 0.8, stain) * 0.8 + sweep * 0.15), c, crack * 0.7), 0.5 + (sweep - 0.5) * 0.5 - crack * 0.4];
  },
  // Glazed stars and crosses, the commonest tiling of the old mosques and palaces. Each tile took its glaze a little differently.
  stars(s, a, b, c, u, v) {
    const x = u * s.across, y = v * s.rows, i = Math.floor(x), j = Math.floor(y), px = x - i - 0.5, py = y - j - 0.5;
    const d = starEdge(px, py, 0.5), inner = starEdge(px, py, 0.26), inside = d < 0;
    const line = Math.min(1, smooth(0.045, 0.02, Math.abs(d)) + (inside ? smooth(0.035, 0.012, Math.abs(inner)) : 0));
    const glaze = hash2(s.seed, wrap(Math.round(inside ? i : x), s.across) + (inside ? 0 : 99), wrap(Math.round(inside ? j : y), s.rows));
    const tile = inside ? (inner < 0 ? blend(c, a, 0.25) : a) : b;
    return [blend(lit(tile, 0.86 + glaze * 0.22 + (cloud(s.seed, u, v, 16, 2) - 0.5) * 0.15), c, line), inside ? 0.8 - line * 0.5 : 0.6 - line * 0.3];
  },
  // A turned wooden screen, which lets air through and keeps eyes out. The dark is what is behind it.
  screen(s, a, b, c, u, v) {
    const x = u * s.across, y = v * s.rows, px = x - Math.floor(x) - 0.5, py = y - Math.floor(y) - 0.5;
    const bar = Math.max(smooth(0.11, 0.05, Math.abs(px)), smooth(0.11, 0.05, Math.abs(py)), smooth(0.02, -0.04, starEdge(px, py, 0.4)));
    const grain = cloud(s.seed, u, v, 4, 3, 24);
    return [blend(c, blend(a, b, grain), bar), bar];
  },
  planks(s, a, b, c, u, v) {
    const x = u * s.across, plank = Math.floor(x), gap = smooth(0.0, 0.07, 0.5 - Math.abs(x - plank - 0.5));
    const grain = cloud(s.seed + plank, u, v, 24, 3, 3);
    return [blend(c, blend(a, b, grain * 0.8 + hash2(s.seed, plank, 0) * 0.3), gap), gap * (0.7 + grain * 0.3)];
  },
  // Threads over and under each other.
  weave(s, a, b, c, u, v) {
    const x = u * s.across, y = v * s.rows, over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
    const round = Math.sin((over ? y - Math.floor(y) : x - Math.floor(x)) * Math.PI), dye = cloud(s.seed, u, v, 4, 3);
    return [blend(c, blend(a, b, dye), 0.35 + 0.65 * round), round * (over ? 1 : 0.8)];
  },
  // Sand in the long uneven ripples that wind leaves.
  ripples(s, a, b, c, u, v) {
    const bend = cloud(s.seed, u, v, 3, 3) * 2.2 + cloud(s.seed + 3, u, v, 7, 2) * 0.5;
    const turn = (v * s.rows + bend + u * s.across) % 1, ridge = turn < 0.7 ? turn / 0.7 : (1 - turn) / 0.3;
    const calm = smooth(0.3, 0.7, cloud(s.seed + 6, u, v, 4, 2)), grain = hash2(s.seed + 7, Math.round(u * 4096), Math.round(v * 4096)) - 0.5;
    const high = mix(0.5, ridge, 0.25 + calm * 0.75);
    return [lit(blend(blend(c, a, smooth(0, 0.6, high)), b, smooth(0.6, 1, high) * 0.7), 1 + grain * 0.1), high];
  },
  // Rock in beds of uneven thickness, worn back where it is soft, with cracks down through them.
  beds(s, a, b, c, u, v) {
    const y = v * s.rows + (cloud(s.seed, u, v, 3, 4) - 0.5) * 1.6, bed = Math.floor(y), hard = hash2(s.seed, 0, wrap(bed, s.rows));
    const seam = smooth(0, 0.16, 0.5 - Math.abs(y - bed - 0.5)), rough = cloud(s.seed + 4, u, v, 8, 4) - 0.5;
    const crack = smooth(0.05, 0.012, Math.abs(cloud(s.seed + 8, u, v, 6, 3, 2) - 0.5)) * hard;
    const face = lit(blend(a, b, hard), 1 + rough * 0.5);
    return [blend(c, face, seam * (1 - crack * 0.8)), seam * (0.45 + hard * 0.4) + rough * 0.5 - crack * 0.3];
  },
  // Dry grass and low bushes, with the ground between them.
  scrub(s, a, b, c, u, v) {
    const patch = cloud(s.seed, u, v, 5, 3), tuft = cloud(s.seed + 2, u, v, 22, 3), leaf = smooth(0.5, 0.68, patch * 0.5 + tuft * 0.5);
    const blade = cloud(s.seed + 5, u, v, 48, 2);
    return [blend(c, blend(b, a, smooth(0.3, 0.7, blade)), leaf), leaf * (0.35 + blade * 0.65)];
  },
};

/** One repeat of a surface. */
export function paintSurface(s: SurfaceData, side: number): Painting {
  const data = new Uint8ClampedArray(side * side * 4), a = rgb(s.main), b = rgb(s.second), c = rgb(s.line), paint = PAINTS[s.pattern];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const [color, high] = paint(s, a, b, c, (x + 0.5) / side, (y + 0.5) / side);
      data.set([color[0], color[1], color[2], high * 255], (y * side + x) * 4);
    }
  }
  return { width: side, height: side, data };
}

export interface RugColors { cloth: number; trim: number; robe: number }

/** The share of a carpet's length that is fringe, at each end. */
export const FRINGE = 0.045;

/**
 * A carpet: fringes, three borders, and a field with corners and a star medallion. It is the same on both sides of its middle lines. Alpha is 0 between
 * the threads of the fringe.
 */
export function paintRug({ cloth, trim, robe }: RugColors, width = 256, height = 384): Painting {
  const data = new Uint8ClampedArray(width * height * 4);
  const field = rgb(cloth), gold = rgb(trim), dark = blend(rgb(robe), [12, 10, 24], 0.35), ivory: Rgb = [240, 228, 200], deep = lit(field, 0.62);
  /** Across the carpet is 1, and along it `long`. */
  const long = (height / width) * (1 - FRINGE * 2), fringe = height * FRINGE;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const i = (py * width + px) * 4, thread = 0.86 + 0.14 * ((px + py) % 2) + (hash2(5, px, py) - 0.5) * 0.1;
      if (py < fringe || py >= height - fringe) {
        const on = px % 5 < 3 && hash2(9, Math.floor(px / 5), 0) * 0.5 + 0.55 > (py < fringe ? fringe - py : py - height + fringe) / fringe;
        data.set([...lit(ivory, thread), on ? 255 : 0], i);
        continue;
      }
      const x = Math.abs((px + 0.5) / width - 0.5), y = Math.abs(((py + 0.5 - fringe) / (height - fringe * 2) - 0.5) * long);
      const edge = Math.min(0.5 - x, long / 2 - y), around = 0.5 - x < long / 2 - y ? y : x;
      /** A row of marks `step` apart along a border whose middle is `at` from the edge. */
      const mark = (at: number, step: number, size: number): number => starEdge(((around / step + 0.5) % 1) * step - step / 2, edge - at, size);
      let c: Rgb;
      if (edge < 0.016) c = dark;
      else if (edge < 0.046) c = (around * 24 + (edge > 0.031 ? 0.5 : 0)) % 1 < 0.5 ? gold : dark;
      else if (edge < 0.054) c = ivory;
      else if (edge < 0.15) {
        // The broad border: stars, with a small diamond between each two.
        const star = mark(0.102, 0.11, 0.045), diamond = Math.abs(((around / 0.11) % 1) * 0.11 - 0.055) + Math.abs(edge - 0.102);
        c = star < -0.018 ? field : star < -0.009 ? dark : star < 0 ? gold : diamond < 0.011 ? ivory : diamond < 0.02 ? field : dark;
      } else if (edge < 0.158) c = ivory;
      else if (edge < 0.182) c = (around * 20 + edge * 20) % 1 < 0.5 ? field : gold;
      else if (edge < 0.19) c = dark;
      else {
        const across = 0.31, down = long / 2 - 0.19, medal = starEdge(x, y * 0.8, 0.235), corner = (across - x) / across + (down - y) / (down * 0.8);
        const ring = (at: number, wide: number): boolean => Math.abs(medal - at) < wide;
        const leaf = starEdge(((x * 11 + 0.5) % 1) - 0.5, ((y * 11 + 0.5 + Math.floor(x * 11 + 0.5) * 0.5) % 1) - 0.5, 0.2);
        if (ring(0, 0.006) || ring(-0.075, 0.004)) c = gold;
        else if (medal < -0.13) c = starEdge(x, y, 0.045) < 0 ? gold : ivory;
        else if (medal < -0.075) c = field;
        else if (medal < 0) c = Math.abs(medal + 0.038) < 0.009 && Math.floor((x + y) * 60) % 2 === 0 ? gold : dark;
        else if (corner < 0.62) c = Math.abs(corner - 0.3) < 0.05 ? gold : Math.abs(corner - 0.58) < 0.04 ? ivory : dark;
        else if (x < 0.012 && medal < 0.11) c = gold;
        else c = leaf < -0.05 ? gold : leaf < 0.02 ? deep : field;
      }
      // Each few rows were knotted from another batch of dyed wool.
      const batch = 0.93 + 0.12 * hash2(3, 0, Math.floor(py / 9)) + 0.05 * hash2(4, Math.floor(px / 23), Math.floor(py / 9));
      data.set([...lit(c, thread * batch), 255], i);
    }
  }
  return { width, height, data };
}

/** The star that opens when a spell is cast or mana is claimed: white lines on nothing, thin round a fading middle. */
export function paintStar(side = 256): Painting {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let py = 0; py < side; py++) {
    for (let px = 0; px < side; px++) {
      const x = ((px + 0.5) / side) * 2 - 1, y = ((py + 0.5) / side) * 2 - 1, r = Math.sqrt(x * x + y * y);
      const outer = starEdge(x, y, 0.96), inner = starEdge(x, y, 0.62), line = (d: number, w: number): number => smooth(w, w * 0.3, Math.abs(d));
      const square = Math.max(line(Math.max(Math.abs(x), Math.abs(y)) - 0.679, 0.016), line((Math.abs(x) + Math.abs(y)) * Math.SQRT1_2 - 0.679, 0.016)) * (r < 0.96 ? 0.55 : 0);
      const glow = outer < 0 ? 0.16 * smooth(0.1, 0.95, r) : smooth(0.14, 0, outer) * 0.16;
      data.set([255, 255, 255, Math.min(1, Math.max(line(outer, 0.035), line(inner, 0.022) * 0.8, line(r - 0.44, 0.014) * 0.6, square) + glow) * 255], (py * side + px) * 4);
    }
  }
  return { width: side, height: side, data };
}
