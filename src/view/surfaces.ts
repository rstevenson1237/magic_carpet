// The textures on the graphics card: every `surface` record in one picture with layers, and the materials that read it. One material wears any
// number of surfaces at once, because each corner of a shape says which layer it has (see build.ts), so a whole castle is one drawing.

import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace, type IUniform, type MeshLambertMaterialParameters,
} from 'three';
import { type Content } from 'display-engine/content';
import { SurfaceKind } from '../sim/looks.ts';
import { paintSurface } from './patterns.ts';

/** Pixels along a side of each surface. */
export const SIDE = 256;
/** Metres from the eye at which light and shade on a surface have faded out. Further off they would only flicker. */
const FADES = 130;

/** Tilts the normal by how the height changes from this pixel to the next ones right and up, as three.js does for a bump map. */
export const TILT = /* glsl */ `
vec3 tilt(vec3 from, vec3 n, vec2 rise, float sharp) {
  vec3 dx = dFdx(from), dy = dFdy(from), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 slope = sign(det) * (rise.x * r1 + rise.y * r2) * sharp;
  return normalize(abs(det) * n - slope);
}
`;

const HEAD = /* glsl */ `
uniform sampler2DArray surfaces;
uniform float surfaceDepths[SURFACES];
in vec2 vSurfaceUv;
flat in float vLayer;
vec2 surfaceRise = vec2(0.0);
${TILT}`;

export class Surfaces {
  readonly #content: Content;
  readonly #ids: string[];
  #texture: DataArrayTexture | undefined;

  constructor(content: Content) {
    this.#content = content;
    this.#ids = content.ids(SurfaceKind);
  }

  /** The layer of a surface, or -1 for one that no record has, which is then plain. */
  layer(id: string): number {
    return this.#ids.indexOf(id);
  }

  /** Metres that one repeat of a surface covers. */
  sizeOf(id: string): number {
    return this.layer(id) < 0 ? 1 : this.#content.get(SurfaceKind, id).size;
  }

  depthOf(id: string): number {
    return this.layer(id) < 0 ? 0 : this.#content.get(SurfaceKind, id).depth;
  }

  get texture(): DataArrayTexture {
    if (this.#texture === undefined) {
      const bytes = SIDE * SIDE * 4, data = new Uint8Array(bytes * Math.max(1, this.#ids.length));
      this.#ids.forEach((id, i) => data.set(paintSurface(this.#content.get(SurfaceKind, id), SIDE).data, i * bytes));
      const t = this.#texture = new DataArrayTexture(data, SIDE, SIDE, Math.max(1, this.#ids.length));
      t.colorSpace = SRGBColorSpace;
      t.wrapS = t.wrapT = RepeatWrapping;
      t.magFilter = LinearFilter;
      t.minFilter = LinearMipmapLinearFilter;
      t.anisotropy = 1;
      t.generateMipmaps = true;
      t.needsUpdate = true;
    }
    return this.#texture;
  }

  /** What a shader needs to read the surfaces: `surfaces`, `surfaceDepths`, and `SURFACES` for how many there are. */
  uniforms(): Record<string, IUniform> {
    return { surfaces: { value: this.texture }, surfaceDepths: { value: this.#ids.map((id) => this.depthOf(id)) } };
  }

  get count(): number {
    return Math.max(1, this.#ids.length);
  }

  /** A material for shapes from build.ts. Whoever asks for it frees it. */
  material(parameters: MeshLambertMaterialParameters = {}): MeshLambertMaterial {
    const material = new MeshLambertMaterial({ vertexColors: true, ...parameters });
    material.defines = { SURFACES: this.count };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms());
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nin vec2 surfaceUv;\nin float layer;\nout vec2 vSurfaceUv;\nflat out float vLayer;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfaceUv = surfaceUv;\nvLayer = layer;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
if (vLayer > -0.5) {
  vec4 worn = texture(surfaces, vec3(vSurfaceUv, vLayer));
  diffuseColor.rgb *= worn.rgb;
  float beside = texture(surfaces, vec3(vSurfaceUv + dFdx(vSurfaceUv), vLayer)).a, above = texture(surfaces, vec3(vSurfaceUv + dFdy(vSurfaceUv), vLayer)).a;
  surfaceRise = (vec2(beside, above) - worn.a) * surfaceDepths[int(vLayer + 0.5)];
}`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
normal = tilt(-vViewPosition, normal, surfaceRise, clamp(1.0 - length(vViewPosition) / ${FADES.toFixed(1)}, 0.0, 1.0));`);
    };
    // Without a key of its own, three.js could give it the program of a plain material.
    material.customProgramCacheKey = () => `surfaces ${this.count}`;
    return material;
  }

  dispose(): void {
    this.#texture?.dispose();
    this.#texture = undefined;
  }
}
