// The land that a level is played on, which spells can change. Heights are whole centimetres above the sea, one for each corner
// ("post") of a square grid, so every browser holds exactly the same land. The generated land never changes: a save holds only the
// chunks that differ from it (docs/PLAN.md, "Land that changes").
//
// Water: a post below the sea floods when water stands beside it, and stays wet until it is raised. So a trench floods only once it
// meets the sea, a pit inland stays dry, and a bay that is cut off stays full.

import { defineKind, defineResource, t, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';

/** Limits on changing the land, and how fast water runs into it. The game reads the record `default`. */
export const LandRulesKind = defineKind('land-rules', {
  /** Metres from sea level: no spell digs below `lowest` or raises above `highest`. */
  lowest: t.num(-12),
  highest: t.num(120),
  /** Water moves one post further every this many ticks. */
  floodEvery: t.int(2),
  /** The most posts that flood in one tick, so that a large flood never holds up the game. */
  floodCells: t.int(512),
});

/** What the island generator makes. `heights` has `(cells + 1)²` values, along x then z. */
export interface LandResult {
  cells: number;
  size: number;
  heights: Int16Array;
}

/** Cells along the side of a chunk: the part of the land that is saved and drawn as one piece. */
export const CHUNK = 32;

/** A stroke that changes the land along a line on the ground, from (ax, az) to (bx, bz). */
export interface Stroke {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Metres from the line to where the change ends. */
  radius: number;
  /** The share of `radius` that gets the whole change. Past it, the change eases to nothing. */
  flat: number;
  /** Metres to raise the land, or to dig when below 0. */
  change: number;
  lowest: number;
  highest: number;
}

/** One level's land: the generated heights, the present ones, and where water stands. */
export class LandGrid {
  readonly cells: number;
  readonly size: number;
  /** Metres between posts. */
  readonly step: number;
  /** Posts along a side. */
  readonly posts: number;
  /** Chunks along a side. */
  readonly across: number;
  readonly heights: Int16Array;
  /** 1 where water stands on a post. */
  readonly wet: Uint8Array;
  /** Goes up when a chunk needs drawing again. */
  readonly drawn: Uint32Array;
  /** Goes up with every change to the heights or the water. */
  revision = 0;
  readonly #base: Int16Array;
  readonly #baseWet: Uint8Array;
  /** Dry posts below the sea with water beside them: where it runs next. */
  readonly #shore = new Set<number>();
  /** Chunks changed since they were last packed. */
  readonly #unsaved = new Set<number>();

  constructor(land: LandResult) {
    this.cells = land.cells;
    this.size = land.size;
    this.step = land.size / land.cells;
    this.posts = land.cells + 1;
    this.across = Math.ceil(land.cells / CHUNK);
    this.drawn = new Uint32Array(this.across * this.across);
    this.#base = land.heights;
    this.heights = land.heights.slice();
    this.#baseWet = this.#floodFromRim();
    this.wet = this.#baseWet.slice();
  }

  /** The height of the ground in metres above the sea, on the two triangles that each cell is drawn as. */
  groundAt(x: number, z: number): number {
    const { cells, posts, heights } = this;
    const fx = this.#along(x), fz = this.#along(z);
    const x0 = Math.min(cells - 1, Math.floor(fx)), z0 = Math.min(cells - 1, Math.floor(fz));
    const u = fx - x0, v = fz - z0;
    const i = z0 * posts + x0;
    const h10 = heights[i + 1]!, h01 = heights[i + posts]!;
    if (u + v <= 1) {
      const h00 = heights[i]!;
      return (h00 + (h10 - h00) * u + (h01 - h00) * v) / 100;
    }
    const h11 = heights[i + posts + 1]!;
    return (h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v)) / 100;
  }

  /** The height of what a carpet flies over: the ground, or the water above it. */
  surfaceAt(x: number, z: number): number {
    const ground = this.groundAt(x, z);
    return ground < 0 && this.waterAt(x, z) ? 0 : ground;
  }

  /** True where water covers the ground. */
  waterAt(x: number, z: number): boolean {
    const cx = Math.min(this.cells - 1, Math.floor(this.#along(x))), cz = Math.min(this.cells - 1, Math.floor(this.#along(z)));
    return this.cellHasWater(cx, cz) && this.groundAt(x, z) < 0;
  }

  /** True when water stands on any corner of a cell. */
  cellHasWater(cx: number, cz: number): boolean {
    const i = cz * this.posts + cx, { wet, posts } = this;
    return (wet[i]! | wet[i + 1]! | wet[i + posts]! | wet[i + posts + 1]!) !== 0;
  }

  /** Raises or digs the land along a stroke. The rim of the map never changes. Returns how many posts moved. */
  shape(s: Stroke): number {
    const { step, posts, heights } = this;
    const half = this.size / 2;
    const first = (v: number): number => Math.max(1, Math.ceil((v - s.radius + half) / step));
    const last = (v: number): number => Math.min(posts - 2, Math.floor((v + s.radius + half) / step));
    const x0 = first(Math.min(s.ax, s.bx)), x1 = last(Math.max(s.ax, s.bx));
    const z0 = first(Math.min(s.az, s.bz)), z1 = last(Math.max(s.az, s.bz));
    const lx = s.bx - s.ax, lz = s.bz - s.az;
    const length2 = lx * lx + lz * lz;
    const lowest = Math.round(s.lowest * 100), highest = Math.round(s.highest * 100);
    let moved = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const px = x * step - half - s.ax, pz = z * step - half - s.az;
        const k = length2 > 0 ? Math.max(0, Math.min(1, (px * lx + pz * lz) / length2)) : 0;
        const dx = px - lx * k, dz = pz - lz * k;
        const off = Math.sqrt(dx * dx + dz * dz) / s.radius;
        if (off >= 1) continue;
        const f = off <= s.flat ? 1 : (1 - off) / (1 - s.flat);
        const change = Math.round(s.change * 100 * f * f * (3 - 2 * f));
        const i = z * posts + x;
        const before = heights[i]!;
        const after = change < 0 ? Math.min(before, Math.max(lowest, before + change)) : Math.max(before, Math.min(highest, before + change));
        if (after === before) continue;
        heights[i] = after;
        this.#touch(x, z);
        if (after >= 0) this.wet[i] = 0;
        moved += 1;
      }
    }
    if (moved > 0) {
      this.revision += 1;
      // One post past the stroke on each side, whose neighbours may have changed.
      for (let z = Math.max(0, z0 - 1); z <= Math.min(posts - 1, z1 + 1); z++) {
        for (let x = Math.max(0, x0 - 1); x <= Math.min(posts - 1, x1 + 1); x++) this.#checkShore(x, z);
      }
    }
    return moved;
  }

  /** Posts that water is about to run into. */
  get flooding(): number {
    return this.#shore.size;
  }

  /** Lets water run one post further, into at most `limit` posts. Lowest numbers go first, so every computer agrees. */
  flood(limit: number): void {
    if (this.#shore.size === 0) return;
    const next = [...this.#shore].sort((a, b) => a - b).slice(0, limit);
    for (const i of next) {
      this.wet[i] = 1;
      this.#shore.delete(i);
      this.#unsaved.add(this.#owner(i % this.posts, Math.floor(i / this.posts)));
    }
    for (const i of next) {
      const x = i % this.posts, z = Math.floor(i / this.posts);
      this.#checkShore(x - 1, z);
      this.#checkShore(x + 1, z);
      this.#checkShore(x, z - 1);
      this.#checkShore(x, z + 1);
    }
    this.revision += 1;
  }

  /** Every chunk changed since the last call: its number, and its text for a save, or "" when it is as generated. */
  takeUnsaved(): [number, string][] {
    const out = [...this.#unsaved].sort((a, b) => a - b).map((c): [number, string] => [c, this.#pack(c)]);
    this.#unsaved.clear();
    return out;
  }

  /** Puts saved chunks back on the generated land. */
  restore(saved: readonly { chunk: number; data: string }[]): void {
    for (const { chunk, data } of saved) this.#unpack(chunk, data);
    for (let z = 0; z < this.posts; z++) for (let x = 0; x < this.posts; x++) this.#checkShore(x, z);
    this.revision += 1;
    for (let c = 0; c < this.drawn.length; c++) this.drawn[c]! += 1;
  }

  /** Grid units from the edge, held inside the map. */
  #along(v: number): number {
    return Math.max(0, Math.min(this.cells, (v + this.size / 2) / this.step));
  }

  /** The chunk that saves a post. The last row and column belong to no chunk's first corner, and never change. */
  #owner(x: number, z: number): number {
    const last = this.across - 1;
    return Math.min(last, Math.floor(z / CHUNK)) * this.across + Math.min(last, Math.floor(x / CHUNK));
  }

  /** Marks a moved post for saving, and every chunk that draws it: a post on a border is drawn by up to four. */
  #touch(x: number, z: number): void {
    this.#unsaved.add(this.#owner(x, z));
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    for (let dz = z % CHUNK === 0 ? -1 : 0; dz <= 0; dz++) {
      for (let dx = x % CHUNK === 0 ? -1 : 0; dx <= 0; dx++) {
        const nx = cx + dx, nz = cz + dz;
        if (nx >= 0 && nz >= 0 && nx < this.across && nz < this.across) this.drawn[nz * this.across + nx]! += 1;
      }
    }
  }

  /** Works out again whether water is about to run into a post. */
  #checkShore(x: number, z: number): void {
    const { posts, wet } = this;
    if (x < 0 || z < 0 || x >= posts || z >= posts) return;
    const i = z * posts + x;
    const beside = (x > 0 && wet[i - 1] === 1) || (x < posts - 1 && wet[i + 1] === 1)
      || (z > 0 && wet[i - posts] === 1) || (z < posts - 1 && wet[i + posts] === 1);
    if (beside && wet[i] === 0 && this.heights[i]! < 0) this.#shore.add(i);
    else this.#shore.delete(i);
  }

  /** The generated land's water: every post below the sea that is joined to the rim. */
  #floodFromRim(): Uint8Array {
    const { posts, heights } = this;
    const wet = new Uint8Array(posts * posts);
    const queue: number[] = [];
    const visit = (x: number, z: number): void => {
      if (x < 0 || z < 0 || x >= posts || z >= posts) return;
      const i = z * posts + x;
      if (wet[i] === 1 || heights[i]! >= 0) return;
      wet[i] = 1;
      queue.push(i);
    };
    for (let k = 0; k < posts; k++) { visit(k, 0); visit(k, posts - 1); visit(0, k); visit(posts - 1, k); }
    for (let q = 0; q < queue.length; q++) {
      const x = queue[q]! % posts, z = Math.floor(queue[q]! / posts);
      visit(x - 1, z); visit(x + 1, z); visit(x, z - 1); visit(x, z + 1);
    }
    return wet;
  }

  /** The posts a chunk saves, in order. */
  #each(chunk: number, visit: (post: number, k: number) => void): void {
    const x0 = (chunk % this.across) * CHUNK, z0 = Math.floor(chunk / this.across) * CHUNK;
    for (let k = 0; k < CHUNK * CHUNK; k++) {
      const x = x0 + (k % CHUNK), z = z0 + Math.floor(k / CHUNK);
      if (x < this.posts && z < this.posts) visit(z * this.posts + x, k);
    }
  }

  /** A chunk's differences from the generated land: two bytes of height for each post, then a bit of water. */
  #pack(chunk: number): string {
    const bytes = new Uint8Array(PACKED);
    let changed = false;
    this.#each(chunk, (i, k) => {
      const d = this.heights[i]! - this.#base[i]!;
      const w = this.wet[i]! ^ this.#baseWet[i]!;
      if (d === 0 && w === 0) return;
      changed = true;
      bytes[k * 2] = d & 0xff;
      bytes[k * 2 + 1] = (d >> 8) & 0xff;
      bytes[CHUNK * CHUNK * 2 + (k >> 3)]! |= w << (k & 7);
    });
    return changed ? toText(bytes) : '';
  }

  #unpack(chunk: number, data: string): void {
    const bytes = fromText(data, PACKED);
    this.#each(chunk, (i, k) => {
      this.heights[i] = this.#base[i]! + (((bytes[k * 2]! | (bytes[k * 2 + 1]! << 8)) << 16) >> 16);
      this.wet[i] = this.#baseWet[i]! ^ ((bytes[CHUNK * CHUNK * 2 + (k >> 3)]! >> (k & 7)) & 1);
    });
  }
}

