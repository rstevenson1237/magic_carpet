// Draws what a wizard owns: mana globes, castles and balloons. Plain shapes, as for the carpet: the art comes in phase 8.

import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Mesh, MeshLambertMaterial, Object3D,
  SphereGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type World } from 'display-engine/core';
import { type BatchSlot, type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Balloon } from '../sim/balloons.ts';
import { archerPosts, Castle, castleHeight, castleRules, levelRecord, ringsOf, risen } from '../sim/castle.ts';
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
      // It glows a little, so that mana stands out on dark land.
      material: new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: base, emissiveIntensity: 0.45 }),
    }));
  }

  dispose(): void {
    this.#shared.release();
  }
}

/** Metres that a castle's drawing reaches below its ground, so that it meets the land on a slope. */
const FOOT = 2;

interface Stone { stone: number; shade: number; roof: number }

/** The parts of a castle's drawing, gathered before they become one geometry. */
class Masonry {
  readonly #parts: BufferGeometry[] = [];
  readonly #look: Stone;
  readonly #banner: number;

  constructor(look: Stone, banner: number) {
    this.#look = look;
    this.#banner = banner;
  }

  /** A block from `y` up, or from under the ground. */
  box(w: number, h: number, d: number, x: number, z: number, y = -FOOT, shaded = false): void {
    this.#parts.push(painted(new BoxGeometry(w, h - Math.min(0, y), d).translate(x, Math.max(0, y) + (h + Math.min(0, y)) / 2, z), shaded ? this.#look.shade : this.#look.stone));
  }

  /** A round tower. A roofed one ends in a cone, and the other in battlements that an archer stands behind. */
  tower(r: number, h: number, x: number, z: number, roofed: boolean): void {
    this.#parts.push(painted(new CylinderGeometry(r * 0.9, r, h + FOOT, 8).translate(x, (h - FOOT) / 2, z), this.#look.stone));
    this.#parts.push(painted(new CylinderGeometry(r * 1.15, r * 1.15, 1, 8).translate(x, h - 0.5, z), this.#look.shade));
    if (roofed) this.#parts.push(painted(new ConeGeometry(r * 1.05, r * 1.8, 8).translate(x, h + r * 0.9, z), this.#look.roof));
    else for (let i = 0; i < 4; i++) {
      const u = i < 2 ? i * 2 - 1 : 0, v = i < 2 ? 0 : i * 2 - 5;
      this.box(u === 0 ? r * 0.9 : 0.6, 1, v === 0 ? r * 0.9 : 0.6, x + u * r * 0.95, z + v * r * 0.95, h, true);
    }
  }

  flag(x: number, y: number, z: number, pole: number, wide: number, tall: number): void {
    this.#parts.push(painted(new CylinderGeometry(0.2, 0.2, pole, 5).translate(x, y + pole / 2, z), this.#look.shade));
    this.#parts.push(painted(new BoxGeometry(wide, tall, 0.25).translate(x + wide / 2 + 0.1, y + pole - tall / 2, z), this.#banner));
  }

  /** A cloth in the owner's colour on the outer side of a wall or tower. */
  cloth(x: number, y: number, z: number): void {
    this.#parts.push(painted(new BoxGeometry(0.25, 3.4, 2.2).translate(x, y, z), this.#banner));
  }

  archer(x: number, y: number, z: number): void {
    this.#parts.push(painted(new CylinderGeometry(0.35, 0.6, 1.5, 6).translate(x, y + 0.75, z), this.#banner));
    this.#parts.push(painted(new SphereGeometry(0.38, 6, 5).translate(x, y + 1.8, z), 0xe8c9a0));
  }

  done(): BufferGeometry {
    return this.#parts.length === 0 ? new BufferGeometry() : merged(this.#parts);
  }
}

