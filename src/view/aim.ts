// Shows what each hand would do: an outline on the land, where the player looks. It follows the mouse at once, even when a delay
// makes the carpet and its spells wait.

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D, type Vector3 } from 'three';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Carpet } from '../sim/flight.ts';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { aimAt, Hands, LandToolKind, strokeOf, type LandTool } from '../sim/shaping.ts';

/** Where the player looks now, in the same angles as the `fly` command. */
export interface Look { yaw: number; pitch: number }

/** Points round an outline. */
const POINTS = 96;
/** Metres: the outline's width, and its height above the ground. */
const WIDTH = 0.3, RAISED = 0.4;

class Outline {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly #points: BufferAttribute;

  constructor() {
    this.#points = new BufferAttribute(new Float32Array(POINTS * 2 * 3), 3).setUsage(DynamicDrawUsage);
    const index: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      const a = i * 2, b = ((i + 1) % POINTS) * 2;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.#points);
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ transparent: true, depthWrite: false, side: 2, fog: false }));
    this.mesh.name = 'aim';
    this.mesh.frustumCulled = false;
  }

  show(land: LandGrid, tool: LandTool, at: { x: number; z: number }, yaw: number, ready: boolean): void {
    const s = strokeOf(tool, at, yaw);
    // Half way down the slope of the change, which is where its edge looks to be.
    const radius = (s.radius * (1 + s.flat)) / 2;
    const heading = Math.atan2(s.bx - s.ax, s.bz - s.az);
    const straight = Math.hypot(s.bx - s.ax, s.bz - s.az), round = Math.PI * radius;
    for (let i = 0; i < POINTS; i++) {
      // Round the outline by distance: up one side, round the far end, back down the other side and round the near end.
      let d = (i / POINTS) * 2 * (straight + round);
      const back = d >= straight + round;
      if (back) d -= straight + round;
      const from = back ? [s.bx, s.bz] as const : [s.ax, s.az] as const;
      const way = back ? heading + Math.PI : heading;
      const along = Math.min(d, straight);
      const turned = way + Math.PI / 2 - Math.max(0, d - straight) / radius;
      const mx = from[0] + Math.sin(way) * along, mz = from[1] + Math.cos(way) * along;
      for (let k = 0; k < 2; k++) {
        const r = radius - k * WIDTH;
        const x = mx + Math.sin(turned) * r, z = mz + Math.cos(turned) * r;
        this.#points.setXYZ(i * 2 + k, x, land.surfaceAt(x, z) + RAISED, z);
      }
    }
    this.#points.needsUpdate = true;
    this.mesh.material.color.setHex(tool.color);
    this.mesh.material.opacity = ready ? 0.9 : 0.35;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

class AimView implements View {
  readonly #left = new Outline();
  readonly #right = new Outline();
  readonly #look: () => Look;
  readonly #rootOf: (e: number) => Object3D | undefined;

  constructor(ctx: ViewContext, look: () => Look, rootOf: (e: number) => Object3D | undefined) {
    this.#look = look;
    this.#rootOf = rootOf;
    ctx.scene.add(this.#left.mesh, this.#right.mesh);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const land = ctx.world.resource(LandRef).grid;
    const from: Vector3 | undefined = this.#rootOf(e)?.position;
    const carpet = ctx.world.get(e, Carpet), hands = ctx.world.need(e, Hands);
    const { yaw, pitch } = this.#look();
    for (const [outline, id, ready] of [
      [this.#left, hands.left, hands.leftReady], [this.#right, hands.right, hands.rightReady],
    ] as const) {
      outline.mesh.visible = false;
      if (land === undefined || from === undefined || carpet === undefined || !ctx.content.has(LandToolKind, id)) continue;
      const tool = ctx.content.get(LandToolKind, id);
      outline.show(land, tool, aimAt(land, from, carpet.eye, yaw, pitch, tool.range), yaw, frame.tick >= ready);
    }
  }

  dispose(): void {
    for (const outline of [this.#left, this.#right]) {
      outline.mesh.removeFromParent();
      outline.dispose();
    }
  }
}

export const aimView = (look: () => Look, rootOf: (e: number) => Object3D | undefined): ViewType => ({
  name: 'aim', needs: [Hands], create: (ctx) => new AimView(ctx, look, rootOf),
});
