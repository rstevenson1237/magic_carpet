// Draws the sea: one flat sheet, cut away over ground that no water has reached, with foam where it meets the shore. Two small
// pictures tell the shader what the land under it is like: which cells hold water, and how deep it is at each post. Water that a ridge cut off
// before the tide rose stands lower than the sea, and each such level has a sheet of its own.

import {
  Color, DataTexture, Group, LinearFilter, Mesh, MeshLambertMaterial, NearestFilter, PlaneGeometry, RedFormat, UnsignedByteType,
  type IUniform,
} from 'three';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { Sea } from '../sim/looks.ts';
import { TILT } from './surfaces.ts';

/** The depth in metres that a full byte of the depth picture stands for. */
const DEEPEST = 12.75;
/** The most sheets: the sea, and levels of water that it has left behind. */
const SHEETS = 6;

const HEAD = /* glsl */ `
varying vec2 vSea;
uniform sampler2D seaCells, seaDepth;
uniform float seaSize, seaCount, seaTime, seaClear, seaSheet;
uniform vec3 seaDeep, seaShallow, seaFoam, seaSky;
float seaHigh = 0.0;
float seaHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float seaNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seaHash(i), seaHash(i + vec2(1, 0)), f.x), mix(seaHash(i + vec2(0, 1)), seaHash(i + vec2(1, 1)), f.x), f.y);
}
${TILT}`;

/** The sky in the water, most of all toward the horizon, and the sun's glitter. */
const SHINE = /* glsl */ `
{
  vec3 eye = normalize(vViewPosition);
  float glance = pow(1.0 - max(0.0, dot(eye, normal)), 4.0);
  outgoingLight = mix(outgoingLight, seaSky, glance * 0.5);
#if NUM_DIR_LIGHTS > 0
  float glitter = pow(max(0.0, dot(normalize(eye + directionalLights[0].direction), normal)), 220.0);
  outgoingLight += directionalLights[0].color * glitter * 0.55;
#endif
}
`;

const PAINT = /* glsl */ `
vec2 onMap = vSea / seaSize + 0.5;
bool inside = onMap.x > 0.0 && onMap.y > 0.0 && onMap.x < 1.0 && onMap.y < 1.0;
// The cells picture holds the number of the sheet that each cell shows, and 0 for none. Past the map there is only the sea, which is sheet 1.
if (abs((inside ? texture2D(seaCells, onMap).r * 255.0 : 1.0) - seaSheet) > 0.5) discard;
// The depth picture has a texel for each post, so its first and last texels lie on the map's edges.
float depth = inside ? texture2D(seaDepth, (onMap * seaCount + 0.5) / (seaCount + 1.0)).r * ${DEEPEST.toFixed(2)} : ${DEEPEST.toFixed(2)};
// Two sets of ripples that cross, and a long slow swell. Far off they would only flicker, so they calm down.
float far = clamp(1.0 - length(vViewPosition) / 420.0, 0.0, 1.0);
vec2 a = vSea / 23.0 + vec2(seaTime * 0.021, seaTime * 0.013), b = vSea.yx / 11.0 + vec2(-seaTime * 0.033, seaTime * 0.024);
float swell = sin(vSea.x * 0.11 + seaTime * 0.9) + sin(vSea.y * 0.13 - seaTime * 0.7) + sin((vSea.x + vSea.y) * 0.07 + seaTime * 0.5);
float chop = seaNoise(a * 8.0) * 0.6 + seaNoise(b * 8.0) * 0.4;
vec3 water = mix(seaShallow, seaDeep, smoothstep(0.0, seaClear, depth));
// Over the last of the sand the water is thin, and pale.
water = mix(mix(seaShallow, seaFoam, 0.55), water, smoothstep(0.0, 1.1, depth));
water *= 0.9 + 0.2 * chop * (0.4 + 0.6 * far) + 0.02 * swell;
// Light that the ripples gather into a net on the shallow bed.
float net = pow(1.0 - abs(seaNoise(vSea / 2.1 + seaTime * 0.35) + seaNoise(vSea.yx / 2.7 - seaTime * 0.3) - 1.0), 6.0);
water += seaShallow * net * 0.35 * far * (1.0 - smoothstep(0.3, 4.0, depth));
// Foam at the shore, and a second line of it that runs in and fades.
float run = fract(seaTime * 0.11 + swell * 0.04), edge = 0.3 + 0.15 * sin(seaTime * 1.4 + swell * 2.0) + 0.25 * chop;
// Solid only at its very edge, and lace behind it.
float lace = abs(seaNoise(vSea / 1.3 + seaTime * 0.12) + seaNoise(vSea.yx / 2.1 - seaTime * 0.1) - 1.0);
float foam = (1.0 - smoothstep(edge, edge + 0.12, depth)) * max(1.0 - smoothstep(0.03, 0.1, depth), (1.0 - smoothstep(0.0, 0.3, lace)) * 0.7);
float line = 1.0 - smoothstep(0.0, 0.16, abs(depth - 0.35 - (1.0 - run) * 1.9));
foam = max(foam, line * run * smoothstep(0.35, 0.6, chop) * 0.8);
diffuseColor.rgb = mix(water, seaFoam, foam);
seaHigh = (chop * 0.55 + swell * 0.06) * smoothstep(0.0, 1.5, depth);
`;

