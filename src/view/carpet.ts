// Draws a carpet and its wizard. The carpet is cloth that the wind moves (cloth.ts): it flutters from front to back as it speeds up, lags behind in a turn and
// lies nearly still when it hovers. The rules see none of this.

import {
  BoxGeometry, BufferAttribute, type BufferGeometry, ConeGeometry, CylinderGeometry, DataTexture, DoubleSide, LatheGeometry, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from 'three';
import { type DataOf } from 'display-engine/core';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Carpet } from '../sim/flight.ts';
import { CarpetLook, ClothKind } from '../sim/looks.ts';
import { Body, isMirrored, isUnseen, Wizard } from '../sim/wizard.ts';
import { Builder } from './build.ts';
import { Cloth } from './cloth.ts';
import { paintRug } from './patterns.ts';
import { type Surfaces } from './surfaces.ts';

type Look = DataOf<typeof CarpetLook.schema>;
/** Points across the carpet and along it, and the same for the scarf. */
const ACROSS = 9, ROWS = 17, SCARF_ROWS = 9;
/** Where the scarf is tied: the back of the turban. */
const KNOT = { x: 0, y: 1.5, z: -0.2 };
/** Metres a second squared that the cloth feels at most, however hard the carpet turns or stops, and the share of it that it feels. */
const JOLT = 34, FEELS = 0.55;
/** Seconds over which speed is smoothed: the rules move in ticks, and a frame falls between two. */
const EASE = 0.07;

/** A wizard who sits with crossed legs: robe, sash, beard and turban. */
function wizardGeometry(surfaces: Surfaces, look: Look): BufferGeometry {
  const made = new Builder(surfaces), robe = { color: look.robe, surface: 'cloth' }, trim = { color: look.trim, surface: 'cloth' }, skin = { color: look.skin }, linen = { color: look.turban, surface: 'cloth' };
  const line = (...points: [number, number][]): Vector2[] => points.map(([x, y]) => new Vector2(x, y));
  made.add(new SphereGeometry(0.5, 14, 8).scale(1.15, 0.36, 0.85).translate(0, 0.16, 0.12), robe);
  for (const s of [-1, 1]) {
    made.add(new SphereGeometry(0.2, 8, 6).scale(1.5, 0.75, 0.9).rotateY(s * 0.5).translate(s * 0.36, 0.16, 0.34), robe);
    // Arms, held a little out over the knees, with wide sleeves.
    made.add(new CylinderGeometry(0.1, 0.17, 0.5, 8).rotateX(-0.95).rotateZ(s * 0.35).translate(s * 0.36, 0.75, 0.18), robe);
    made.add(new CylinderGeometry(0.175, 0.18, 0.06, 8).rotateX(-0.95).rotateZ(s * 0.35).translate(s * 0.44, 0.62, 0.36), trim);
    made.ball(0.085, s * 0.46, 0.59, 0.42, skin);
    // Shoes with turned-up toes.
    made.add(new ConeGeometry(0.075, 0.3, 6).rotateX(1.25).rotateY(-s * 0.9).translate(s * 0.14, 0.15, 0.6), trim);
  }
  made.add(new LatheGeometry(line([0.4, 0.1], [0.36, 0.4], [0.27, 0.62], [0.33, 0.95], [0.27, 1.08], [0.11, 1.16], [0, 1.17]), 14).scale(1, 1, 0.8), robe);
  made.add(new CylinderGeometry(0.29, 0.31, 0.14, 14).scale(1, 1, 0.82).translate(0, 0.6, 0), trim);
  made.add(new BoxGeometry(0.07, 0.48, 0.03).rotateX(-0.06).translate(0, 0.86, 0.27), trim);
  made.ball(0.17, 0, 1.3, 0.02, skin);
  made.add(new ConeGeometry(0.11, 0.3, 7).rotateX(Math.PI - 0.25).translate(0, 1.14, 0.14), { color: look.beard });
  made.add(new ConeGeometry(0.03, 0.09, 4).rotateX(-0.3).translate(0, 1.3, 0.19), skin);
  // A turban wound in three turns, with a jewel and a feather.
  for (const [r, y, tilt, wears] of [[0.17, 1.4, 0.16, linen], [0.165, 1.47, -0.14, linen], [0.12, 1.54, 0.1, trim]] as const) {
    made.add(new TorusGeometry(r, 0.072, 7, 16).rotateX(Math.PI / 2 + tilt).rotateZ(tilt * 0.6).translate(0, y, 0), wears);
  }
  made.add(new SphereGeometry(0.15, 10, 7).translate(0, 1.5, 0), linen);
  made.ball(0.045, 0, 1.47, 0.24, { color: look.jewel });
  made.add(new ConeGeometry(0.045, 0.34, 5).scale(1, 1, 0.4).rotateX(-0.25).translate(0, 1.68, 0.18), { color: look.turban });
  return made.done();
}

