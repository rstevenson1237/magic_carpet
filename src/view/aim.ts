// Shows what each hand would do, where the player looks: an outline on the land for a spell that shapes it or builds on it, and a ring
// round what a bolt would turn to. It follows the mouse at once, even when a delay makes the carpet and its spells wait.

import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshBasicMaterial, RingGeometry, type Object3D, type Vector3,
} from 'three';
import { type FrameInfo, type View, type ViewContext, type ViewType } from 'display-engine/render';
import { Transform, type Entity } from 'display-engine/core';
import { findTarget } from '../sim/bolts.ts';
import { Life } from '../sim/harm.ts';
import { willFlood } from '../sim/tide.ts';
import { canRise } from '../sim/undead.ts';
import { House } from '../sim/village.ts';
import { Castle, castleRules, groundOf, halfOf, keepstoneAt, type Ground } from '../sim/castle.ts';
import { Carpet } from '../sim/flight.ts';
import { LandRef, type Square } from '../sim/land.ts';
import { Globe, globeRadius, Purse } from '../sim/mana.ts';
import { LandToolKind, strokeOf, type LandTool } from '../sim/shaping.ts';
import { aimAt, aimOf, Hands, readyAt, SpellKind, type Spell } from '../sim/spells.ts';
import { Caster, spellLevel, Wizard } from '../sim/wizard.ts';

/** Where the player looks now, in the same angles as the `fly` command. */
export interface Look { yaw: number; pitch: number }

/** Points round an outline. */
const POINTS = 96;
/** Metres: the outline's width, and its height above the ground. */
const WIDTH = 0.3, RAISED = 0.4;
/** The outline of a castle's square where none can stand. */
const REFUSED = 0xe0604a;
/** And where the tide would reach it later. */
const FLOODS = 0x3f8cff;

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

  /** Outlines the land that a tool would change. */
  stroke(ground: Ground, tool: LandTool, at: { x: number; z: number }, yaw: number, color: number, ready: boolean): void {
    const s = strokeOf(tool, at, yaw);
    // Half way down the slope of the change, which is where its edge looks to be.
    const radius = (s.radius * (1 + s.flat)) / 2;
    const heading = Math.atan2(s.bx - s.ax, s.bz - s.az);
    const straight = Math.hypot(s.bx - s.ax, s.bz - s.az), round = Math.PI * radius;
    this.#draw(ground, color, ready, (part, inset) => {
      // Round the outline by distance: up one side, round the far end, back down the other side and round the near end.
      let d = part * 2 * (straight + round);
      const back = d >= straight + round;
      if (back) d -= straight + round;
      const from = back ? [s.bx, s.bz] as const : [s.ax, s.az] as const;
      const way = back ? heading + Math.PI : heading;
      const along = Math.min(d, straight);
      const turned = way + Math.PI / 2 - Math.max(0, d - straight) / radius;
      const r = radius - inset;
      return [from[0] + Math.sin(way) * along + Math.sin(turned) * r, from[1] + Math.cos(way) * along + Math.cos(turned) * r];
    });
  }

  /** Outlines the square that a castle stands on, or would. */
  square(ground: Ground, { x, z, half }: Square, color: number, ready: boolean): void {
    this.#draw(ground, color, ready, (part, inset) => {
      const side = Math.floor(part * 4), along = (part * 4 - side) * 2 - 1, r = half - inset * 2;
      const [u, v] = side === 0 ? [along, -1] : side === 1 ? [1, along] : side === 2 ? [-along, 1] : [-1, -along];
      return [x + u! * r, z + v! * r];
    });
  }

  /** Outlines a circle: where a rock bursts, a storm starts or a tower falls. */
  circle(ground: Ground, { x, z }: { x: number; z: number }, radius: number, color: number, ready: boolean): void {
    this.#draw(ground, color, ready, (part, inset) => {
      const a = part * Math.PI * 2, r = radius - inset * 2;
      return [x + Math.sin(a) * r, z + Math.cos(a) * r];
    });
  }

  /** `point` gives the place that is `part` of the way round, moved `inset` metres in. */
  #draw(ground: Ground, color: number, ready: boolean, point: (part: number, inset: number) => [number, number]): void {
    for (let i = 0; i < POINTS; i++) {
      for (let k = 0; k < 2; k++) {
        const [x, z] = point(i / POINTS, k * WIDTH);
        this.#points.setXYZ(i * 2 + k, x, ground.surfaceAt(x, z) + RAISED, z);
      }
    }
    this.#points.needsUpdate = true;
    this.mesh.material.color.setHex(color);
    this.mesh.material.opacity = ready ? 0.9 : 0.35;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** A ring round what a bolt would hit. */
