// Draws castles of sandstone: round towers under tiled domes, walls with stepped teeth and a gate of pointed arches, and a keep with wind towers.
// Sizes follow the rules in sim/castle.ts, so that archers stand on what is drawn and carpets fly over it.

import { BufferGeometry, Mesh, type MeshLambertMaterial, Object3D } from 'three';
import { type World } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { type DataOf } from 'display-engine/core';
import { archerPosts, Castle, castleHeight, castleRules, levelRecord, ringsOf, risen } from '../sim/castle.ts';
import { CastleLook } from '../sim/looks.ts';
import { Builder, SIDES, type Wears } from './build.ts';
import { colorOf } from './owned.ts';
import { type Surfaces } from './surfaces.ts';

/** Metres that a castle's drawing reaches below its ground, so that it meets the land on a slope. */
const FOOT = 2;
/** Ticks that a castle pales for when it is hit. */
const FLASH = 5;

type Look = DataOf<typeof CastleLook.schema>;

/** The parts of a castle's drawing. */
class Masonry extends Builder {
  readonly stone: Wears;
  readonly trim: Wears;
  readonly tile: Wears = { color: 0xffffff, surface: 'tile' };
  readonly roof: Wears;
  readonly dark: Wears;
  readonly door: Wears;
  readonly screen: Wears = { color: 0xffffff, surface: 'screen' };
  readonly banner: Wears;
  readonly gold: number;

  constructor(surfaces: Surfaces, look: Look, banner: number) {
    super(surfaces);
    this.stone = { color: look.stone, surface: 'ashlar' };
    this.trim = { color: look.shade, surface: 'plaster' };
    this.roof = { color: look.roof, surface: 'roof' };
    this.dark = { color: look.inside };
    this.door = { color: look.door, surface: 'planks' };
    this.banner = { color: banner, surface: 'cloth' };
    this.gold = look.gold;
  }

