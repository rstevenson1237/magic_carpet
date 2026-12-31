// Draws standing stones: a ring of slabs with marks cut into them, and over a stone that teaches, a jar in its spell's colour. The marks
// glow while the stone has something for the player, and beat like a heart when something lies in wait.

import { BoxGeometry, type BufferGeometry, CylinderGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, SphereGeometry } from 'three';
import { type Entity } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { StoneLook } from '../sim/looks.ts';
import { Hands, SpellKind } from '../sim/spells.ts';
import { isUnvisited, Stone } from '../sim/stones.ts';
import { merged, painted } from './owned.ts';

const SLABS = 5, RING = 4.6;

/** One slab of the ring for each place, leaning a little. */
function slabs(make: (i: number) => BufferGeometry): BufferGeometry[] {
  return Array.from({ length: SLABS }, (_, i) => {
    const a = (i / SLABS) * Math.PI * 2;
    return make(i).rotateX(0.06).rotateY(a).translate(Math.sin(a) * RING, 0, Math.cos(a) * RING);
  });
}
const tall = (i: number): number => 6 + ((i * 7) % 5) * 0.8;

class StoneView implements View {
  readonly object = new Object3D();
  readonly #stones: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #marks: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly #jar: Mesh<BufferGeometry, MeshLambertMaterial> | undefined;
  readonly #viewer: () => Entity;

  constructor(ctx: ViewContext, e: Entity, viewer: () => Entity) {
    this.#viewer = viewer;
    const look = ctx.world.need(e, StoneLook), { gives, spell } = ctx.world.need(e, Stone);
    // They reach below the ground, so that they meet it on a slope.
    this.#stones = new Mesh(merged(slabs((i) => painted(new BoxGeometry(1.9, tall(i) + 3, 0.9).translate(0, tall(i) / 2 - 1.5, 0), look.stone))),
      new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.#marks = new Mesh(merged(slabs((i) => new BoxGeometry(0.35, tall(i) * 0.45, 1).translate(0, tall(i) * 0.55, 0))),
      new MeshBasicMaterial({ color: look.marks, transparent: true }));
    this.#stones.castShadow = true;
    this.object.name = 'stone';
    this.object.add(this.#stones, this.#marks);
    if (gives === 'spell') {
      const { color } = ctx.content.get(SpellKind, spell);
      this.#jar = new Mesh(merged([
        painted(new SphereGeometry(1.1, 10, 8), color),
        painted(new CylinderGeometry(0.45, 0.6, 0.8, 8).translate(0, 1.2, 0), color),
        painted(new CylinderGeometry(0.6, 0.6, 0.3, 8).translate(0, 1.7, 0), 0xf0dcb0),
      ]), new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: color, emissiveIntensity: 0.4 }));
      this.object.add(this.#jar);
    }
  }

  update(ctx: ViewContext, e: Entity, frame: FrameInfo): void {
    const { world } = ctx, viewer = this.#viewer();
    const left = world.has(viewer, Hands) && isUnvisited(world, e, viewer), time = (frame.tick + frame.alpha) * frame.dt;
    const beats = world.need(e, Stone).gives === 'ambush';
    this.#marks.material.opacity = !left ? 0.12 : beats ? 0.35 + 0.65 * Math.abs(Math.sin(time * 4)) : 0.9;
    if (this.#jar === undefined) return;
    this.#jar.visible = left;
    this.#jar.position.y = 5 + Math.sin(time * 1.6) * 0.4;
    this.#jar.rotation.y = time;
  }

  dispose(): void {
    for (const mesh of [this.#stones, this.#marks, this.#jar]) {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    }
  }
}

/** The view of standing stones. `viewer` is the wizard whose player looks. */
export const stoneView = (viewer: () => Entity): ViewType => ({
  name: 'stone', needs: [StoneLook, Stone], create: (ctx, e) => new StoneView(ctx, e, viewer),
});
