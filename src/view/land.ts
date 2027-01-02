// Draws the land as chunks of triangles, with sand on the flats, beds of rock on the slopes and scrub in patches. A change redraws only the chunks it
// touches, and settles into place over a moment, so that a spell looks like the ground moving. The rules use the new land at once.

import {
  BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Object3D, Vector3, type IUniform, type Material,
} from 'three';
import { type DataOf } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { hash2 } from 'display-engine/procgen/gen';
import { Land } from '../sim/island.ts';
import { CHUNK, LandRef, type LandGrid } from '../sim/land.ts';
import { SIDE as PIXELS, TILT, type Surfaces } from './surfaces.ts';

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
  readonly #normals: BufferAttribute;
  readonly #posts = new Uint32Array(SIDE * SIDE);
  readonly #land: LandGrid;
  readonly #paint: (post: number, height: number, out: Color) => void;

  constructor(land: LandGrid, chunk: number, index: BufferAttribute, material: Material, paint: (post: number, height: number, out: Color) => void) {
    this.#land = land;
    this.#paint = paint;
    this.version = land.drawn[chunk]!;
    this.#positions = new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3);
    this.#colors = new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3);
    this.#normals = new BufferAttribute(new Float32Array(SIDE * SIDE * 3), 3);
    const cx = (chunk % land.across) * CHUNK, cz = Math.floor(chunk / land.across) * CHUNK;
    for (let k = 0; k < SIDE * SIDE; k++) {
      // A map whose side is not a whole number of chunks folds the posts past its edge onto the edge.
      const x = Math.min(land.cells, cx + (k % SIDE)), z = Math.min(land.cells, cz + Math.floor(k / SIDE));
      this.#posts[k] = z * land.posts + x;
      this.#positions.setXYZ(k, x * land.step - land.size / 2, 0, z * land.step - land.size / 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.#positions);
    geometry.setAttribute('normal', this.#normals);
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
    this.#smooth();
    this.#positions.needsUpdate = true;
    this.#colors.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    // Float32 heights never quite equal the sim's, so near enough is there.
    this.settling = furthest > CLOSE;
  }

  /** Turns the posts on its edge after the land beside it has changed. */
  meet(): void {
    this.#smooth(true);
  }

  /** The way each post faces, from the heights beside it. Past the chunk's edge it takes the land's own, so that chunks meet without a line. */
  #smooth(edgeOnly = false): void {
    const { heights, posts, cells, step } = this.#land, y = this.#positions.array as Float32Array;
    for (let z = 0; z < SIDE; z++) {
      for (let x = 0; x < SIDE; x += edgeOnly && z > 0 && z < SIDE - 1 ? SIDE - 1 : 1) {
        const k = z * SIDE + x, post = this.#posts[k]!, px = post % posts, pz = Math.floor(post / posts);
        const high = (dx: number, dz: number): number => {
          const u = x + dx, v = z + dz;
          // On the edge both chunks use the same four heights, the land's.
          if (x > 0 && z > 0 && x < SIDE - 1 && z < SIDE - 1) return y[(v * SIDE + u) * 3 + 1]!;
          return heights[Math.max(0, Math.min(cells, pz + dz)) * posts + Math.max(0, Math.min(cells, px + dx))]! / 100;
        };
        const nx = high(-1, 0) - high(1, 0), nz = high(0, -1) - high(0, 1), ny = 2 * step, long = Math.hypot(nx, ny, nz);
        this.#normals.setXYZ(k, nx / long, ny / long, nz / long);
      }
    }
    this.#normals.needsUpdate = true;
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

const CORNER_HEAD = /* glsl */ `
uniform sampler2DArray surfaces;
uniform vec3 landLayers;
out vec3 vLand, vLandNormal;
out float vSlow, vSwept;`;

/** A slow unevenness, so that no edge between two surfaces is a plain line and no repeat shows from far off, and where the wind has swept the sand smooth. */
const CORNER = /* glsl */ `
vLand = position;
vLandNormal = normal;
vSlow = textureLod(surfaces, vec3(position.xz / 97.0, landLayers.z), 1.0).a + textureLod(surfaces, vec3(position.zx / 231.0, landLayers.z), 1.0).a;
vSwept = smoothstep(0.45, 0.85, textureLod(surfaces, vec3(position.zx / 139.0 + 0.3, landLayers.z), 1.0).a + 0.25 * vSlow);`;

const HEAD = /* glsl */ `
uniform sampler2DArray surfaces;
uniform vec3 landLayers, landSizes, landDepths, landRock, landBed;
uniform float landScrub, landSea;
in vec3 vLand, vLandNormal;
/** Worked out at the corners of the land, because they change slowly over it. */
in float vSlow, vSwept;
float landHigh = 0.0;
${TILT}`;

/** The colours of the bands are the vertices'. This lays the surfaces on them: x is sand, y rock and z scrub. */
const PAINT = /* glsl */ `
{
  vec3 up = normalize(vLandNormal);
  // How finely to read the pictures: between what the long and the short side of a pixel's patch of ground ask for. Worked out here because the reads below are skipped
  // where a surface does not show, and a graphics chip can work it out by itself only for a read that it always does.
  vec3 dx = dFdx(vLand), dy = dFdy(vLand);
  float detail = 0.25 * (log2(dot(dx, dx) + 1e-9) + log2(dot(dy, dy) + 1e-9)) + ${Math.log2(PIXELS).toFixed(1)};
  vec3 fine = detail - log2(landSizes);
  float slow = vSlow;
  float steep = smoothstep(0.07, 0.17, 1.0 - up.y + (slow - 0.7) * 0.09 + 0.05 * smoothstep(22.0, 60.0, vLand.y));
  vec3 color = diffuseColor.rgb;
  float high = 0.0;
  // Each surface is read only where it shows: reading them all everywhere costs a slow graphics chip several times as much.
  if (steep < 1.0) {
    vec4 near = textureLod(surfaces, vec3(vLand.xz / landSizes.x, landLayers.x), fine.x);
    vec4 wide = textureLod(surfaces, vec3(vLand.zx / (landSizes.x * 5.3), landLayers.x), fine.x - 2.4);
    // Ripples come and go: wind sweeps some ground smooth.
    float swept = vSwept;
    color *= mix(mix(near.rgb, vec3(0.95), 0.25 + 0.6 * swept), wide.rgb, 0.4) * (0.9 + 0.16 * slow);
    high = near.a * landDepths.x * (1.0 - 0.8 * swept) + wide.a * landDepths.x * 2.0;
    // Scrub grows in patches, above the spray and below the bare heights.
    float grows = smoothstep(0.56, 0.92, slow) * smoothstep(1.6, 4.0, vLand.y - landSea) * smoothstep(30.0, 14.0, vLand.y) * landScrub;
    if (grows > 0.0) {
      vec4 bush = textureLod(surfaces, vec3(vLand.xz / landSizes.z, landLayers.z), fine.z);
      color = mix(color, bush.rgb * (0.72 + 0.3 * wide.g), grows * 0.85 * smoothstep(0.02, 0.4, bush.a));
      high += bush.a * landDepths.z * grows;
    }
  }
  if (steep > 0.0) {
    // Rock lies in level beds, so its picture runs up the slope and round the hill.
    float warp = (slow - 0.7) * 2.2, facing = smoothstep(0.35, 0.65, abs(up.x) / (abs(up.x) + abs(up.z) + 0.001));
    vec4 cliff = vec4(0.0);
    if (facing < 1.0) cliff += (1.0 - facing) * textureLod(surfaces, vec3(vLand.x / landSizes.y, (vLand.y + warp) / landSizes.y, landLayers.y), fine.y);
    if (facing > 0.0) cliff += facing * textureLod(surfaces, vec3(vLand.z / landSizes.y, (vLand.y + warp) / landSizes.y, landLayers.y), fine.y);
    float bed = smoothstep(0.35, 0.65, textureLod(surfaces, vec3(0.5, (vLand.y + warp * 2.0) / 41.0, landLayers.y), 1.0).a);
    color = mix(color, mix(landRock, landBed, bed) * cliff.rgb, steep);
    high = mix(high, cliff.a * landDepths.y, steep);
  }
  // The sand that waves have just left is dark.
  color *= mix(0.62, 1.0, smoothstep(0.15, 0.9, vLand.y - landSea + (slow - 0.7) * 0.5));
  diffuseColor.rgb = color;
  landHigh = high;
}
`;

function landMaterial(surfaces: Surfaces, look: DataOf<typeof Land.schema>, sea: IUniform<number>): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true }), ids = ['sand', 'rock', 'scrub'] as const;
  const each = (of: (id: string) => number): Vector3 => new Vector3(...ids.map(of));
  const uniforms: Record<string, IUniform> = {
    landLayers: { value: each((id) => Math.max(0, surfaces.layer(id))) }, landSizes: { value: each((id) => surfaces.sizeOf(id)) },
    landDepths: { value: each((id) => surfaces.depthOf(id)) }, landRock: { value: new Color(look.rock) }, landBed: { value: new Color(look.bed) }, landScrub: { value: look.scrub }, landSea: sea,
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { surfaces: { value: surfaces.texture } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${CORNER_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${CORNER}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tilt(-vViewPosition, normal, vec2(dFdx(landHigh), dFdy(landHigh)), clamp(1.0 - length(vViewPosition) / 160.0, 0.0, 1.0));');
  };
  material.customProgramCacheKey = () => 'land';
  return material;
}

class LandView implements View {
  readonly object = new Object3D();
  /** Chunks redrawn so far, for checks. */
  redrawn = 0;
  readonly #material: MeshLambertMaterial;
  /** The height of the sea, which wets the sand beside it. */
  readonly #sea: IUniform<number> = { value: 0 };
  readonly #index = chunkIndex();
  #chunks: Chunk[] = [];
  #land: LandGrid | undefined;
  #time = 0;

  constructor(surfaces: Surfaces, ctx: ViewContext, e: number) {
    this.object.name = 'land';
    this.#material = landMaterial(surfaces, ctx.world.need(e, Land), this.#sea);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const land = ctx.world.resource(LandRef).grid;
    const look = ctx.world.need(e, Land);
    const time = (frame.tick + frame.alpha) * frame.dt;
    const passed = Math.max(0, time - this.#time);
    this.#time = time;
    this.#sea.value = (land?.sea ?? 0) / 100;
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
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const x = (i % land.across) + dx, z = Math.floor(i / land.across) + dz;
          if (x >= 0 && z >= 0 && x < land.across && z < land.across) this.#chunks[z * land.across + x]!.meet();
        }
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

export const landView = (surfaces: Surfaces): ViewType => ({ name: 'land', needs: [Land], create: (ctx, e) => new LandView(surfaces, ctx, e) });
