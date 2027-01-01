// The land that a level is played on, which spells can change. Heights are whole centimetres above the sea, one for each corner
// ("post") of a square grid, so every browser holds exactly the same land. The generated land never changes: a save holds only the
// chunks that differ from it (docs/PLAN.md, "Land that changes").
//
// Water: a post below the sea floods when water stands beside it, and stays wet until it is raised. So a trench floods only once it
// meets the sea, a pit inland stays dry, and a bay that is cut off stays full.
//
// Tide: the sea can rise (`raiseSea`). Only water that is joined to it rises with it, so each wet post has a level of its own: the sea's, or the
// level that the sea had when the post was cut off from it. Water runs into any lower post beside it, so a lake that is joined up again fills.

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
  /** Squares whose ground stays as it is: the ones under castles. */
  fixed?: readonly Square[];
}

/** A square of ground, `half` metres from its middle to each side. */
export interface Square {
  x: number;
  z: number;
  half: number;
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
  /** Centimetres above the first sea level at which the sea stands now. It never falls. */
  sea = 0;
  /** The level of the water on each wet post, in centimetres. What it says of a dry post means nothing. */
  readonly #level: Int16Array;
  #forecast: { revision: number; level: number; wet: Uint8Array } | undefined;
  /** Goes up when a chunk needs drawing again. */
  readonly drawn: Uint32Array;
  /** Goes up with every change to the heights or the water. */
  revision = 0;
  readonly #base: Int16Array;
  readonly #baseWet: Uint8Array;
  /** Posts that lie lower than the water beside them, and are dry or hold lower water: where it runs next. */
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
    this.#baseWet = this.#joined((i) => land.heights[i]! < 0);
    this.wet = this.#baseWet.slice();
    this.#level = new Int16Array(this.wet.length);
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
    // No water stands higher than the sea.
    return ground * 100 < this.sea ? Math.max(ground, this.#waterOver(x, z)) : ground;
  }

  /** Metres of water over the ground: 0 where it is dry. */
  depthAt(x: number, z: number): number {
    return this.surfaceAt(x, z) - this.groundAt(x, z);
  }

  /** True where water covers the ground. */
  waterAt(x: number, z: number): boolean {
    return this.depthAt(x, z) > 0;
  }