class Ring {
  readonly mesh = new Mesh(new RingGeometry(1, 1.12, 40),
    new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false }));

  show(at: Vector3, radius: number, color: number, ready: boolean, camera: FrameInfo['camera']): void {
    this.mesh.position.copy(at);
    this.mesh.quaternion.copy(camera.quaternion);
    // Never too small to see, however far away.
    this.mesh.scale.setScalar(Math.max(radius * 1.3, at.distanceTo(camera.position) * 0.018));
    this.mesh.material.color.setHex(color);
    this.mesh.material.opacity = ready ? 0.9 : 0.35;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

class AimView implements View {
  readonly #outlines = [new Outline(), new Outline()] as const;
  readonly #rings = [new Ring(), new Ring()] as const;
  readonly #look: () => Look;
  readonly #rootOf: (e: number) => Object3D | undefined;

  constructor(ctx: ViewContext, look: () => Look, rootOf: (e: number) => Object3D | undefined) {
    this.#look = look;
    this.#rootOf = rootOf;
    ctx.scene.add(...[...this.#outlines, ...this.#rings].map((m) => m.mesh));
  }

  update(ctx: ViewContext, e: number, frame: FrameInfo): void {
    const { world, content } = ctx;
    const from: Vector3 | undefined = this.#rootOf(e)?.position;
    const carpet = world.get(e, Carpet), hands = world.need(e, Hands);
    for (const m of [...this.#outlines, ...this.#rings]) m.mesh.visible = false;
    if (world.resource(LandRef).grid === undefined || from === undefined || carpet === undefined) return;
    [hands.left, hands.right].forEach((id, hand) => {
      if (content.has(SpellKind, id)) {
        this.#mark(ctx, e, content.get(SpellKind, id), hand as 0 | 1, from, carpet.eye, frame.tick >= readyAt(hands, id), frame);
      }
    });
  }

  #mark(ctx: ViewContext, e: Entity, spell: Spell, hand: 0 | 1, from: Vector3, eye: number, ready: boolean, frame: FrameInfo): void {
    const { world, content } = ctx;
    const { yaw, pitch } = this.#look();
    // A spell that the castle has not opened marks nothing.
    if (world.has(e, Caster) && spell.level > spellLevel(world, e)) return;
    const player = world.get(e, Wizard)?.player ?? 0;
    const aims = aimOf(spell);
    if (aims === 'none') return;
    if (aims === 'target') {
      const target = findTarget(world, spell, e, { x: from.x, y: from.y + eye, z: from.z }, yaw, pitch);
      if (target === 0) return;
      const globe = world.get(target, Globe), house = world.get(target, House);
      const radius = house?.size ?? (globe === undefined ? world.need(target, Life).size : globeRadius(globe, world.need(target, Purse).mana));
      // The drawn place, which is blended between ticks.
      const at = this.#rootOf(target)?.position ?? world.need(target, Transform).position;
      this.#rings[hand].show(house === undefined ? at : at.clone().setY(at.y + house.middle), radius, spell.color, ready, frame.camera);
      return;
    }
    const ground = groundOf(world);
    const at = aimAt(ground, from, eye, yaw, pitch, spell.range);
    if (spell.does === 'shape') {
      this.#outlines[hand].stroke(ground, content.get(LandToolKind, spell.tool), at, yaw, spell.color, ready);
      return;
    }
    if (spell.does === 'eruption') {
      // On a castle it erupts inside, wherever on it the wizard looks.
      for (const c of world.query(Castle)) {
        const { x, z } = world.need(c, Transform).position, half = halfOf(world, world.need(c, Castle));
        if (Math.max(Math.abs(x - at.x), Math.abs(z - at.z)) > half) continue;
        this.#outlines[hand].square(ground, { x, z, half }, world.need(c, Castle).owner === player ? REFUSED : spell.color, ready);
        return;
      }
    }
    if (spell.does === 'eruption' || spell.does === 'rock' || spell.does === 'storm' || spell.does === 'dead') {
      this.#outlines[hand].circle(ground, at, spell.radius, spell.does === 'dead' && !canRise(world, at) ? REFUSED : spell.color, ready);
      return;
    }
    const { square, does } = keepstoneAt(world, player, at.x, at.z);
    if (does === 'crush') {
      this.#outlines[hand].circle(ground, at, castleRules(world).crush, spell.color, ready);
      return;
    }
    // Its square would only be in the way while the wizard hunts with a castle already built.
    if (does === 'have-castle') return;
    const color = does === 'build' && willFlood(world, square) ? FLOODS : does === 'build' || does === 'grow' ? spell.color : REFUSED;
    this.#outlines[hand].square(ground, square, color, ready);
  }

  dispose(): void {
    for (const m of [...this.#outlines, ...this.#rings]) {
      m.mesh.removeFromParent();
      m.dispose();
    }
  }
}

export const aimView = (look: () => Look, rootOf: (e: number) => Object3D | undefined): ViewType => ({
  name: 'aim', needs: [Hands], create: (ctx) => new AimView(ctx, look, rootOf),
});
