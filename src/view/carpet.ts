// Draws a carpet that ripples as it flies, and its wizard. Plain shapes: the art comes in phase 8.

import {
  BufferAttribute, Color, ConeGeometry, DoubleSide, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SphereGeometry,
} from 'three';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Carpet } from '../sim/flight.ts';
import { CarpetLook } from '../sim/looks.ts';
import { Body, isMirrored, isUnseen, Wizard } from '../sim/wizard.ts';

const ACROSS = 8, ALONG = 14;

class CarpetView implements View {
  readonly object = new Object3D();
  readonly #figure = new Object3D();
  readonly #cloth: Mesh<PlaneGeometry, MeshLambertMaterial>;
  readonly #parts: Mesh<ConeGeometry | SphereGeometry, MeshLambertMaterial>[];
  readonly #rest: Float32Array;
  readonly #ripple: number;
  readonly #length: number;
  readonly #hideFigure: () => boolean;
  /** The ward: a pale ball round the wizard while it holds. */
  readonly #ward = new Mesh(new SphereGeometry(3.2, 18, 12), new MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.22, depthWrite: false }));

  /** The mirror: a bright shell with hard edges, while it turns shots back. */
  readonly #mirror = new Mesh(new SphereGeometry(2.9, 9, 6),
    new MeshLambertMaterial({ color: 0xffffff, emissive: 0xa8c8ff, emissiveIntensity: 0.7, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }));
  readonly #viewer: () => number;
  #faint = false;

  constructor(ctx: ViewContext, e: number, hideFigure: () => boolean, viewer: () => number) {
    this.#hideFigure = hideFigure;
    this.#viewer = viewer;
    const look = ctx.world.need(e, CarpetLook);
    this.#ripple = look.ripple;
    this.#length = look.length;
    const sheet = new PlaneGeometry(look.width, look.length, ACROSS, ALONG).rotateX(-Math.PI / 2);
    const colors = new Float32Array((ACROSS + 1) * (ALONG + 1) * 3);
    const cloth = new Color(look.cloth), trim = new Color(look.trim);
    for (let z = 0; z <= ALONG; z++) {
      for (let x = 0; x <= ACROSS; x++) {
        const border = Math.min(x, z, ACROSS - x, ALONG - z);
        const middle = Math.abs(x - ACROSS / 2) + Math.abs(z - ALONG / 2);
        (border === 0 || border === 2 || middle === 3 ? trim : cloth).toArray(colors, (z * (ACROSS + 1) + x) * 3);
      }
    }
    sheet.setAttribute('color', new BufferAttribute(colors, 3));
    this.#cloth = new Mesh(sheet, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
    this.#rest = (sheet.getAttribute('position').array as Float32Array).slice();
    const part = (geometry: ConeGeometry | SphereGeometry, color: number, y: number): Mesh<ConeGeometry | SphereGeometry, MeshLambertMaterial> => {
      const mesh = new Mesh(geometry, new MeshLambertMaterial({ color, flatShading: true }));
      mesh.position.y = y;
      this.#figure.add(mesh);
      return mesh;
    };
    this.#parts = [
      part(new ConeGeometry(0.62, 1.3, 7), look.robe, 0.75),
      part(new SphereGeometry(0.27, 8, 6), 0xc99a74, 1.5),
      part(new SphereGeometry(0.33, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), look.trim, 1.58),
    ];
    this.object.name = 'carpet';
    this.object.add(this.#cloth, this.#figure);
    this.object.traverse((o) => { o.castShadow = true; });
    this.#ward.position.y = 0.8;
    this.#ward.visible = false;
    this.object.add(this.#ward);
    this.#mirror.position.y = 0.8;
    this.#mirror.visible = false;
    this.object.add(this.#mirror);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const carpet = ctx.world.get(e, Carpet);
    const fast = carpet === undefined ? 0 : Math.min(1, Math.hypot(carpet.velocity.x, carpet.velocity.z) / carpet.speed);
    const time = (frame.tick + frame.alpha) * frame.dt;
    const position = this.#cloth.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const x = this.#rest[i * 3]!, z = this.#rest[i * 3 + 2]!;
      // Calm where the wizard sits, and loosest at the back.
      const loose = 0.35 + 0.65 * Math.min(1, Math.abs(z) / (this.#length / 2)) * (z < 0 ? 1.3 : 0.8);
      position.setY(i, Math.sin(z * 2.4 + time * (4 + fast * 7) + x * 0.6) * this.#ripple * loose * (0.5 + fast * 0.5));
    }
    position.needsUpdate = true;
    this.#cloth.geometry.computeVertexNormals();
    this.#figure.visible = !this.#hideFigure();
    this.#ward.visible = frame.tick < (ctx.world.get(e, Body)?.wardUntil ?? 0);
    this.#mirror.visible = isMirrored(ctx.world, e);
    this.#mirror.rotation.y = time * 3;
    this.#cloak(ctx, e, frame.tick);
  }

  /** A cloaked wizard is gone from others' sight, and faint in their own. `happenings` draws the shimmer that gives them away up close. */
  #cloak(ctx: ViewContext, e: number, tick: number): void {
    const cloaked = tick < (ctx.world.get(e, Body)?.cloakUntil ?? 0);
    this.object.visible = !cloaked || !ctx.world.has(e, Wizard) || !isUnseen(ctx.world, e, this.#viewer());
    if (cloaked === this.#faint) return;
    this.#faint = cloaked;
    for (const { material } of [this.#cloth, ...this.#parts]) {
      material.transparent = cloaked;
      material.opacity = cloaked ? 0.35 : 1;
      material.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of [this.#cloth, this.#ward, this.#mirror, ...this.#parts]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** The carpet's view. `inEyes` says whether the camera is in the wizard's own eyes, when the wizard is not drawn, and `viewer` who looks. */
export const carpetView = (inEyes: (e: number) => boolean, viewer: () => number): ViewType => ({
  name: 'carpet', needs: [CarpetLook], create: (ctx, e) => new CarpetView(ctx, e, () => inEyes(e), viewer),
});