function picture(side: number, filter: typeof LinearFilter | typeof NearestFilter): DataTexture {
  const map = new DataTexture(new Uint8Array(side * side), side, side, RedFormat, UnsignedByteType);
  map.minFilter = map.magFilter = filter;
  map.unpackAlignment = 1;
  return map;
}

class SeaView implements View {
  readonly object = new Group();
  readonly #uniforms: Record<string, IUniform>;
  readonly #plane: PlaneGeometry;
  readonly #sheets: Mesh<PlaneGeometry, MeshLambertMaterial>[] = [];
  #land: LandGrid | undefined;
  #revision = -1;
  #cells: DataTexture | undefined;
  #depth: DataTexture | undefined;

  constructor(ctx: ViewContext, e: number) {
    const look = ctx.world.need(e, Sea);
    this.#uniforms = {
      seaCells: { value: null }, seaDepth: { value: null }, seaSize: { value: 1 }, seaCount: { value: 1 }, seaTime: { value: 0 },
      seaClear: { value: Math.max(0.1, look.clear) },
      seaDeep: { value: new Color(look.deep) }, seaShallow: { value: new Color(look.shallow) }, seaFoam: { value: new Color(look.foam) }, seaSky: { value: new Color(look.sky) },
    };
    this.#plane = new PlaneGeometry(look.size, look.size).rotateX(-Math.PI / 2);
    this.object.name = 'sea';
    this.#sheet(0);
  }

  /** The sheet of a number, made when it is first needed. */
  #sheet(i: number): Mesh {
    while (this.#sheets.length <= i) {
      const material = new MeshLambertMaterial(), sheet: IUniform<number> = { value: this.#sheets.length + 1 };
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.#uniforms, { seaSheet: sheet });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.0)).xz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${HEAD}`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = tilt(-vViewPosition, normal, vec2(dFdx(seaHigh), dFdy(seaHigh)), far);`)
          .replace('#include <opaque_fragment>', `${SHINE}\n#include <opaque_fragment>`);
      };
      const mesh = new Mesh(this.#plane, material);
      mesh.name = 'sea';
      mesh.receiveShadow = true;
      this.#sheets.push(mesh);
      this.object.add(mesh);
    }
    return this.#sheets[i]!;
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
    this.#plane.dispose();
    for (const s of this.#sheets) s.material.dispose();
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
    /** The level of each sheet, in centimetres. */
    const levels = [land.sea];
    for (let z = 0; z < land.cells; z++) {
      for (let x = 0; x < land.cells; x++) {
        const level = land.cellHasWater(x, z) ? land.cellLevel(x, z) : undefined;
        if (level !== undefined && !levels.includes(level) && levels.length < SHEETS) levels.push(level);
        // Past the most sheets, the last stands for the rest.
        cells[z * land.cells + x] = level === undefined ? 0 : levels.includes(level) ? levels.indexOf(level) + 1 : SHEETS;
      }
    }
    for (let i = 0; i < depth.length; i++) depth[i] = Math.max(0, Math.min(255, (((land.wet[i] === 1 ? land.levelAt(i) : land.sea) - land.heights[i]!) * 255) / (DEEPEST * 100)));
    this.#cells!.needsUpdate = true;
    this.#depth!.needsUpdate = true;
    levels.forEach((level, i) => { this.#sheet(i).position.y = level / 100; });
    this.#sheets.forEach((s, i) => { s.visible = i < levels.length; });
  }
}

export const seaView: ViewType = { name: 'sea', needs: [Sea], create: (ctx, e) => new SeaView(ctx, e) };
