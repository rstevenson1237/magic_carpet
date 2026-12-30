// Draws the sea: one flat sheet, cut away over ground that no water has reached, with foam where it meets the shore. Two small
// pictures tell the shader what the land under it is like: which cells hold water, and how deep it is at each post.

import {
  Color, DataTexture, LinearFilter, Mesh, MeshLambertMaterial, NearestFilter, PlaneGeometry, RedFormat, UnsignedByteType,
  type IUniform,
} from 'three';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { Sea } from '../sim/looks.ts';

/** The depth in metres that a full byte of the depth picture stands for. */
const DEEPEST = 12.75;

const HEAD = /* glsl */ `
varying vec2 vSea;
uniform sampler2D seaCells, seaDepth;
uniform float seaSize, seaCount, seaTime, seaClear;
uniform vec3 seaDeep, seaShallow, seaFoam;
`;

const PAINT = /* glsl */ `
vec2 onMap = vSea / seaSize + 0.5;
bool inside = onMap.x > 0.0 && onMap.y > 0.0 && onMap.x < 1.0 && onMap.y < 1.0;
if (inside && texture2D(seaCells, onMap).r < 0.5) discard;
// The depth picture has a texel for each post, so its first and last texels lie on the map's edges.
float depth = inside ? texture2D(seaDepth, (onMap * seaCount + 0.5) / (seaCount + 1.0)).r * ${DEEPEST.toFixed(2)} : ${DEEPEST.toFixed(2)};
float swell = sin(vSea.x * 0.11 + seaTime * 0.9) + sin(vSea.y * 0.13 - seaTime * 0.7) + sin((vSea.x + vSea.y) * 0.07 + seaTime * 0.5);
vec3 water = mix(seaShallow, seaDeep, smoothstep(0.0, seaClear, depth));
water *= 1.0 + 0.025 * floor(swell * 1.5);
float edge = 0.35 + 0.15 * sin(seaTime * 1.4 + swell * 2.0);
diffuseColor.rgb = mix(seaFoam, water, step(edge, depth));
`;

function picture(side: number, filter: typeof LinearFilter | typeof NearestFilter): DataTexture {
  const map = new DataTexture(new Uint8Array(side * side), side, side, RedFormat, UnsignedByteType);
  map.minFilter = map.magFilter = filter;
  map.unpackAlignment = 1;
  return map;
}

class SeaView implements View {
  readonly object: Mesh<PlaneGeometry, MeshLambertMaterial>;
  readonly #uniforms: Record<string, IUniform>;
  #land: LandGrid | undefined;
  #revision = -1;
  #cells: DataTexture | undefined;
  #depth: DataTexture | undefined;

  constructor(ctx: ViewContext, e: number) {
    const look = ctx.world.need(e, Sea);
    this.#uniforms = {
      seaCells: { value: null }, seaDepth: { value: null }, seaSize: { value: 1 }, seaCount: { value: 1 }, seaTime: { value: 0 },
      seaClear: { value: Math.max(0.1, look.clear) },
      seaDeep: { value: new Color(look.deep) }, seaShallow: { value: new Color(look.shallow) }, seaFoam: { value: new Color(look.foam) },
    };
    const material = new MeshLambertMaterial();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`);
    };
    this.object = new Mesh(new PlaneGeometry(look.size, look.size).rotateX(-Math.PI / 2), material);
    this.object.name = 'sea';
    this.object.receiveShadow = true;
  }

  update(ctx: ViewContext, _e: number, frame: FrameInfo): void {
    this.#uniforms['seaTime']!.value = (frame.tick + frame.alpha) * frame.dt;
    const land = ctx.world.resource(LandRef).grid;
    this.object.visible = land !== undefined;
    if (land === undefined || (land === this.#land && land.revision === this.#revision)) return;
    if (land !== this.#land) this.#fit(land);
    this.#revision = land.revision;
    this.#read(land);
  }

  dispose(): void {
    this.#cells?.dispose();
    this.#depth?.dispose();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }

  #fit(land: LandGrid): void {
    this.#land = land;
    this.#cells?.dispose();
    this.#depth?.dispose();
    this.#cells = picture(land.cells, NearestFilter);
    this.#depth = picture(land.posts, LinearFilter);
    this.#uniforms['seaCells']!.value = this.#cells;
    this.#uniforms['seaDepth']!.value = this.#depth;
    this.#uniforms['seaSize']!.value = land.size;
    this.#uniforms['seaCount']!.value = land.cells;
  }

  #read(land: LandGrid): void {
    const cells = this.#cells!.image.data as Uint8Array, depth = this.#depth!.image.data as Uint8Array;
    for (let z = 0; z < land.cells; z++) for (let x = 0; x < land.cells; x++) cells[z * land.cells + x] = land.cellHasWater(x, z) ? 255 : 0;
    for (let i = 0; i < depth.length; i++) depth[i] = Math.max(0, Math.min(255, (-land.heights[i]! * 255) / (DEEPEST * 100)));
    this.#cells!.needsUpdate = true;
    this.#depth!.needsUpdate = true;
  }
}

export const seaView: ViewType = { name: 'sea', needs: [Sea], create: (ctx, e) => new SeaView(ctx, e) };
