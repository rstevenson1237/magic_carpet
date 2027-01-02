// Draws the models that src/models/ makes: creatures, soldiers, shots and storms, each in the state that fits what it does. It only reads the
// game. A model whose parts bend, such as a worm, is a mesh of its own. All others of one kind share one drawing for each of their bones, so that
// a swarm costs no more than one of it.

import {
  Bone as SceneBone, BufferAttribute, BufferGeometry, Color, Matrix4, MeshLambertMaterial, MeshStandardMaterial, Object3D, Quaternion, Skeleton,
  SkinnedMesh, Sphere, Uint16BufferAttribute, Vector3, type Material,
} from 'three';
import { Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { type Content } from 'display-engine/content';
import { assetSources } from 'display-engine/makers';
import { type Clip, type MadeModel, type ModelPart } from 'display-engine/contracts/model';
import { type BatchSlot, type Engine, type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { models } from '../model.ts';
import { Creature, Hurt, Struck } from '../sim/harm.ts';
import { Figure } from '../sim/looks.ts';
import { NOBODY } from '../sim/mana.ts';
import { drained, Mirage } from '../sim/mirage.ts';
import { Shot } from '../sim/shots.ts';
import { Soldier } from '../sim/undead.ts';
import { Bolt } from '../sim/bolts.ts';
import { colorOf } from './owned.ts';

/** Seconds that one pose takes to become the next. */
const BLEND = 0.12;
/** The surface that takes the colour of the wizard whom a thing fights for. It is left out when that is nobody. */
const BANNER = 'banner';
/** Metres from the camera beyond which a thing keeps its pose: it is too small to see it move. */
const STILL = 260;

/** What is drawn at once: the triangles of one surface, and in a shared drawing of one bone. */
interface Piece { bone: number; surface: string; geometry: BufferGeometry; material: Material }
interface Mould { made: MadeModel; bends: boolean; pieces: Piece[]; radius: number }

/** The game's models, each made once, when it is first drawn. */
export class Moulds {
  readonly #moulds = new Map<string, Mould>();
  #content: Content | undefined;

  get(content: Content, id: string): Mould {
    // After a change to the content, while the game is being made, all are made again. The old ones go with the page.
    if (this.#content !== content) { this.#content = content; this.#moulds.clear(); }
    let mould = this.#moulds.get(id);
    if (mould === undefined) this.#moulds.set(id, mould = mouldOf(content, id));
    return mould;
  }

  dispose(): void {
    for (const { pieces } of this.#moulds.values()) for (const p of pieces) { p.geometry.dispose(); p.material.dispose(); }
    this.#moulds.clear();
  }
}

function mouldOf(content: Content, id: string): Mould {
  const source = assetSources(models, content).find((s) => s.id === id);
  if (source === undefined) throw new Error(`no maker makes the model "${id}"`);
  const made = source.maker.make(source.data, source.look) as MadeModel, bones = made.bones ?? [], boneAt = new Map(bones.map((b, i) => [b.name, i]));
  const bends = made.parts.some((p) => p.skin !== undefined), groups = new Map<string, { bone: number; surface: string; parts: ModelPart[] }>();
  for (const part of made.parts) {
    const surface = part.surface ?? '', bone = bends || part.bone === undefined ? -1 : boneAt.get(part.bone)!, key = `${bone} ${surface}`;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { bone, surface, parts: [part] });
    else group.parts.push(part);
  }
  const materials = new Map<string, Material>();
  const pieces = [...groups.values()].map(({ bone, surface, parts }): Piece => {
    let material = materials.get(surface);
    if (material === undefined) materials.set(surface, material = materialOf(made, surface));
    return { bone, surface, geometry: geometryOf(parts, bone < 0 ? [0, 0, 0] : bones[bone]!.at, bends ? boneAt : undefined), material };
  });
  let radius = 0;
  for (const p of made.parts) for (let i = 0; i < p.positions.length; i += 3) radius = Math.max(radius, Math.hypot(p.positions[i]!, p.positions[i + 1]!, p.positions[i + 2]!));
  return { made, bends, pieces, radius };
}

function materialOf(made: MadeModel, surface: string): Material {
  const { rough = 1, metal = 0, glow, bothSides = false } = made.surfaces?.[surface] ?? {}, side = bothSides ? 2 as const : 0 as const;
  const emissive = glow === undefined ? {} : { emissive: new Color(glow) };
  return rough === 1 && metal === 0 ? new MeshLambertMaterial({ vertexColors: true, side, ...emissive })
    : new MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side, ...emissive });
}

/** The triangles of some parts, with the corners of each its own, measured from `from`. With `boneAt` each corner says which bones it follows. */
function geometryOf(parts: readonly ModelPart[], from: readonly [number, number, number], boneAt: ReadonlyMap<string, number> | undefined): BufferGeometry {
  const count = parts.reduce((n, p) => n + p.triangles.length, 0);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3);
  const index = boneAt === undefined ? undefined : new Uint16Array(count * 4), weight = boneAt === undefined ? undefined : new Float32Array(count * 4);
  const c = new Color(), a = new Vector3(), b = new Vector3(), n = new Vector3();
  let at = 0;
  for (const p of parts) {
    for (let t = 0; t < p.triangles.length; t += 3) {
      const [i, j, k] = [p.triangles[t]! * 3, p.triangles[t + 1]! * 3, p.triangles[t + 2]! * 3], xyz = p.positions;
      a.set(xyz[j]! - xyz[i]!, xyz[j + 1]! - xyz[i + 1]!, xyz[j + 2]! - xyz[i + 2]!);
      b.set(xyz[k]! - xyz[i]!, xyz[k + 1]! - xyz[i + 1]!, xyz[k + 2]! - xyz[i + 2]!);
      n.crossVectors(a, b).normalize();
      for (let corner = 0; corner < 3; corner++, at++) {
        const v = p.triangles[t + corner]!;
        for (let x = 0; x < 3; x++) position[at * 3 + x] = xyz[v * 3 + x]! - from[x]!;
        if (p.normals === undefined) n.toArray(normal, at * 3);
        else for (let x = 0; x < 3; x++) normal[at * 3 + x] = p.normals[v * 3 + x]!;
        c.setHex(typeof p.color === 'number' ? p.color : p.color[v]!).toArray(color, at * 3);
        if (index === undefined || weight === undefined) continue;
        if (p.skin === undefined) {
          index[at * 4] = boneAt!.get(p.bone!)!;
          weight[at * 4] = 1;
          continue;
        }
        const wide = p.skin.bones.length;
        let used = 0;
        for (let s = 0; s < wide && used < 4; s++) {
          const share = p.skin.weights[v * wide + s]!;
          if (share <= 0) continue;
          index[at * 4 + used] = boneAt!.get(p.skin.bones[s]!)!;
          weight[at * 4 + used++] = share;
        }
      }
    }
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setAttribute('normal', new BufferAttribute(normal, 3)).setAttribute('color', new BufferAttribute(color, 3));
  if (index !== undefined && weight !== undefined) g.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4)).setAttribute('skinWeight', new BufferAttribute(weight, 4));
  return g;
}