const PACKED = CHUNK * CHUNK * 2 + (CHUNK * CHUNK) / 8;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUES: Readonly<Record<string, number>> = Object.fromEntries([...LETTERS].map((c, i) => [c, i]));

/** Bytes as text, three bytes to four letters. */
function toText(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const v = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += LETTERS[v >> 18]! + LETTERS[(v >> 12) & 63]! + LETTERS[(v >> 6) & 63]! + LETTERS[v & 63]!;
  }
  return out;
}

function fromText(text: string, length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (text.length !== Math.ceil(length / 3) * 4) throw new Error(`land: a saved chunk has ${text.length} letters, which is not a whole chunk`);
  for (let i = 0, at = 0; i < text.length; i += 4) {
    const v = (VALUES[text[i]!]! << 18) | (VALUES[text[i + 1]!]! << 12) | (VALUES[text[i + 2]!]! << 6) | VALUES[text[i + 3]!]!;
    for (let b = 16; b >= 0 && at < length; b -= 8) out[at++] = (v >> b) & 0xff;
  }
  return out;
}

/** The land of the level now loaded. Not saved: it is the generated land with `LandEdits` put back on it. */
export const LandRef = defineResource('LandRef', (): { grid: LandGrid | undefined } => ({ grid: undefined }));

/** What a save and the state hash hold of the land: each chunk that differs from the generated one, lowest number first. */
export const LandEdits = defineResource('LandEdits', {
  chunks: t.list(t.struct({ chunk: t.int(), data: t.str() })).state(),
});

/** The level's land. Throws when the level has none. */
export function landOf(world: World): LandGrid {
  const { grid } = world.resource(LandRef);
  if (grid === undefined) throw new Error('this level has no land: add `generate "island"` to it');
  return grid;
}

export const landRules = (world: World) => contentOf(world).content.get(LandRulesKind, 'default');

/** Brings the saved chunks up to date with the land. Runs once a tick, after everything that changes land. */
export function saveLand(world: World, land: LandGrid): void {
  const changed = land.takeUnsaved();
  if (changed.length === 0) return;
  const edits = world.resource(LandEdits);
  const chunks = new Map(edits.chunks.map((c) => [c.chunk, c]));
  for (const [chunk, data] of changed) {
    if (data === '') chunks.delete(chunk);
    else chunks.set(chunk, { chunk, data });
  }
  edits.chunks = [...chunks.values()].sort((a, b) => a.chunk - b.chunk);
}