  /** A round tower on a spreading foot, with a band of tiles and narrow windows. A roofed one has a dome. Archers stand behind the teeth of the other. */
  tower(r: number, h: number, x: number, z: number, roofed: boolean): void {
    this.post(r * 1.22, r, 1.8 + FOOT, x, -FOOT, z, this.stone);
    this.post(r, r * 0.9, h - 1.8, x, 1.8, z, this.stone);
    this.post(r * 0.96, r * 0.955, h * 0.1, x, h * 0.74, z, this.tile);
    this.post(r * 0.92, r * 1.16, 0.7, x, h - 1.3, z, this.trim);
    this.post(r * 1.16, r * 1.16, 0.6, x, h - 0.6, z, this.trim);
    for (const side of SIDES) this.arch(r * 0.3, h * 0.16, x + Math.sin(side) * r * 0.94, h * 0.48, z + Math.cos(side) * r * 0.94, side, this.dark, this.trim);
    if (roofed) {
      this.post(r * 0.9, r * 0.9, r * 0.35, x, h, z, this.tile);
      this.dome(r * 0.92, r * 1.55, x, h + r * 0.35, z, this.roof, this.gold);
    } else for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, along = i % 4 === 0 ? 'x' : 'z';
      this.merlon(r * 0.5, 1.1, 0.4, x + Math.sin(a) * r * 0.98, h, z + Math.cos(a) * r * 0.98, along, this.stone);
    }
  }

  /** A wind tower, whose tall slots catch the breeze and send it down into the rooms. */
  windTower(x: number, y: number, z: number, wide: number, tall: number): void {
    this.box(wide, tall, wide, x, y, z, { ...this.stone, surface: 'plaster' });
    this.box(wide * 1.14, tall * 0.06, wide * 1.14, x, y + tall * 0.38, z, this.trim);
    this.box(wide * 1.18, tall * 0.07, wide * 1.18, x, y + tall, z, this.trim);
    for (const side of SIDES) {
      for (const k of [-0.28, 0, 0.28]) {
        this.arch(wide * 0.18, tall * 0.44, x + Math.sin(side) * wide * 0.5 + Math.cos(side) * k * wide, y + tall * 0.49, z + Math.cos(side) * wide * 0.5 - Math.sin(side) * k * wide, side, this.dark);
      }
    }
  }

  flag(x: number, y: number, z: number, pole: number, wide: number, tall: number): void {
    this.post(0.16, 0.12, pole, x, y, z, { color: this.gold }, 6);
    this.box(wide, tall, 0.12, x + wide / 2 + 0.1, y + pole - tall, z, this.banner);
    // Two tails, as on a horseman's banner.
    for (const k of [0, 1]) this.box(wide * 0.3, tall * 0.3, 0.12, x + wide * 1.15 + 0.1, y + pole - tall + k * tall * 0.7, z, this.banner);
  }

  /** A cloth in the owner's colour that hangs on a wall, with a star on it. */
  cloth(x: number, y: number, z: number, wide: number, tall: number, facing: number): void {
    const out = 0.16, px = x + Math.sin(facing) * out, pz = z + Math.cos(facing) * out, deep = Math.abs(Math.sin(facing)) > 0.5;
    this.box(deep ? 0.14 : wide, tall, deep ? wide : 0.14, px, y, pz, this.banner);
    this.star(wide * 0.34, px + Math.sin(facing) * 0.08, y + tall * 0.6, pz + Math.cos(facing) * 0.08, facing, { color: this.gold });
  }

  /** A man in the owner's colour with a white turban and a bow. */
  archer(x: number, y: number, z: number): void {
    this.post(0.5, 0.26, 1.45, x, y, z, this.banner, 7);
    this.ball(0.26, x, y + 1.62, z, { color: 0xa8754e });
    this.ball(0.34, x, y + 1.86, z, { color: 0xf6efe0 });
    this.box(0.08, 1.5, 0.08, x + 0.5, y + 0.5, z, this.door);
  }

  /** A wall from corner to corner on one side, `at` metres out, with a gate or blind arches. */
  wall(at: number, height: number, facing: number, gate: boolean): void {
    const sx = Math.sin(facing), cz = Math.cos(facing), on = (along: number, out: number): [number, number] => [sx * (at + out) + cz * along, cz * (at + out) - sx * along];
    const along = Math.abs(cz) > 0.5 ? 'x' : 'z', block = (long: number, tall: number, deep: number, k: number, y: number, out: number, wears: Wears): void => {
      const [x, z] = on(k, out);
      this.box(along === 'x' ? long : deep, tall, along === 'x' ? deep : long, x, y, z, wears);
    };
    const free = (at - 2.6) * 2;
    block(free, height + FOOT, 1.8, 0, -FOOT, 0, this.stone);
    block(free, 0.9 + FOOT, 2.5, 0, -FOOT, 0, this.trim);
    block(free, 0.7, 1.96, 0, height * 0.8, 0, this.tile);
    block(free, 0.25, 2.3, 0, height - 0.25, 0, this.trim);
    const teeth = Math.round(at * 0.8);
    for (let k = 0; k < teeth; k++) {
      const [x, z] = on(((k + 0.5) / teeth - 0.5) * free, 0.75);
      this.merlon((free / teeth) * 0.72, 1.15, 0.35, x, height, z, along, this.stone);
    }
    const arches = Math.round(free / 5.5);
    for (let k = 0; k < arches; k++) {
      const where = ((k + 0.5) / arches - 0.5) * free;
      if (gate && Math.abs(where) < 3.4) continue;
      const [x, z] = on(where, 0.9);
      this.arch(1.9, height * 0.52, x, 0.95, z, facing, { ...this.stone, color: this.trim.color }, this.trim, 0.25);
    }
    if (!gate) return;
    block(5.6, height + FOOT, 0.9, 0, -FOOT, 0.9, this.stone);
    block(5.7, 0.8, 1, 0, height - 0.9, 0.9, this.tile);
    const [x, z] = on(0, 1.36);
    this.arch(3, height * 0.7, x, 0, z, facing, this.door, this.tile, 0.5);
    for (const k of [-2.3, 2.3]) this.star(0.4, on(k, 1.36)[0], height * 0.55, on(k, 1.36)[1], facing, this.tile);
  }
}