/** Sets a model's joints to a moment of a clip. */
export class Poser {
  readonly #rest: Vector3[];
  readonly #at: Map<string, number>;
  readonly #from: { turn: Quaternion; move: Vector3 }[];
  readonly #a = new Quaternion();
  readonly #b = new Quaternion();

  constructor(readonly joints: readonly Object3D[], readonly made: MadeModel) {
    const bones = made.bones ?? [];
    this.#at = new Map(bones.map((b, i) => [b.name, i]));
    this.#rest = bones.map((b) => {
      const up = b.parent === undefined ? [0, 0, 0] as const : bones[this.#at.get(b.parent)!]!.at;
      return new Vector3(b.at[0] - up[0], b.at[1] - up[1], b.at[2] - up[2]);
    });
    this.#from = bones.map((_, i) => ({ turn: new Quaternion(), move: this.#rest[i]!.clone() }));
  }

  /** Remembers the pose that it holds, for the next one to begin from. */
  hold(): void {
    this.joints.forEach((j, i) => { this.#from[i]!.turn.copy(j.quaternion); this.#from[i]!.move.copy(j.position); });
  }

  /** `share` is how much of the clip's pose shows, from 0 to 1, over the one that was held. */
  pose(clip: Clip, time: number, share: number): void {
    this.joints.forEach((j, i) => { j.quaternion.identity(); j.position.copy(this.#rest[i]!); });
    for (const { bone, what, times, values } of clip.tracks) {
      const j = this.joints[this.#at.get(bone)!]!, last = times.length - 1;
      let k = 0;
      while (k < last - 1 && times[k + 1]! <= time) k++;
      const next = Math.min(last, k + 1), t = next === k ? 0 : Math.max(0, Math.min(1, (time - times[k]!) / (times[next]! - times[k]!)));
      if (what === 'turn') {
        this.#a.set(values[k * 4]!, values[k * 4 + 1]!, values[k * 4 + 2]!, values[k * 4 + 3]!);
        j.quaternion.copy(this.#a.slerp(this.#b.set(values[next * 4]!, values[next * 4 + 1]!, values[next * 4 + 2]!, values[next * 4 + 3]!), t));
      } else {
        const go = (n: number): number => values[k * 3 + n]! + (values[next * 3 + n]! - values[k * 3 + n]!) * t;
        j.position.set(j.position.x + go(0), j.position.y + go(1), j.position.z + go(2));
      }
    }
    if (share >= 1) return;
    this.joints.forEach((j, i) => {
      j.quaternion.slerpQuaternions(this.#from[i]!.turn, this.#a.copy(j.quaternion), share);
      j.position.lerpVectors(this.#from[i]!.move, j.position.clone(), share);
    });
  }
}

/** What a thing last did that shows, and when. */
type Did = Map<Entity, { state: 'attack' | 'hurt'; tick: number }>;

/** The state that a thing is in when it neither strikes nor is hurt. */
function stateOf(world: World, e: Entity, clips: Readonly<Record<string, Clip>>, moves: boolean): string {
  if ('drain' in clips && world.has(e, Mirage) && drained(world, e) !== 0) return 'drain';
  return 'walk' in clips && moves ? 'walk' : 'idle';
}

class ModelView implements View {
  readonly object = new Object3D();
  readonly #body = new Object3D();
  readonly #joints: Object3D[];
  readonly #poser: Poser;
  readonly #mould: Mould;
  readonly #look: DataOf<typeof Figure.schema>;
  readonly #did: Did;
  readonly #own: SkinnedMesh[] = [];
  #slots: BatchSlot[] = [];
  #banners: BatchSlot[] = [];
  #banner = -2;
  #since = 0;
  #shown = '';
  /** Where it last was, and the last tick in which it was somewhere else. */
  readonly #was = new Vector3();
  #moved = -100;

  constructor(ctx: ViewContext, e: Entity, moulds: Moulds, did: Did) {
    this.#look = ctx.world.need(e, Figure);
    this.#did = did;
    const mould = this.#mould = moulds.get(ctx.content, this.#look.model), bones = mould.made.bones ?? [];
    this.object.name = `figure ${this.#look.model}`;
    this.object.add(this.#body);
    const names = new Map(bones.map((b, i) => [b.name, i]));
    this.#joints = bones.map(() => (mould.bends ? new SceneBone() : new Object3D()));
    bones.forEach((b, i) => (b.parent === undefined ? this.#body : this.#joints[names.get(b.parent)!]!).add(this.#joints[i]!));
    this.#poser = new Poser(this.#joints, mould.made);
    this.#body.position.y = -this.#look.drop;
    if (mould.bends) {
      const skeleton = new Skeleton(this.#joints as SceneBone[], bones.map((b) => new Matrix4().makeTranslation(-b.at[0], -b.at[1], -b.at[2])));
      for (const { geometry, material } of mould.pieces) {
        const mesh = new SkinnedMesh(geometry, material);
        mesh.bind(skeleton, new Matrix4());
        // Wide enough for every pose, so that it needn't be measured again.
        mesh.boundingSphere = new Sphere(new Vector3(), mould.radius * 1.3);
        mesh.castShadow = this.#look.shadow;
        mesh.receiveShadow = true;
        this.#own.push(mesh);
        this.#body.add(mesh);
      }
    } else {
      this.#slots = mould.pieces.filter((p) => p.surface !== BANNER).map((p) => this.#place(ctx, p, p.material));
    }
  }

  #place(ctx: ViewContext, { bone, geometry }: Piece, material: Material): BatchSlot {
    return ctx.batches.slot(bone < 0 ? this.#body : this.#joints[bone]!, geometry, material, { castShadow: this.#look.shadow });
  }

  update(ctx: ViewContext, e: Entity, frame: FrameInfo): void {
    const { world } = ctx, place = world.get(e, Transform);
    if (place === undefined) return;
    const now = (frame.tick + frame.alpha) * frame.dt;
    this.#carry(ctx, e);
    if (this.#look.aims) this.#aim(world, e, now);
    const clips = this.#mould.made.clips;
    if (clips === undefined) return;
    if (place.position.distanceToSquared(this.#was) > 1e-4) { this.#moved = frame.tick; this.#was.copy(place.position); }
    const did = this.#did.get(e);
    let state = stateOf(world, e, clips, frame.tick - this.#moved < 4), from = 0, key = state;
    if (did !== undefined) {
      const clip = clips[did.state], begun = did.tick * frame.dt - (did.state === 'attack' ? this.#look.strikeAt : 0);
      if (clip !== undefined && now - begun < clip.duration) { state = did.state; from = begun; key = `${state} ${did.tick}`; }
      else this.#did.delete(e);
    }
    const clip = clips[state]!, first = this.#shown === '';
    if (key !== this.#shown) {
      this.#poser.hold();
      this.#shown = key;
      this.#since = now;
    }
    if (!first && place.position.distanceToSquared(frame.camera.position) > STILL * STILL) return;
    // Each of a crowd keeps its own time.
    const time = clip.loop ? (now + e * 0.37) % clip.duration : now - from;
    this.#poser.pose(clip, time, first ? 1 : (now - this.#since) / BLEND);
  }

  /** Gives it the banner of the wizard whom it fights for. */
  #carry(ctx: ViewContext, e: Entity): void {
    const pieces = this.#mould.bends ? [] : this.#mould.pieces.filter((p) => p.surface === BANNER);
    if (pieces.length === 0) return;
    const owner = ctx.world.get(e, Soldier)?.owner ?? NOBODY, color = owner === NOBODY ? -1 : colorOf(ctx.world, owner);
    if (color === this.#banner) return;
    this.#banner = color;
    this.#drop();
    if (color < 0) return;
    this.#banners = pieces.map((p) => this.#place(ctx, p, bannerOf(color)));
  }

  #drop(): void {
    for (const s of this.#banners) s.release();
    this.#banners = [];
  }

  /** Points it the way that it flies, and turns it about that. */
  #aim(world: World, e: Entity, now: number): void {
    const v = world.get(e, Shot)?.velocity ?? world.get(e, Bolt)?.velocity;
    if (v !== undefined && v.x * v.x + v.y * v.y + v.z * v.z > 0) this.object.quaternion.setFromUnitVectors(FORWARD, TO.set(v.x, v.y, v.z).normalize());
    if (this.#look.spins === 0) return;
    // It turns about its middle, which is `drop` above its foot.
    this.object.quaternion.multiply(SPIN.setFromAxisAngle(FORWARD, now * this.#look.spins * Math.PI * 2));
  }

  dispose(): void {
    for (const s of this.#slots) s.release();
    this.#drop();
    this.#own[0]?.skeleton.dispose();
  }
}
const FORWARD = new Vector3(0, 0, 1), TO = new Vector3(), SPIN = new Quaternion();

/** The cloth of a banner in a wizard's colour. There are as many as there are wizards, and they are kept. */
const banners = new Map<number, Material>();
function bannerOf(color: number): Material {
  let material = banners.get(color);
  if (material === undefined) banners.set(color, material = new MeshLambertMaterial({ color, side: 2, emissive: color, emissiveIntensity: 0.15 }));
  return material;
}

/** The view of every `figure`, and what it needs to hear of the game. */
export function modelViews(): { view: ViewType; listen(engine: Engine): () => void; startAfresh(): void; dispose(): void } {
  const moulds = new Moulds(), did: Did = new Map();
  return {
    view: { name: 'figure', needs: [Figure], create: (ctx, e) => new ModelView(ctx, e, moulds, did) },
    listen(engine) {
      const shows = (e: Entity): boolean => engine.world.has(e, Figure);
      const stops = [
        engine.sim.on(Struck, ({ by }) => {
          const last = did.get(by);
          // A breath of several shots is one attack.
          if (shows(by) && !(last?.state === 'attack' && engine.world.tick - last.tick < 15)) did.set(by, { state: 'attack', tick: engine.world.tick });
        }),
        engine.sim.on(Hurt, ({ target, amount }) => {
          if (amount > 0 && shows(target) && engine.world.has(target, Creature) && !did.has(target)) did.set(target, { state: 'hurt', tick: engine.world.tick });
        }),
      ];
      return () => { for (const stop of stops) stop(); };
    },
    startAfresh() { did.clear(); },
    dispose() {
      moulds.dispose();
      for (const m of banners.values()) m.dispose();
      banners.clear();
    },
  };
}