  /** The level in metres of the water in the cell at a place, or -Infinity where it holds none. */
  #waterOver(x: number, z: number): number {
    return this.cellLevel(Math.min(this.cells - 1, Math.floor(this.#along(x))), Math.min(this.cells - 1, Math.floor(this.#along(z)))) / 100;
  }

  /** The level in centimetres of the highest water on any corner of a cell, or -Infinity where there is none. */
  cellLevel(cx: number, cz: number): number {
    const i = cz * this.posts + cx;
    return Math.max(this.levelAt(i), this.levelAt(i + 1), this.levelAt(i + this.posts), this.levelAt(i + this.posts + 1));
  }

  /** The level in centimetres of the water on a post, or -Infinity where it is dry. */
  levelAt(post: number): number {
    return this.wet[post] === 1 ? this.#level[post]! : -Infinity;
  }

  /** True where the generated land lay under the sea, whatever has been dug or raised since. */
  isSea(x: number, z: number): boolean {
    return this.#baseWet[Math.round(this.#along(z)) * this.posts + Math.round(this.#along(x))] === 1;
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
    const shareAt = shareOf(s);
    const first = (v: number): number => Math.max(1, Math.ceil((v - s.radius + half) / step));
    const last = (v: number): number => Math.min(posts - 2, Math.floor((v + s.radius + half) / step));
    const x0 = first(Math.min(s.ax, s.bx)), x1 = last(Math.max(s.ax, s.bx));
    const z0 = first(Math.min(s.az, s.bz)), z1 = last(Math.max(s.az, s.bz));
    const lowest = Math.round(s.lowest * 100), highest = Math.round(s.highest * 100);
    let moved = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const px = x * step - half, pz = z * step - half, share = shareAt(px, pz);
        if (share === 0 || s.fixed?.some((q) => inSquare(q, px, pz))) continue;
        const change = Math.round(s.change * 100 * share);
        const before = heights[z * posts + x]!;
        const after = change < 0 ? Math.min(before, Math.max(lowest, before + change)) : Math.max(before, Math.min(highest, before + change));
        if (this.#set(x, z, after)) moved += 1;
      }
    }
    if (moved > 0) this.#moved(x0, z0, x1, z1);
    return moved;
  }

  /** The greatest share of a stroke's change that would reach any post of a square, from 0 to 1. */
  reach(s: Stroke, square: Square): number {
    const shareAt = shareOf(s), { x0, z0, x1, z1 } = this.#postsOf(square, 0);
    let most = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) most = Math.max(most, shareAt(x * this.step - this.size / 2, z * this.step - this.size / 2));
    }
    return most;
  }

  /** The square nearest a place whose middle is on a post. */
  snap(x: number, z: number, half: number): Square {
    const to = (v: number): number => Math.round((v + this.size / 2) / this.step) * this.step - this.size / 2;
    return { x: to(x), z: to(z), half };
  }

  /** The lowest and highest ground of a square, in metres, and whether water stands on any of it. */
  survey(square: Square): { lowest: number; highest: number; wet: boolean } {
    let lowest = Infinity, highest = -Infinity, wet = false;
    const { x0, z0, x1, z1 } = this.#postsOf(square, 0);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const i = z * this.posts + x;
        lowest = Math.min(lowest, this.heights[i]!);
        highest = Math.max(highest, this.heights[i]!);
        wet ||= this.wet[i] === 1;
      }
    }
    return { lowest: lowest / 100, highest: highest / 100, wet };
  }

  /** The height in metres at which `level` makes a square level: its average, or `least` when that is higher. */
  levelled(square: Square, least: number): number {
    const { x0, z0, x1, z1 } = this.#postsOf(square, 0);
    let sum = 0, count = 0;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { sum += this.heights[z * this.posts + x]!; count += 1; }
    return Math.max(Math.round(least * 100), Math.round(sum / count)) / 100;
  }

  /**
   * Makes a square level at its average height, or at `least` metres above the sea when that is higher. The land round it is cut or
   * filled to banks that rise or fall `bank` metres for each metre, out to where they meet it. `height` levels it at that height instead. Returns the level height in metres.
   */
  level(square: Square, least: number, bank: number, fixed: readonly Square[] = [], height?: number): number {
    const { posts, heights, step } = this;
    const flat = Math.round((height ?? this.levelled(square, least)) * 100);
    // Banks end where they meet the land, which is no further than the most that any land differs from the square.
    let most = 0;
    for (const h of heights) most = Math.max(most, Math.abs(h - flat));
    const outer = this.#postsOf(square, most / 100 / bank);
    for (let z = outer.z0; z <= outer.z1; z++) {
      for (let x = outer.x0; x <= outer.x1; x++) {
        const px = x * step - this.size / 2, pz = z * step - this.size / 2;
        if (fixed.some((q) => inSquare(q, px, pz))) continue;
        const dx = Math.max(0, Math.abs(px - square.x) - square.half), dz = Math.max(0, Math.abs(pz - square.z) - square.half);
        const slack = Math.round(Math.sqrt(dx * dx + dz * dz) * bank * 100);
        this.#set(x, z, Math.max(flat - slack, Math.min(flat + slack, heights[z * posts + x]!)));
      }
    }
    this.#moved(outer.x0, outer.z0, outer.x1, outer.z1);
    return flat / 100;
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
      this.#level[i] = this.#beside(i % this.posts, Math.floor(i / this.posts));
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

  /**
   * Raises the sea to a level in centimetres, and with it all water that is joined to it. Then it runs into lower land beside it, as `flood` lets it.
   * Water that a ridge has cut off stays as it is.
   */
  raiseSea(level: number): void {
    if (level <= this.sea) return;
    const { wet } = this, before = this.sea;
    const joined = this.#joined((i) => wet[i] === 1);
    this.sea = level;
    for (let i = 0; i < joined.length; i++) {
      if (wet[i] === 0) continue;
      // The save of a chunk names the levels of its water once some of it does not stand at the sea's.
      if (joined[i] === 0 || this.#level[i] !== before) this.#unsaved.add(this.#owner(i % this.posts, Math.floor(i / this.posts)));
      if (joined[i] === 1) this.#level[i] = level;
    }
    for (let z = 0; z < this.posts; z++) for (let x = 0; x < this.posts; x++) this.#checkShore(x, z);
    this.revision += 1;
  }

  /** Where water would stand if the sea rose to a level in centimetres over the land as it is now: 1 for each post that is wet then. */
  forecast(level: number): Uint8Array {
    if (this.#forecast?.revision !== this.revision || this.#forecast.level !== level) {
      const sea = this.#joined((i) => this.heights[i]! < level);
      for (let i = 0; i < sea.length; i++) sea[i]! |= this.wet[i]!;
      this.#forecast = { revision: this.revision, level, wet: sea };
    }
    return this.#forecast.wet;
  }

  /** True when any post of a square, or within `past` metres of it, would be wet in a forecast. */
  isReached(forecast: Uint8Array, square: Square, past = 0): boolean {
    const { x0, z0, x1, z1 } = this.#postsOf(square, past);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (forecast[z * this.posts + x] === 1) return true;
    return false;
  }

  /** Every chunk changed since the last call: its number, and its text for a save, or "" when it is as generated. */
  takeUnsaved(): [number, string][] {
    const out = [...this.#unsaved].sort((a, b) => a - b).map((c): [number, string] => [c, this.#pack(c)]);
    this.#unsaved.clear();
    return out;
  }

  /** Puts saved chunks back on the generated land, with the sea at a level in centimetres. */
  restore(saved: readonly { chunk: number; data: string }[], sea = 0): void {
    this.sea = sea;
    this.#level.fill(sea);
    for (const { chunk, data } of saved) this.#unpack(chunk, data);
    for (let z = 0; z < this.posts; z++) for (let x = 0; x < this.posts; x++) this.#checkShore(x, z);
    this.revision += 1;
    for (let c = 0; c < this.drawn.length; c++) this.drawn[c]! += 1;
  }

  /** Moves one post, in centimetres. Returns false when it was there already. */
  #set(x: number, z: number, height: number): boolean {
    const i = z * this.posts + x;
    if (this.heights[i] === height) return false;
    this.heights[i] = height;
    this.#touch(x, z);
    if (height >= this.#level[i]!) this.wet[i] = 0;
    return true;
  }

  /** After posts in a box moved: looks again at where water runs, one post past the box on each side. */
  #moved(x0: number, z0: number, x1: number, z1: number): void {
    this.revision += 1;
    for (let z = Math.max(0, z0 - 1); z <= Math.min(this.posts - 1, z1 + 1); z++) {
      for (let x = Math.max(0, x0 - 1); x <= Math.min(this.posts - 1, x1 + 1); x++) this.#checkShore(x, z);
    }
  }

  /** The posts in a square and `past` metres round it, leaving out the rim of the map, which never changes. */
  #postsOf(square: Square, past: number): { x0: number; z0: number; x1: number; z1: number } {
    const reach = square.half + past, half = this.size / 2;
    const first = (v: number): number => Math.max(1, Math.ceil((v - reach + half) / this.step));
    const last = (v: number): number => Math.min(this.posts - 2, Math.floor((v + reach + half) / this.step));
    return { x0: first(square.x), z0: first(square.z), x1: last(square.x), z1: last(square.z) };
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
    const i = z * posts + x, level = this.#beside(x, z);
    if (this.heights[i]! < level && (wet[i] === 0 || this.#level[i]! < level)) this.#shore.add(i);
    else this.#shore.delete(i);
  }

  /** The level of the highest water beside a post, or -Infinity. */
  #beside(x: number, z: number): number {
    const { posts } = this, i = z * posts + x;
    return Math.max(x > 0 ? this.levelAt(i - 1) : -Infinity, x < posts - 1 ? this.levelAt(i + 1) : -Infinity,
      z > 0 ? this.levelAt(i - posts) : -Infinity, z < posts - 1 ? this.levelAt(i + posts) : -Infinity);
  }

  /** The posts that water from the rim reaches, going only over those that it `takes`. */
  #joined(takes: (post: number) => boolean): Uint8Array {
    const { posts } = this;
    const wet = new Uint8Array(posts * posts);
    const queue: number[] = [];
    const visit = (x: number, z: number): void => {
      if (x < 0 || z < 0 || x >= posts || z >= posts) return;
      const i = z * posts + x;
      if (wet[i] === 1 || !takes(i)) return;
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

  /**
   * A chunk's differences from the generated land: two bytes of height for each post, then a bit of water. When some of its water does not stand
   * at the sea's level, two bytes for the level of each post follow.
   */
  #pack(chunk: number): string {
    let lakes = false, changed = false;
    this.#each(chunk, (i) => { lakes ||= this.wet[i] === 1 && this.#level[i] !== this.sea; });
    const bytes = new Uint8Array(lakes ? PACKED + LEVELS : PACKED);
    this.#each(chunk, (i, k) => {
      const d = this.heights[i]! - this.#base[i]!;
      const w = this.wet[i]! ^ this.#baseWet[i]!, level = this.wet[i] === 1 ? this.#level[i]! : this.sea;
      if (lakes) {
        bytes[PACKED + k * 2] = level & 0xff;
        bytes[PACKED + k * 2 + 1] = (level >> 8) & 0xff;
      }
      if (d === 0 && w === 0 && !lakes) return;
      changed = true;
      bytes[k * 2] = d & 0xff;
      bytes[k * 2 + 1] = (d >> 8) & 0xff;
      bytes[CHUNK * CHUNK * 2 + (k >> 3)]! |= w << (k & 7);
    });
    return changed ? toText(bytes) : '';
  }

  #unpack(chunk: number, data: string): void {
    const lakes = data.length > lettersFor(PACKED), bytes = fromText(data, lakes ? PACKED + LEVELS : PACKED);
    this.#each(chunk, (i, k) => {
      this.heights[i] = this.#base[i]! + (((bytes[k * 2]! | (bytes[k * 2 + 1]! << 8)) << 16) >> 16);
      this.wet[i] = this.#baseWet[i]! ^ ((bytes[CHUNK * CHUNK * 2 + (k >> 3)]! >> (k & 7)) & 1);
      if (lakes) this.#level[i] = ((bytes[PACKED + k * 2]! | (bytes[PACKED + k * 2 + 1]! << 8)) << 16) >> 16;
    });
  }
}

