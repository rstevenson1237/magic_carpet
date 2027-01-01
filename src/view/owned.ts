// Draws what a wizard owns: mana globes, castles and balloons. Plain shapes, as for the carpet: the art comes in phase 8.

import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Mesh, MeshLambertMaterial, Object3D,
  SphereGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type World } from 'display-engine/core';
import { type BatchSlot, type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Balloon } from '../sim/balloons.ts';
import { Castle, castleHeight, castleRules } from '../sim/castle.ts';
import { BalloonLook, CarpetLook, CastleLook, GlobeLook, HouseLook } from '../sim/looks.ts';
import { Globe, globeRadius, NOBODY, Purse } from '../sim/mana.ts';
import { House } from '../sim/village.ts';
import { Wizard } from '../sim/wizard.ts';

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

/** The drawings that globes share, one for each set of colours, kept while any globe uses them. */
const skins = new Map<string, Skin>();

class GlobeView implements View {
  readonly object = new Object3D();
  #key = '';
  #slot: BatchSlot | undefined;

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const { world } = ctx;
    const globe = world.get(e, Globe), purse = world.get(e, Purse);
    if (globe === undefined || purse === undefined) return;
    this.object.scale.setScalar(Math.max(0.01, globeRadius(globe, purse.mana)));
    this.object.rotation.y = (frame.tick + frame.alpha) * frame.dt * 0.6 + e;
    const look = world.need(e, GlobeLook);
    const base = globe.owner === NOBODY ? look.free : colorOf(world, globe.owner);
    const key = `${base}|${globe.owner === NOBODY ? base : look.bands}`;
    if (key === this.#key) return;
    this.dispose();
    this.#key = key;
    let skin = skins.get(key);
    if (skin === undefined) {
      const geometry = painted(new SphereGeometry(1, 14, 12), (y) => (Math.abs(Math.abs(y) - 0.38) < 0.13 && globe.owner !== NOBODY ? look.bands : base));
      // It glows a little, so that mana stands out on dark land.
      const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: base, emissiveIntensity: 0.45 });
      skin = { geometry, material, users: 0 };
      skins.set(key, skin);
    }
    skin.users += 1;
    this.#slot = ctx.batches.slot(this.object, skin.geometry, skin.material);
  }

  dispose(): void {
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

/** Metres that a castle's drawing reaches below its ground, so that it meets the land on a slope. */
const FOOT = 2;

/** A castle of a level, `height` metres tall: walls with a tower at each corner, a keep, and more towers as it grows. */
function castleGeometry(level: number, side: number, height: number, look: { stone: number; shade: number; roof: number }, banner: number): BufferGeometry {
  const half = side / 2 - 4;
  const parts: BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, z: number, color: number, y = 0): void => {
    parts.push(painted(new BoxGeometry(w, h + FOOT, d).translate(x, y + (h - FOOT) / 2, z), color));
  };
  const tower = (r: number, h: number, x: number, z: number): void => {
    parts.push(painted(new CylinderGeometry(r * 0.9, r, h + FOOT, 8).translate(x, (h - FOOT) / 2, z), look.stone));
    parts.push(painted(new CylinderGeometry(r * 1.15, r * 1.15, 1, 8).translate(x, h, z), look.shade));
    parts.push(painted(new ConeGeometry(r * 1.05, r * 1.8, 8).translate(x, h + 0.5 + r * 0.9, z), look.roof));
  };
  const wall = height * 0.36;
  for (const s of [-1, 1]) {
    box(half * 2, wall, 2, 0, s * half, look.stone);
    box(2, wall, half * 2, s * half, 0, look.stone);
    for (let i = -3; i <= 3; i++) {
      box(2.4, 1.2, 2.4, (i * half) / 4, s * half, look.shade, wall);
      box(2.4, 1.2, 2.4, s * half, (i * half) / 4, look.shade, wall);
    }
    for (const u of [-1, 1]) {
      tower(3.2, height * 0.55, s * half, u * half);
      parts.push(painted(new BoxGeometry(0.25, 4, 2.6).translate(s * (half + 3.1), height * 0.36, u * half), banner));
    }
  }
  box(13, height * 0.62, 13, 0, 0, look.stone);
  box(14, 1.2, 14, 0, 0, look.shade, height * 0.62);
  tower(4.2, height * 0.85, 0, 0);
  // A tower beside the keep for each level above the first.
  for (let i = 0; i < level - 1; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    tower(2.2, height * (0.6 + 0.05 * (i % 3)), Math.sin(a) * 9.5, Math.cos(a) * 9.5);
  }
  parts.push(painted(new CylinderGeometry(0.2, 0.2, 9, 5).translate(0, height * 0.85 + 11, 0), look.shade));
  parts.push(painted(new BoxGeometry(6, 3, 0.25).translate(3.1, height * 0.85 + 13.6, 0), banner));
  return merged(parts);
}