function rugTexture(look: Look): DataTexture {
  const { width, height, data } = paintRug(look), t = new DataTexture(new Uint8Array(data.buffer), width, height);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** A sheet whose points follow a cloth. */
class Sheet {
  readonly mesh: Mesh<PlaneGeometry, MeshLambertMaterial>;
  readonly cloth: Cloth;

  constructor(cloth: Cloth, across: number, rows: number, material: MeshLambertMaterial) {
    this.cloth = cloth;
    const geometry = new PlaneGeometry(1, 1, across - 1, rows - 1);
    // A plane's rows run from the top of its picture down, and a cloth's from its back to its front.
    geometry.setAttribute('position', new BufferAttribute(cloth.points, 3));
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  move(seconds: number, air: Vector3, pull: Vector3): void {
    this.cloth.move(seconds, air, pull);
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

class CarpetView implements View {
  readonly object = new Object3D();
  readonly #figure: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly #rug: Sheet;
  readonly #scarf: Sheet;
  readonly #hideFigure: () => boolean;
  /** The ward: a pale ball round the wizard while it holds. */
  readonly #ward = new Mesh(new SphereGeometry(3.2, 18, 12), new MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.22, depthWrite: false }));

  /** The mirror: a bright shell with hard edges, while it turns shots back. */
  readonly #mirror = new Mesh(new SphereGeometry(2.9, 9, 6),
    new MeshLambertMaterial({ color: 0xffffff, emissive: 0xa8c8ff, emissiveIntensity: 0.7, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false }));
  readonly #viewer: () => number;
  #faint = false;
  #time = -1;
  /** The carpet's speed as drawn, and how fast that changes, in the world's directions. */
  readonly #speed = new Vector3();
  readonly #gain = new Vector3();

  constructor(surfaces: Surfaces, ctx: ViewContext, e: number, hideFigure: () => boolean, viewer: () => number) {
    this.#hideFigure = hideFigure;
    this.#viewer = viewer;
    const look = ctx.world.need(e, CarpetLook), { width, length, ripple } = look;
    const woven = ctx.content.get(ClothKind, 'carpet'), silk = ctx.content.get(ClothKind, 'scarf');
    // The front is turned up a little, and the magic that holds the carpet is strongest under the wizard.
    const rug = new Cloth({ ...woven, gusts: woven.gusts * (ripple / 0.16) }, ACROSS, ROWS, (u, v) => ({ x: (u - 0.5) * width, y: 0.16 * Math.max(0, (v - 0.72) / 0.28) ** 2, z: (v - 0.5) * length }), (u, v) => {
      const out = Math.hypot((u - 0.5) / 0.34, (v - 0.52) / 0.22);
      return out < 1 ? 1 : Math.max(0, v > 0.52 ? 1 - (out - 1) / 2 : 1 - (out - 1) / 1.1);
    });
    this.#rug = new Sheet(rug, ACROSS, ROWS, new MeshLambertMaterial({ map: rugTexture(look), side: DoubleSide, alphaTest: 0.5 }));
    const scarf = new Cloth(silk, 3, SCARF_ROWS, (u, v) => ({ x: KNOT.x + (u - 0.5) * 0.13, y: KNOT.y - (1 - v) * 0.5, z: KNOT.z - (1 - v) * 0.45 }), (_u, v) => (v === 1 ? 1 : 0));
    this.#scarf = new Sheet(scarf, 3, SCARF_ROWS, new MeshLambertMaterial({ color: look.trim, side: DoubleSide }));
    this.#figure = new Mesh(wizardGeometry(surfaces, look), surfaces.material());
    this.#figure.add(this.#scarf.mesh);
    this.object.name = 'carpet';
    this.object.add(this.#rug.mesh, this.#figure);
    this.object.traverse((o) => { o.castShadow = true; });
    this.#ward.position.y = this.#mirror.position.y = 0.8;
    this.#ward.visible = this.#mirror.visible = false;
    this.object.add(this.#ward, this.#mirror);
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const time = (frame.tick + frame.alpha) * frame.dt;
    this.#blow(ctx.world.get(e, Carpet)?.velocity, this.#time < 0 ? 0 : time - this.#time);
    this.#time = time;
    this.#figure.visible = !this.#hideFigure();
    this.#ward.visible = frame.tick < (ctx.world.get(e, Body)?.wardUntil ?? 0);
    this.#mirror.visible = isMirrored(ctx.world, e);
    this.#mirror.rotation.y = time * 3;
    this.#cloak(ctx, e, frame.tick);
  }

  /** Gives the cloth the wind that it flies into, and the pull of speeding up and turning. */
  #blow(velocity: { x: number; y: number; z: number } | undefined, seconds: number): void {
    if (seconds <= 0) return;
    const had = scratch.a.copy(this.#speed), share = 1 - Math.exp(-seconds / EASE);
    if (velocity !== undefined) this.#speed.lerp(velocity as Vector3, share);
    this.#gain.lerp(scratch.b.copy(this.#speed).sub(had).divideScalar(seconds), share).clampLength(0, JOLT);
    // From the world's directions to the carpet's own.
    const turn = this.object.parent === null ? scratch.q.identity() : scratch.q.copy(this.object.parent.quaternion).invert();
    const air = scratch.a.copy(this.#speed).negate().applyQuaternion(turn), pull = scratch.b.copy(this.#gain).multiplyScalar(-FEELS).applyQuaternion(turn);
    this.#rug.move(seconds, air, pull);
    this.#scarf.move(seconds, air, pull);
    // The wizard leans against it.
    this.#figure.rotation.set(Math.max(-0.2, Math.min(0.2, -pull.z * 0.012)), 0, Math.max(-0.2, Math.min(0.2, pull.x * 0.012)));
  }

  /** A cloaked wizard is gone from others' sight, and faint in their own. `happenings` draws the shimmer that gives them away up close. */
  #cloak(ctx: ViewContext, e: number, tick: number): void {
    const cloaked = tick < (ctx.world.get(e, Body)?.cloakUntil ?? 0);
    this.object.visible = !cloaked || !ctx.world.has(e, Wizard) || !isUnseen(ctx.world, e, this.#viewer());
    if (cloaked === this.#faint) return;
    this.#faint = cloaked;
    for (const { material } of [this.#rug.mesh, this.#scarf.mesh, this.#figure]) {
      material.transparent = cloaked;
      material.opacity = cloaked ? 0.35 : 1;
      material.alphaTest = cloaked || material.map === null ? 0 : 0.5;
      material.needsUpdate = true;
    }
  }

  dispose(): void {
    this.#rug.mesh.material.map?.dispose();
    for (const mesh of [this.#rug.mesh, this.#scarf.mesh, this.#figure, this.#ward, this.#mirror]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

const scratch = { a: new Vector3(), b: new Vector3(), q: new Quaternion() };

/** The carpet's view. `inEyes` says whether the camera is in the wizard's own eyes, when the wizard is not drawn, and `viewer` who looks. */
export const carpetView = (surfaces: Surfaces, inEyes: (e: number) => boolean, viewer: () => number): ViewType => ({
  name: 'carpet', needs: [CarpetLook], create: (ctx, e) => new CarpetView(surfaces, ctx, e, () => inEyes(e), viewer),
});