/** The share of a stroke's change that each place gets: all of it near the line, easing to nothing at `radius`. */
function shareOf(s: Stroke): (x: number, z: number) => number {
  const lx = s.bx - s.ax, lz = s.bz - s.az, length2 = lx * lx + lz * lz;
  return (x, z) => {
    const px = x - s.ax, pz = z - s.az;
    const k = length2 > 0 ? Math.max(0, Math.min(1, (px * lx + pz * lz) / length2)) : 0;
    const dx = px - lx * k, dz = pz - lz * k;
    const off = Math.sqrt(dx * dx + dz * dz) / s.radius;
    if (off >= 1) return 0;
    const f = off <= s.flat ? 1 : (1 - off) / (1 - s.flat);
    return f * f * (3 - 2 * f);
  };
}

const inSquare = (q: Square, x: number, z: number): boolean => Math.max(Math.abs(x - q.x), Math.abs(z - q.z)) <= q.half;

const PACKED = CHUNK * CHUNK * 2 + (CHUNK * CHUNK) / 8, LEVELS = CHUNK * CHUNK * 2;
const lettersFor = (bytes: number): number => Math.ceil(bytes / 3) * 4;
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
  if (text.length !== lettersFor(length)) throw new Error(`land: a saved chunk has ${text.length} letters, which is not a whole chunk`);
  for (let i = 0, at = 0; i < text.length; i += 4) {
    const v = (VALUES[text[i]!]! << 18) | (VALUES[text[i + 1]!]! << 12) | (VALUES[text[i + 2]!]! << 6) | VALUES[text[i + 3]!]!;
    for (let b = 16; b >= 0 && at < length; b -= 8) out[at++] = (v >> b) & 0xff;
  }
  return out;
}

/** The land of the level now loaded. Not saved: it is the generated land with `LandEdits` put back on it. */
export const LandRef = defineResource('LandRef', (): { grid: LandGrid | undefined } => ({ grid: undefined }));

/** What a save and the state hash hold of the land: the level of the sea in centimetres, and each chunk that differs from the generated one, lowest number first. */
export const LandEdits = defineResource('LandEdits', {
  sea: t.int(0).state(),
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
  const changed = land.takeUnsaved(), edits = world.resource(LandEdits);
  edits.sea = land.sea;
  if (changed.length === 0) return;
  const chunks = new Map(edits.chunks.map((c) => [c.chunk, c]));
  for (const [chunk, data] of changed) {
    if (data === '') chunks.delete(chunk);
    else chunks.set(chunk, { chunk, data });
  }
  edits.chunks = [...chunks.values()].sort((a, b) => a.chunk - b.chunk);
}
