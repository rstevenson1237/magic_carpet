// Draws date palms on low ground, in groves that lean and sway in the wind. They are for show: the rules know nothing of them.

import { BufferGeometry, Color, CylinderGeometry, Euler, InstancedMesh, Matrix4, type MeshLambertMaterial, Quaternion, SphereGeometry, Vector3, BufferAttribute, type IUniform } from 'three';
import { type DataOf, type World } from 'display-engine/core';
import { Transform } from 'display-engine/core';
import { hash2, valueNoise } from 'display-engine/procgen/gen';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { fixedSquares } from '../sim/castle.ts';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { Groves } from '../sim/looks.ts';
import { House } from '../sim/village.ts';
import { Builder } from './build.ts';
import { type Surfaces } from './surfaces.ts';

type Look = DataOf<typeof Groves.schema>;
/** Metres between the places where a palm may stand. */
const APART = 7;
/** Metres that the ground may move under a palm before it falls. */
const HOLDS = 0.6;
/** Metres from a house's middle in which none stands. */
const CLEAR = 8;
/** Metres of water in which one falls. */
const DROWNS = 2;

/** One leaf: a strip that rises from the crown and bends down to its tip, folded along its middle. */
function leaf(long: number, turn: number, lift: number): BufferGeometry {
  const at: number[] = [], steps = 4;
  const point = (k: number, side: number): [number, number, number] => {
    const wide = 0.085 * Math.sin(Math.min(1, k * 1.15 + 0.12) * Math.PI) ** 0.6 * side;
    return [wide, lift * k - 0.95 * k * k - Math.abs(wide) * 0.7, long * (k - 0.18 * k * k)];
  };
  for (let i = 0; i < steps; i++) {
    for (const side of [-1, 1]) {
      const a = point(i / steps, 0), b = point((i + 1) / steps, 0), c = point(i / steps, side), d = point((i + 1) / steps, side);
      at.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.computeVertexNormals();
  // Lit as if each leaf faced the sky, or half of them would be black.
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 0.9, n.getZ(i) * 0.3 + 0.2);
  return g.rotateY(turn).translate(0, 1, 0);
}

/** A palm one metre tall, up to its crown. */
function palm(surfaces: Surfaces, look: Look): BufferGeometry {
  const made = new Builder(surfaces);
  made.add(new CylinderGeometry(0.032, 0.05, 1.08, 5, 1, true).translate(0, 0.46, 0), { color: look.trunk, surface: 'planks' });
  for (let i = 0; i < 9; i++) made.add(leaf(0.56, (i / 9) * Math.PI * 2 + (i % 2) * 0.1, i % 2 === 0 ? 0.62 : 0.3), { color: new Color(look.leaf).offsetHSL(0, 0, i % 2 === 0 ? 0.05 : -0.03).getHex() });
  for (const [x, z] of [[0.07, 0.04], [-0.05, 0.07], [0, -0.08]] as const) made.add(new SphereGeometry(0.042, 5, 4).scale(1, 1.5, 1).translate(x, 0.9, z), { color: look.dates });
  return made.done();
}

interface Palm { x: number; y: number; z: number; tall: number; turn: number }

/** Where the palms stand on a level's land. */
export function plant(land: LandGrid, look: Look): Palm[] {
  const out: (Palm & { order: number })[] = [], across = Math.floor(land.size / APART);
  for (let j = 1; j < across - 1; j++) {
    for (let i = 1; i < across - 1; i++) {
      const x = (i + hash2(31, i, j) * 0.8) * APART - land.size / 2, z = (j + hash2(32, i, j) * 0.8) * APART - land.size / 2, y = land.groundAt(x, z);
      if (y < look.lowest || y > look.highest || valueNoise(33, x / 42, z / 42) * 0.8 + hash2(34, i, j) * 0.2 > look.cover) continue;
      if (Math.hypot(land.groundAt(x + 2, z) - y, land.groundAt(x, z + 2) - y) / 2 > look.steepest) continue;
      out.push({ x, y, z, tall: look.short + (look.tall - look.short) * hash2(35, i, j), turn: hash2(36, i, j) * Math.PI * 2, order: hash2(37, i, j) });
    }
  }
  return out.sort((a, b) => a.order - b.order).slice(0, look.most);
}

class GrovesView implements View {
  readonly object: InstancedMesh<BufferGeometry, MeshLambertMaterial>;
  readonly #time: IUniform<number> = { value: 0 };
  readonly #look: Look;
  #land: LandGrid | undefined;
  #palms: Palm[] = [];
  #stood = '';

  constructor(surfaces: Surfaces, ctx: ViewContext, e: number) {
    this.#look = ctx.world.need(e, Groves);
    const material = surfaces.material({ side: 2 }), wear = material.onBeforeCompile.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      wear(shader, renderer);
      shader.uniforms['wind'] = this.#time;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;').replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
float gust = sin(wind * 1.3 + instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.04), rustle = sin(wind * 4.1 + transformed.x * 9.0 + transformed.z * 7.0 + instanceMatrix[3].x);
transformed.x += (0.035 + 0.03 * gust) * transformed.y * transformed.y;
transformed.y += rustle * 0.03 * length(transformed.xz);`);
    };
    material.customProgramCacheKey = () => 'palms';
    this.object = new InstancedMesh(palm(surfaces, this.#look), material, this.#look.most);
    this.object.name = 'groves';
    this.object.castShadow = true;
    this.object.count = 0;
    this.object.frustumCulled = false;
  }

  update(ctx: ViewContext, _e: number, frame: FrameInfo): void {
    this.#time.value = (frame.tick + frame.alpha) * frame.dt;
    const { world } = ctx, land = world.resource(LandRef).grid;
    if (land === undefined) return;
    if (land !== this.#land) {
      this.#land = land;
      this.#palms = plant(land, this.#look);
      this.#stood = '';
    }
    const squares = fixedSquares(world), houses = world.query(House).entities();
    const stands = `${land.revision} ${squares.map((s) => `${s.x},${s.z},${s.half}`).join(' ')} ${houses.length}`;
    if (stands === this.#stood) return;
    this.#stood = stands;
    this.#place(world, land, squares, houses);
  }

  /** Puts a palm wherever one still can stand. */
  #place(world: World, land: LandGrid, squares: ReturnType<typeof fixedSquares>, houses: readonly number[]): void {
    const homes = houses.map((h) => world.need(h, Transform).position), matrix = new Matrix4(), turn = new Quaternion(), lean = new Euler(), at = new Vector3(), size = new Vector3();
    let count = 0;
    // One that has fallen does not stand up again when its ground is put back.
    this.#palms = this.#palms.filter((p) => Math.abs(land.groundAt(p.x, p.z) - p.y) < HOLDS && land.depthAt(p.x, p.z) < DROWNS
      && !squares.some((s) => Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z)) < s.half + 2) && !homes.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < CLEAR));
    for (const p of this.#palms) {
      turn.setFromEuler(lean.set(0.05 * Math.sin(p.turn * 3), p.turn, 0.07 * Math.cos(p.turn * 5)));
      this.object.setMatrixAt(count++, matrix.compose(at.set(p.x, p.y - 0.1, p.z), turn, size.setScalar(p.tall)));
    }
    this.object.count = count;
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}

export const grovesView = (surfaces: Surfaces): ViewType => ({ name: 'groves', needs: [Groves], create: (ctx, e) => new GrovesView(surfaces, ctx, e) });
