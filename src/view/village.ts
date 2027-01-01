// Draws village houses: whitewashed rooms on a stone footing, some with a dome and some with a flat roof and a wind tower, and the flag of whoever
// has claimed each one.

import { BoxGeometry, type BufferGeometry, CylinderGeometry, Mesh, MeshLambertMaterial, Object3D } from 'three';
import { type DataOf } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { HouseLook } from '../sim/looks.ts';
import { NOBODY } from '../sim/mana.ts';
import { House } from '../sim/village.ts';
import { Builder, SIDES, type Wears } from './build.ts';
import { colorOf, Shared } from './owned.ts';
import { type Surfaces } from './surfaces.ts';

/** Metres that the footing reaches below the ground, for slopes and shallow water. */
const FOOT = 7;
/** How many different houses there are. */
const KINDS = 3;

function houseGeometry(surfaces: Surfaces, look: DataOf<typeof HouseLook.schema>, kind: number): BufferGeometry {
  const made = new Builder(surfaces), wall: Wears = { color: look.wall, surface: 'plaster' }, foot: Wears = { color: look.foot, surface: 'ashlar' };
  const roof: Wears = { color: look.roof, surface: 'roof' }, dark: Wears = { color: look.inside }, wood: Wears = { color: look.door, surface: 'planks' }, tile: Wears = { color: 0xffffff, surface: 'tile' };
  const base = 1.3, tall = 3.9, top = base + tall;
  made.box(7.4, base + FOOT, 7.4, 0, -FOOT, 0, foot);
  made.box(6.2, tall, 6.2, 0, base, 0, wall);
  made.box(6.5, 0.3, 6.5, 0, top - 0.5, 0, kind === 0 ? tile : wall);
  for (const s of [-1, 1]) {
    made.box(6.3, 0.55, 0.35, 0, top, s * 2.95, wall);
    made.box(0.35, 0.55, 6.3, s * 2.95, top, 0, wall);
    for (const u of [-1, 1]) made.merlon(0.8, 0.9, 0.5, s * 2.85, top + 0.3, u * 2.85, 'x', wall);
  }
  for (const side of SIDES) {
    const s = Math.sin(side), c = Math.cos(side), on = (k: number): [number, number] => [s * 3.1 + c * k, c * 3.1 - s * k];
    if (side === 0) {
      made.arch(1.5, 2.7, 0, base, 3.1, side, wood, kind === 1 ? wall : tile, 0.3);
      made.box(2.4, base * 0.5 + FOOT, 1.6, 0, -FOOT, 4.2, foot);
    }
    for (const k of side === 0 ? [-2.1, 2.1] : [-1.5, 1.5]) {
      const [x, z] = on(k);
      made.arch(0.7, 1.2, x, base + 1.5, z, side, kind === 2 && side !== 0 ? { color: 0xffffff, surface: 'screen' } : dark, wood, 0.12);
    }
  }
  // The ends of the roof beams, which stand out of the walls.
  for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) made.box(0.2, 0.2, 7, k * 1.25 + s * 0, top - 0.95, 0, wood);
  if (kind === 0) {
    made.post(2.3, 2.3, 0.7, 0, top, 0, wall);
    made.dome(2.3, 2.9, 0, top + 0.7, 0, roof, look.gold);
  } else if (kind === 1) {
    made.box(2, 3.3, 2, -1.7, top, -1.7, wall);
    made.box(2.3, 0.25, 2.3, -1.7, top + 3.3, -1.7, wood);
    for (const side of SIDES) for (const k of [-0.5, 0, 0.5]) made.arch(0.32, 1.5, -1.7 + Math.sin(side) + Math.cos(side) * k, top + 1.5, -1.7 + Math.cos(side) - Math.sin(side) * k, side, dark);
    // An awning on the roof, and jars under it.
    made.box(2.6, 0.1, 2.6, 1.4, top + 2, 1.2, { color: look.awning, surface: 'cloth' });
    for (const [x, z] of [[0.2, 0], [2.6, 0], [0.2, 2.4], [2.6, 2.4]] as const) made.post(0.07, 0.07, 2, x, top, z, wood, 5);
  } else {
    made.post(1.35, 1.35, 0.5, -1.4, top, -1.2, wall);
    made.dome(1.35, 1.8, -1.4, top + 0.5, -1.2, wall, look.gold, 12);
    made.post(1, 1, 0.5, 1.6, top, 1.4, wall);
    made.dome(1, 1.4, 1.6, top + 0.5, 1.4, wall, look.gold, 12);
  }
  return made.done();
}

class HouseView implements View {
  readonly object = new Object3D();
  readonly #surfaces: Surfaces;
  readonly #shared = new Shared();
  readonly #pole: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #flag: Mesh<BufferGeometry, MeshLambertMaterial>;

  constructor(surfaces: Surfaces, ctx: ViewContext, e: number) {
    this.#surfaces = surfaces;
    const look = ctx.world.need(e, HouseLook);
    this.#pole = new Mesh(new CylinderGeometry(0.1, 0.14, 8, 5).translate(0, look.height + 1, 0), new MeshLambertMaterial({ color: look.door }));
    this.#flag = new Mesh(new BoxGeometry(3.4, 1.9, 0.12, 8, 1, 1).translate(1.8, look.height + 4, 0), new MeshLambertMaterial());
    this.object.name = 'house';
    this.object.add(this.#pole, this.#flag);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const look = ctx.world.need(e, HouseLook), kind = e % KINDS, owner = ctx.world.get(e, House)?.owner ?? NOBODY;
    this.#shared.use(ctx, this.object, `house ${kind}`, () => ({ geometry: houseGeometry(this.#surfaces, look, kind), material: this.#surfaces.material() }));
    this.#flag.material.color.setHex(owner === NOBODY ? look.free : colorOf(ctx.world, owner));
    const at = this.#flag.geometry.getAttribute('position'), time = (frame.tick + frame.alpha) * frame.dt;
    for (let i = 0; i < at.count; i++) {
      const out = at.getX(i), side = this.#flag.geometry.getAttribute('normal').getZ(i) < 0 ? -0.06 : 0.06;
      at.setZ(i, side + Math.sin(time * 5 - out * 2 + e) * 0.12 * out);
    }
    at.needsUpdate = true;
  }

  dispose(): void {
    this.#shared.release();
    for (const mesh of [this.#pole, this.#flag]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

export const houseView = (surfaces: Surfaces): ViewType => ({ name: 'house', needs: [HouseLook, House], create: (ctx, e) => new HouseView(surfaces, ctx, e) });
