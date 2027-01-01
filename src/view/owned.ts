// Draws mana globes and balloons, and holds what the drawings of things that wizards own share.

import { BufferAttribute, BufferGeometry, Color, LatheGeometry, Mesh, MeshLambertMaterial, Object3D, SphereGeometry, Vector2, type Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type DataOf, type World } from 'display-engine/core';
import { type BatchSlot, type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Balloon } from '../sim/balloons.ts';
import { Castle } from '../sim/castle.ts';
import { BalloonLook, CarpetLook, GlobeLook } from '../sim/looks.ts';
import { Globe, globeRadius, NOBODY, Purse } from '../sim/mana.ts';
import { Wizard } from '../sim/wizard.ts';
import { Builder } from './build.ts';
import { type Surfaces } from './surfaces.ts';

/** A player's colour: their carpet's cloth. */
export function colorOf(world: World, player: number): number {
  for (const e of world.query(Wizard, CarpetLook)) if (world.need(e, Wizard).player === player) return world.need(e, CarpetLook).cloth;
  return 0xffffff;
}

/** A geometry painted in one colour, or in one that depends on the height. */
export function painted(g: BufferGeometry, color: number | ((y: number) => number)): BufferGeometry {
  const flat = g.index === null ? g : g.toNonIndexed();
  if (flat !== g) g.dispose();
  const at = flat.getAttribute('position');
  const colors = new Float32Array(at.count * 3), c = new Color();
  for (let i = 0; i < at.count; i += 3) {
    c.setHex(typeof color === 'number' ? color : color((at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3));
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

export function merged(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

interface Skin { geometry: BufferGeometry; material: Material; users: number }

/** The drawings that many things share, by key, kept while anything uses them. */
const skins = new Map<string, Skin>();

/** Puts an object into the one drawing that everything with the same key shares. */
export class Shared {
  #key = '';
  #slot: BatchSlot | undefined;

  use(ctx: ViewContext, object: Object3D, key: string, make: () => { geometry: BufferGeometry; material: Material }): void {
    if (key === this.#key) return;
    this.release();
    this.#key = key;
    let skin = skins.get(key);
    if (skin === undefined) skins.set(key, skin = { ...make(), users: 0 });
    skin.users += 1;
    this.#slot = ctx.batches.slot(object, skin.geometry, skin.material);
  }

  release(): void {
    this.#slot?.release();
    this.#slot = undefined;
    const skin = skins.get(this.#key);
    if (skin !== undefined && (skin.users -= 1) === 0) {
      skin.geometry.dispose();
      skin.material.dispose();
      skins.delete(this.#key);
    }
    this.#key = '';
  }
}

/** It glows, most of all at its rim, so that mana stands out on sand and water alike. */
function globeMaterial(color: number): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: color, emissiveIntensity: 0.5 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance += (emissive + 0.25) * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5) * 1.6;');
  };
  material.customProgramCacheKey = () => 'globe';
  return material;
}

class GlobeView implements View {
  readonly object = new Object3D();
  readonly #shared = new Shared();

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const { world } = ctx;
    const globe = world.get(e, Globe), purse = world.get(e, Purse);
    if (globe === undefined || purse === undefined) return;
    this.object.scale.setScalar(Math.max(0.01, globeRadius(globe, purse.mana)));
    this.object.rotation.y = (frame.tick + frame.alpha) * frame.dt * 0.6 + e;
    const look = world.need(e, GlobeLook);
    const base = globe.owner === NOBODY ? look.free : colorOf(world, globe.owner), bands = globe.owner === NOBODY ? base : look.bands;
    this.#shared.use(ctx, this.object, `globe ${base} ${bands}`, () => ({
      geometry: painted(new SphereGeometry(1, 14, 12), (y) => (Math.abs(Math.abs(y) - 0.38) < 0.13 ? bands : base)),
      material: globeMaterial(base),
    }));
  }

  dispose(): void {
    this.#shared.release();
  }
}

/** A lantern of cloth in gores of its owner's colour, with a band of stars round it, over a basket of turned wood. */
function balloonGeometry(surfaces: Surfaces, color: number, look: DataOf<typeof BalloonLook.schema>): BufferGeometry {
  const made = new Builder(surfaces), pale = new Color(color).lerp(new Color(look.pale), 0.45).getHex(), gores = 12;
  const line = [[0.55, 1.75], [0.8, 2.1], [1.55, 3], [2.05, 4], [2.12, 4.6], [1.9, 5.4], [1.3, 6.1], [0.5, 6.7], [0.12, 7.1], [0, 7.4]].map(([x, y]) => new Vector2(x, y));
  for (let i = 0; i < gores; i++) {
    made.add(new LatheGeometry(line, 2, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores), { color: i % 2 === 0 ? color : pale, surface: 'cloth' }, { x: 0, z: 0, radius: 2 });
  }
  made.post(2.14, 2.17, 0.7, 0, 4.05, 0, { color: 0xffffff, surface: 'tile' }, 24);
  made.post(0.6, 0.6, 0.2, 0, 1.65, 0, { color: look.gold });
  made.ball(0.16, 0, 7.45, 0, { color: look.gold });
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) made.post(0.035, 0.035, 1.1, x, 0.8, z, { color: look.basket }, 4);
  made.box(1.5, 0.75, 1.5, 0, 0.05, 0, { color: look.basket, surface: 'planks' });
  made.box(1.66, 0.14, 1.66, 0, 0.8, 0, { color: look.gold });
  return made.done();
}

class BalloonView implements View {
  readonly object = new Object3D();
  readonly #body: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #cargo: Mesh<SphereGeometry, MeshLambertMaterial>;

  constructor(surfaces: Surfaces, ctx: ViewContext, e: number) {
    const { world } = ctx;
    const look = world.need(e, BalloonLook);
    const castle = world.get(world.need(e, Balloon).home, Castle);
    this.#body = new Mesh(balloonGeometry(surfaces, colorOf(world, castle?.owner ?? NOBODY), look), surfaces.material());
    this.#cargo = new Mesh(new SphereGeometry(1, 10, 8), new MeshLambertMaterial({ color: look.cargo, emissive: look.cargo, emissiveIntensity: 0.45 }));
    this.#cargo.position.y = 0.9;
    this.#body.castShadow = true;
    this.object.name = 'balloon';
    this.object.add(this.#body, this.#cargo);
  }

  update(ctx: ViewContext, e: number): void {
    const mana = ctx.world.get(e, Purse)?.mana ?? 0;
    this.#cargo.visible = mana > 0;
    this.#cargo.scale.setScalar(0.17 * Math.sqrt(Math.max(1, mana)));
  }

  dispose(): void {
    for (const mesh of [this.#body, this.#cargo]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

export const globeView: ViewType = { name: 'globe', needs: [GlobeLook, Globe], create: () => new GlobeView() };
export const balloonView = (surfaces: Surfaces): ViewType => ({ name: 'balloon', needs: [BalloonLook, Balloon], create: (ctx, e) => new BalloonView(surfaces, ctx, e) });