/** The middle of a castle, `height` metres tall: a lone tower, and from the first walls on a keep that the tower stands on. */
function keepGeometry(world: World, level: number, height: number, look: Stone, banner: number): BufferGeometry {
  const made = new Masonry(look, banner), { walls } = levelRecord(world, level);
  if (walls > 0) {
    made.box(12, height * 0.6, 12, 0, 0);
    made.box(13, 1.2, 13, 0, 0, height * 0.6, true);
    // The keep of a castle with two walls has a turret on each corner.
    if (walls > 1) for (const x of [-6, 6]) for (const z of [-6, 6]) made.tower(1.7, height * 0.7, x, z, true);
  }
  made.tower(walls > 0 ? 4.2 : 4.8, height * 0.85, 0, 0, true);
  made.flag(0, height * 0.85 + 6.5, 0, 8, 6, 3);
  return made.done();
}

/** The rings that stand round a castle of a level: those that it had a level before, or those that this level adds. */
function ringGeometry(world: World, level: number, added: boolean, look: Stone, banner: number): BufferGeometry {
  const made = new Masonry(look, banner);
  const before = level > 1 ? levelRecord(world, level - 1) : { rings: 0, walls: 0 };
  for (const [i, { ring, walled }] of ringsOf(world, level).entries()) {
    const { at, towerHeight, wallHeight } = ring;
    for (const s of [-1, 1]) {
      if (i >= before.rings === added) {
        for (const u of [-1, 1]) {
          made.tower(2.6, towerHeight, s * at, u * at, ring.towerArchers === 0);
          made.cloth(s * (at + 2.6), towerHeight * 0.6, u * at);
        }
      }
      if (!walled || i >= before.walls !== added) continue;
      made.box(at * 2, wallHeight, 1.8, 0, s * at);
      made.box(1.8, wallHeight, at * 2, s * at, 0);
      const teeth = Math.round(at / 4);
      for (let k = -teeth; k < teeth; k++) {
        const along = ((k + 0.5) / teeth) * (at - 2.6);
        made.box(1.6, 1, 0.6, along, s * (at + 0.6), wallHeight, true);
        made.box(0.6, 1, 1.6, s * (at + 0.6), along, wallHeight, true);
      }
    }
  }
  // Archers come and go with the walls and towers that they stand on.
  const had = level > 1 ? archerPosts(world, level - 1) : [];
  for (const p of archerPosts(world, level)) {
    if (had.some((q) => q.x === p.x && q.y === p.y && q.z === p.z) !== added) made.archer(p.x, p.y, p.z);
  }
  return made.done();
}

/** The middle of a castle, the rings that it had before its newest level, and what that level added, which rises out of the ground. */
class CastleView implements View {
  readonly object = new Object3D();
  readonly #material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  readonly #keep = this.#mesh();
  readonly #rings = this.#mesh();
  readonly #added = this.#mesh();
  #level = 0;
  #tall = 1;

  constructor() {
    this.object.name = 'castle';
  }

  #mesh(): Mesh<BufferGeometry, MeshLambertMaterial> {
    const mesh = new Mesh(new BufferGeometry(), this.#material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.object.add(mesh);
    return mesh;
  }

  update(ctx: ViewContext, e: number): void {
    const { world } = ctx;
    const castle = world.get(e, Castle);
    if (castle === undefined) return;
    if (castle.level !== this.#level) {
      const { level } = castle, look = world.need(e, CastleLook), banner = colorOf(world, castle.owner), rules = castleRules(world);
      this.#level = level;
      this.#tall = rules.height + rules.heightPerLevel * (level - 1);
      this.#show(this.#keep, keepGeometry(world, level, this.#tall, look, banner));
      this.#show(this.#rings, ringGeometry(world, level, false, look, banner));
      this.#show(this.#added, ringGeometry(world, level, true, look, banner));
    }
    this.#keep.scale.y = Math.max(0.02, castleHeight(world, castle) / this.#tall);
    this.#added.scale.y = Math.max(0.02, risen(world, castle));
  }

  #show(mesh: Mesh<BufferGeometry, MeshLambertMaterial>, geometry: BufferGeometry): void {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
    mesh.visible = geometry.hasAttribute('position');
  }

  dispose(): void {
    for (const mesh of [this.#keep, this.#rings, this.#added]) mesh.geometry.dispose();
    this.#material.dispose();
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