class CastleView implements View {
  readonly object: Mesh<BufferGeometry, MeshLambertMaterial>;
  #level = 0;
  #tall = 1;

  constructor() {
    this.object = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.object.name = 'castle';
    this.object.castShadow = this.object.receiveShadow = true;
  }

  update(ctx: ViewContext, e: number): void {
    const { world } = ctx;
    const castle = world.get(e, Castle);
    if (castle === undefined) return;
    const rules = castleRules(world);
    if (castle.level !== this.#level) {
      this.#level = castle.level;
      this.#tall = rules.height + rules.heightPerLevel * (castle.level - 1);
      this.object.geometry.dispose();
      this.object.geometry = castleGeometry(castle.level, rules.side, this.#tall, world.need(e, CastleLook), colorOf(world, castle.owner));
    }
    this.object.scale.y = Math.max(0.02, castleHeight(world, castle) / this.#tall);
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}

class BalloonView implements View {
  readonly object = new Object3D();
  readonly #body: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #cargo: Mesh<SphereGeometry, MeshLambertMaterial>;

  constructor(ctx: ViewContext, e: number) {
    const { world } = ctx;
    const look = world.need(e, BalloonLook);
    const castle = world.get(world.need(e, Balloon).home, Castle);
    const color = colorOf(world, castle?.owner ?? NOBODY);
    this.#body = new Mesh(merged([
      painted(new SphereGeometry(2.1, 10, 8).translate(0, 4.4, 0), (y) => (Math.abs(y - 4.4) < 0.5 ? 0xfff6df : color)),
      painted(new ConeGeometry(1.5, 1.6, 10).rotateX(Math.PI).translate(0, 2.3, 0), color),
      painted(new BoxGeometry(1.4, 0.9, 1.4).translate(0, 0.45, 0), look.basket),
    ]), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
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

/** The flag over a village house. The house itself is a shape in its prefab. */
class FlagView implements View {
  readonly object = new Object3D();
  readonly #pole: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #flag: Mesh<BufferGeometry, MeshLambertMaterial>;

  constructor(ctx: ViewContext, e: number) {
    const look = ctx.world.need(e, HouseLook);
    this.#pole = new Mesh(new CylinderGeometry(0.14, 0.14, 5, 5).translate(0, look.height + 2.5, 0), new MeshLambertMaterial({ color: look.pole }));
    this.#flag = new Mesh(new BoxGeometry(3.4, 1.9, 0.15).translate(1.8, look.height + 4, 0), new MeshLambertMaterial());
    this.object.name = 'flag';
    this.object.add(this.#pole, this.#flag);
  }

  update(ctx: ViewContext, e: number): void {
    const owner = ctx.world.get(e, House)?.owner ?? NOBODY;
    this.#flag.material.color.setHex(owner === NOBODY ? ctx.world.need(e, HouseLook).free : colorOf(ctx.world, owner));
  }

  dispose(): void {
    for (const mesh of [this.#pole, this.#flag]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

export const flagView: ViewType = { name: 'flag', needs: [HouseLook, House], create: (ctx, e) => new FlagView(ctx, e) };
export const globeView: ViewType = { name: 'globe', needs: [GlobeLook, Globe], create: () => new GlobeView() };
export const castleView: ViewType = { name: 'castle', needs: [CastleLook, Castle], create: () => new CastleView() };
export const balloonView: ViewType = { name: 'balloon', needs: [BalloonLook, Balloon], create: (ctx, e) => new BalloonView(ctx, e) };
