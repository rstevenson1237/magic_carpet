// Draws the land as chunks of flat-shaded triangles. A change redraws only the chunks it touches, and settles into place over a
// moment, so that a spell looks like the ground moving. The rules use the new land at once.

import {
  BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Object3D, type Material,
} from 'three';
import { type DataOf } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { hash2 } from 'display-engine/procgen/gen';
import { Land } from '../sim/island.ts';
import { CHUNK, LandRef, type LandGrid } from '../sim/land.ts';

type Bands = DataOf<typeof Land.schema>['bands'];

const SIDE = CHUNK + 1;
/** Metres from its place at which a settling post is put there. */
const CLOSE = 0.02;

/** The triangles of a chunk, split from (x1, z0) to (x0, z1) as `LandGrid.groundAt` splits a cell. */
function chunkIndex(): BufferAttribute {
  const index = new Uint16Array(CHUNK * CHUNK * 6);
  let k = 0;
  for (let z = 0; z < CHUNK; z++) {
    for (let x = 0; x < CHUNK; x++) {
      const i = z * SIDE + x;
      index.set([i, i + SIDE, i + 1, i + 1, i + SIDE, i + SIDE + 1], k);
      k += 6;
    }
  }
  return new BufferAttribute(index, 1);
}

class Chunk {
  readonly mesh: Mesh;
  /** The `LandGrid.drawn` number that this chunk shows, or is settling into. */
  version: number;
  settling = false;
  readonly #positions: BufferAttribute;
  readonly #colors: BufferAttribute;
  readonly #posts = new Uint32Array(SIDE * SIDE);
  readonly #land: LandGrid;
  readonly #paint: (post: number, height: number, out: Color) => void;

  constructor(land: LandGrid, chunk: number, index: BufferAttribute, material: Material, paint: (post: number, height: number, out: Color) => void) {
    this.#land = land;
    this.#paint = paint;
    this.version = land.drawn[chunk]!;
    this.#positions = new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3);
    this.#colors = new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3);
    const cx = (chunk % land.across) * CHUNK, cz = Math.floor(chunk / land.across) * CHUNK;
    for (let k = 0; k < SIDE * SIDE; k++) {
      // A map whose side is not a whole number of chunks folds the posts past its edge onto the edge.
      const x = Math.min(land.cells, cx + (k % SIDE)), z = Math.min(land.cells, cz + Math.floor(k / SIDE));
      this.#posts[k] = z * land.posts + x;
      this.#positions.setXYZ(k, x * land.step - land.size / 2, 0, z * land.step - land.size / 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.#positions);
    geometry.setAttribute('color', this.#colors);
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    this.settle(1);
  }

  /** Moves every post `share` of the way to its height. */
  settle(share: number): void {
    const { heights } = this.#land;
    const y = this.#positions.array as Float32Array;
    const color = new Color();
    let furthest = 0;
    for (let k = 0; k < this.#posts.length; k++) {
      const post = this.#posts[k]!;
      const want = heights[post]! / 100, have = y[k * 3 + 1]!;
      const gap = want - have;
      if (gap === 0 && share < 1) continue;
      const next = Math.abs(gap) < CLOSE ? want : have + gap * share;
      y[k * 3 + 1] = next;
      furthest = Math.max(furthest, Math.abs(want - next));
      this.#paint(post, next, color);
      this.#colors.setXYZ(k, color.r, color.g, color.b);
    }
    this.#positions.needsUpdate = true;
    this.#colors.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    // Float32 heights never quite equal the sim's, so near enough is there.
    this.settling = furthest > CLOSE;
  }
}

/** Colours a post by its height, a little lighter or darker than its neighbours. */
function painter(bands: Bands): (post: number, height: number, out: Color) => void {
  const stops = bands.map((b) => ({ at: b.at, color: new Color(b.color) }));
  return (post, height, out) => {
    const above = stops.findIndex((s) => s.at > height);
    if (stops.length === 0) out.set(0x808080);
    else if (above === 0) out.copy(stops[0]!.color);
    else if (above < 0) out.copy(stops[stops.length - 1]!.color);
    else {
      const a = stops[above - 1]!, b = stops[above]!;
      out.copy(a.color).lerp(b.color, (height - a.at) / (b.at - a.at));
    }
    out.multiplyScalar(0.93 + 0.14 * hash2(1, post, 0));
  };
}

class LandView implements View {
  readonly object = new Object3D();
  /** Chunks redrawn so far, for checks. */
  redrawn = 0;
  readonly #material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  readonly #index = chunkIndex();
  #chunks: Chunk[] = [];
  #land: LandGrid | undefined;
  #time = 0;

  constructor() { this.object.name = 'land'; }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const land = ctx.world.resource(LandRef).grid;
    const look = ctx.world.need(e, Land);
    const time = (frame.tick + frame.alpha) * frame.dt;
    const passed = Math.max(0, time - this.#time);
    this.#time = time;
    if (land !== this.#land) {
      this.#clear();
      this.#land = land;
      if (land === undefined) return;
      const paint = painter(look.bands);
      this.#chunks = Array.from(land.drawn, (_, c) => new Chunk(land, c, this.#index, this.#material, paint));
      this.object.add(...this.#chunks.map((c) => c.mesh));
      return;
    }
    if (land === undefined) return;
    // After `settle` seconds, 1/20 of the change is left.
    const share = look.settle > 0 ? 1 - Math.exp((-3 * passed) / look.settle) : 1;
    this.#chunks.forEach((chunk, i) => {
      if (chunk.version !== land.drawn[i]) {
        chunk.version = land.drawn[i]!;
        chunk.settling = true;
      }
      if (!chunk.settling) return;
      chunk.settle(share);
      this.redrawn += 1;
    });
  }

  dispose(): void {
    this.#clear();
    this.#material.dispose();
  }

  #clear(): void {
    for (const c of this.#chunks) {
      this.object.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    this.#chunks = [];
  }
}

export const landView: ViewType = { name: 'land', needs: [Land], create: () => new LandView() };
