// Draws undead soldiers: bones in rags with a burning bow, and a banner in the colour of the wizard they fight for. The Drowned carry none.

import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, MeshLambertMaterial, Object3D } from 'three';
import { type DataOf } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Creature } from '../sim/harm.ts';
import { SoldierLook } from '../sim/looks.ts';
import { NOBODY } from '../sim/mana.ts';
import { Soldier } from '../sim/undead.ts';
import { colorOf, merged, painted, Shared } from './owned.ts';

/** One soldier, drawn a little larger than it is hit, so that it shows from the air. Its middle is at 0. */
function figure({ bone, rags, glow }: DataOf<typeof SoldierLook.schema>, banner: number | undefined): BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): BufferGeometry => painted(new BoxGeometry(w, h, d).translate(x, y, z), color);
  return merged([
    box(0.2, 1.15, 0.22, 0.24, -0.82, 0, bone), box(0.2, 1.15, 0.22, -0.24, -0.82, 0, bone),
    painted(new ConeGeometry(0.62, 0.9, 6).translate(0, -0.25, 0), rags),
    box(0.16, 0.9, 0.16, 0, 0.3, 0, bone),
    ...[0.1, 0.35, 0.6].map((y) => box(0.85, 0.12, 0.45, 0, y, 0, bone)),
    painted(new IcosahedronGeometry(0.4, 0).translate(0, 1.08, 0.05), bone),
    box(0.12, 0.12, 0.1, 0.15, 1.12, 0.4, glow), box(0.12, 0.12, 0.1, -0.15, 1.12, 0.4, glow),
    // An arm held out to the bow, one drawn back, and the fire of the next arrow.
    box(0.14, 0.14, 1, 0.45, 0.6, 0.5, bone), box(0.14, 0.14, 0.7, -0.45, 0.6, -0.1, bone),
    painted(new CylinderGeometry(0.06, 0.06, 1, 4).rotateX(0.5).translate(0.45, 1.05, 0.85), rags),
    painted(new CylinderGeometry(0.06, 0.06, 1, 4).rotateX(-0.5).translate(0.45, 0.15, 0.85), rags),
    painted(new IcosahedronGeometry(0.2, 0).translate(0.45, 0.6, 1.15), glow),
    ...(banner === undefined ? [] : [
      painted(new CylinderGeometry(0.07, 0.07, 2.6, 4).translate(0, 1.3, -0.4), rags),
      box(1.3, 0.9, 0.1, 0.7, 2.15, -0.4, banner),
    ]),
  ]).scale(1.2, 1.2, 1.2).translate(0, 0.28, 0);
}

class SoldierView implements View {
  readonly object = new Object3D();
  readonly #figure = new Object3D();
  readonly #shared = new Shared();

  constructor() {
    this.object.name = 'soldier';
    this.object.add(this.#figure);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const { world } = ctx, soldier = world.get(e, Soldier);
    if (soldier === undefined) return;
    const look = world.need(e, SoldierLook), banner = soldier.owner === NOBODY ? undefined : colorOf(world, soldier.owner);
    this.#shared.use(ctx, this.#figure, `soldier ${look.bone} ${banner}`, () => ({
      geometry: figure(look, banner), material: new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: look.bone, emissiveIntensity: 0.07 }),
    }));
    // It lurches from foot to foot as it walks.
    const { x, z } = world.need(e, Creature).velocity, step = x === 0 && z === 0 ? 0 : 1, swing = (frame.tick + frame.alpha) * frame.dt * 6 + e;
    this.#figure.rotation.z = Math.sin(swing) * 0.14 * step;
    this.#figure.position.y = Math.abs(Math.cos(swing)) * 0.18 * step;
  }

  dispose(): void {
    this.#shared.release();
  }
}

export const soldierView: ViewType = { name: 'soldier', needs: [SoldierLook, Soldier], create: () => new SoldierView() };