/** The middle of a castle, `height` metres tall: a lone tower, and from the first walls on a keep that the tower stands on. */
function keepGeometry(surfaces: Surfaces, world: World, level: number, height: number, look: Look, banner: number): BufferGeometry {
  const made = new Masonry(surfaces, look, banner), { walls } = levelRecord(world, level), top = height * 0.85;
  const r = walls > 0 ? 4 : 4.6;
  if (walls > 0) {
    const h = height * 0.58, half = 6.5;
    made.box(half * 2, h + FOOT, half * 2, 0, -FOOT, 0, made.stone);
    made.box(half * 2 + 0.9, 1 + FOOT, half * 2 + 0.9, 0, -FOOT, 0, made.trim);
    made.box(half * 2 + 0.16, 1.1, half * 2 + 0.16, 0, h * 0.84, 0, made.tile);
    made.box(half * 2 + 0.6, 0.4, half * 2 + 0.6, 0, h - 0.2, 0, made.trim);
    for (const side of SIDES) {
      const s = Math.sin(side), c = Math.cos(side), on = (k: number, out = 0): [number, number] => [s * (half + out) + c * k, c * (half + out) - s * k], along = Math.abs(c) > 0.5;
      // A tall porch with one great arch, as on a mosque or a caravan inn.
      const [px, pz] = on(0, 0.5);
      made.box(along ? 5.4 : 1, h * 0.8, along ? 1 : 5.4, px, 0, pz, made.stone);
      made.box(along ? 5.5 : 1.1, 0.9, along ? 1.1 : 5.5, px, h * 0.72, pz, made.tile);
      made.arch(3, h * 0.6, ...[on(0, 1)[0], 0.2, on(0, 1)[1]] as const, side, made.door, made.tile, 0.45);
      for (const k of [-4.6, 4.6]) {
        const [x, z] = on(k);
        // A window behind a wooden screen that stands out from the wall.
        made.box(along ? 1.9 : 1.2, 2.3, along ? 1.2 : 1.9, x, h * 0.45, z, made.screen);
        made.box(along ? 2.2 : 1.5, 0.25, along ? 1.5 : 2.2, x, h * 0.45 + 2.3, z, made.trim);
        made.box(along ? 2.2 : 1.5, 0.25, along ? 1.5 : 2.2, x, h * 0.45 - 0.25, z, made.trim);
        made.arch(1.1, h * 0.26, x, 1.4, z, side, made.dark, made.trim);
      }
      for (let k = 0; k < 9; k++) {
        const [x, z] = on((k / 8 - 0.5) * 12, 0.05);
        made.merlon(1, 1.15, 0.35, x, h + 0.2, z, along ? 'x' : 'z', made.stone);
      }
    }
    // Wind towers on two corners and domed turrets on the others. With two walls the turrets are taller.
    for (const k of [-1, 1]) {
      made.windTower(k * 4.9, h, k * 4.9, 2.3, height * 0.34);
      made.tower(1.5, h + (walls > 1 ? height * 0.24 : height * 0.14), k * 5, -k * 5, true);
    }
  }
  made.tower(r, top, 0, 0, true);
  if (walls === 0) {
    for (const side of SIDES) {
      const s = Math.sin(side), c = Math.cos(side);
      if (side === 0) made.arch(2.2, 3.6, s * r * 1.13, 0, c * r * 1.13, side, made.door, made.tile, 0.4);
      made.cloth(s * r * 0.99, top * 0.3, c * r * 0.99, 1.6, top * 0.16, side);
      // A balcony behind a screen, high up.
      const [x, z] = [s * r * 1.02, c * r * 1.02], along = Math.abs(c) > 0.5;
      made.box(along ? 2.4 : 1.1, 2, along ? 1.1 : 2.4, x, top * 0.5, z, made.screen);
      made.box(along ? 2.7 : 1.4, 0.3, along ? 1.4 : 2.7, x, top * 0.5 + 2, z, made.trim);
      made.box(along ? 2.7 : 1.4, 0.3, along ? 1.4 : 2.7, x, top * 0.5 - 0.3, z, made.trim);
    }
  }
  made.flag(0, top + r * 2, 0, 6, 5.4, 2.6);
  return made.done();
}

/** The rings that stand round a castle of a level: those that it had a level before, or those that this level adds. */
function ringGeometry(surfaces: Surfaces, world: World, level: number, added: boolean, look: Look, banner: number): BufferGeometry {
  const made = new Masonry(surfaces, look, banner);
  const before = level > 1 ? levelRecord(world, level - 1) : { rings: 0, walls: 0 };
  for (const [i, { ring, walled }] of ringsOf(world, level).entries()) {
    const { at, towerHeight, wallHeight } = ring;
    if (i >= before.rings === added) {
      for (const s of [-1, 1]) {
        for (const u of [-1, 1]) {
          made.tower(2.6, towerHeight, s * at, u * at, ring.towerArchers === 0);
          made.cloth(s * (at + 2.5), towerHeight * 0.28, u * at, 1.5, towerHeight * 0.4, s * Math.PI / 2);
        }
      }
    }
    if (walled && i >= before.walls === added) for (const side of SIDES) made.wall(at, wallHeight, side, true);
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
  readonly #surfaces: Surfaces;
  readonly #material: MeshLambertMaterial;
  readonly #keep: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #rings: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #added: Mesh<BufferGeometry, MeshLambertMaterial>;
  #level = 0;
  #tall = 1;

  constructor(surfaces: Surfaces) {
    this.#surfaces = surfaces;
    this.#material = surfaces.material({ emissive: 0xffe6c0, emissiveIntensity: 0 });
    [this.#keep, this.#rings, this.#added] = [this.#mesh(), this.#mesh(), this.#mesh()];
    this.object.name = 'castle';
  }

  #mesh(): Mesh<BufferGeometry, MeshLambertMaterial> {
    const mesh = new Mesh(new BufferGeometry(), this.#material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.object.add(mesh);
    return mesh;
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const { world } = ctx;
    const castle = world.get(e, Castle);
    if (castle === undefined) return;
    if (castle.level !== this.#level) {
      const { level } = castle, look = world.need(e, CastleLook), banner = colorOf(world, castle.owner), rules = castleRules(world);
      this.#level = level;
      this.#tall = rules.height + rules.heightPerLevel * (level - 1);
      this.#show(this.#keep, keepGeometry(this.#surfaces, world, level, this.#tall, look, banner));
      this.#show(this.#rings, ringGeometry(this.#surfaces, world, level, false, look, banner));
      this.#show(this.#added, ringGeometry(this.#surfaces, world, level, true, look, banner));
    }
    this.#keep.scale.y = Math.max(0.02, castleHeight(world, castle) / this.#tall);
    this.#added.scale.y = Math.max(0.02, risen(world, castle));
    // Soot darkens it as its health goes, and it pales for a moment at each hit.
    const well = castle.health / levelRecord(world, castle.level).health, since = frame.tick + frame.alpha - castle.hurtAt;
    this.#material.color.setScalar(0.5 + 0.5 * Math.min(1, well * 1.25));
    this.#material.emissiveIntensity = since >= 0 && since < FLASH ? 0.3 * (1 - since / FLASH) : 0;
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

export const castleView = (surfaces: Surfaces): ViewType => ({ name: 'castle', needs: [CastleLook, Castle], create: () => new CastleView(surfaces) });
