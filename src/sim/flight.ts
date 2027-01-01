// Flying. A player's hands arrive as `fly` commands; the carpet turns toward where the player looks, slides a little, and rides at a
// height above the land that looking up or down changes. It rises over land by itself, so nobody can crash.

import {
  defineCommand, defineComponent, defineSystem, sameAtan2, sameCos, sameSin, setEulerYXZ, t, Transform, wrapAngle,
  type DataOf, type Entity, type World,
} from 'display-engine/core';
import { groundOf, type Ground } from './castle.ts';
import { pullOf } from './duel.ts';
import { Body, isFallen, Wizard } from './wizard.ts';

const deg = (d: number): number => (d * Math.PI) / 180;

/** What a player asks for. It holds until the next one, so it is sent only when something changed. */
export const Fly = defineCommand('fly', {
  /** Where the player looks: the way round from +z, and up from level. The carpet turns to it, and spells go there. */
  yaw: t.num(),
  pitch: t.num(),
  /** Up or down, from -1 to 1. It works with speed: a carpet standing still keeps its height. */
  climb: t.num(),
  /** Each from -1 to 1. */
  forward: t.num(),
  right: t.num(),
  /** True while the button of each hand's spell is held. */
  leftHand: t.bool(),
  rightHand: t.bool(),
});

export const Carpet = defineComponent('Carpet', {
  /** Metres a second at most, each way. */
  speed: t.num(26),
  reverse: t.num(12),
  slide: t.num(16),
  /** How quickly the carpet takes up a new speed or heading: the share of the gap it closes in a second, roughly. */
  grip: t.num(2.2),
  turnEase: t.num(5),
  /** The fastest it turns, in degrees a second. */
  turnRate: t.angle(deg(160)),
  /** Metres above the land or water: never lower than `lowest`, never higher than `highest`. */
  lowest: t.num(3),
  highest: t.num(70),
  /** Metres a second that the height changes at full speed and full climb. */
  climbRate: t.num(20),
  /** How quickly it follows the land's shape, as `grip` is for speed, and the fastest it rises or sinks to do so. */
  follow: t.num(3),
  rise: t.num(45),
  sink: t.num(28),
  /** Seconds ahead that it looks for higher land. */
  ahead: t.num(1.2),
  /** How far it leans into a turn, and tips with its climb. */
  lean: t.angle(deg(32)),
  tip: t.angle(deg(22)),
  /** Metres the map's edge is kept away. */
  margin: t.num(24),
  /** Metres from the carpet to the wizard's eyes. */
  eye: t.num(2.4),

  velocity: t.vec3().state(),
  yaw: t.num().state(),
  bank: t.num().state(),
  nose: t.num().state(),
  /** The height above the land that the player has chosen. */
  lift: t.num().state(),
  /** False until the first tick, which reads the yaw and height that the level gave. */
  flying: t.bool().state(),
  /** The last command. */
  want: t.struct(Fly.schema).state(),
});
export type CarpetData = DataOf<typeof Carpet.schema>;

/** The share of their speed that a wizard keeps while a grapple holds them. */
const HELD = 0.4;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The highest thing under the carpet's path over the next `ahead` seconds. */
function highestAhead(ground: Ground, x: number, z: number, c: CarpetData): number {
  let top = ground.surfaceAt(x, z);
  for (let i = 1; i <= 4; i++) {
    const s = (c.ahead * i) / 4;
    top = Math.max(top, ground.surfaceAt(x + c.velocity.x * s, z + c.velocity.z * s));
  }
  return top;
}

function takeOff(ground: Ground, at: DataOf<typeof Transform.schema>, c: CarpetData): void {
  // Where the carpet's +z points.
  const { x, y, z, w } = at.rotation;
  c.yaw = sameAtan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  c.lift = clamp(at.position.y - ground.surfaceAt(at.position.x, at.position.z), c.lowest, c.highest);
  c.want.yaw = c.yaw;
  c.flying = true;
}

/** Reads each player's last command into their carpet. */
export const steerSystem = defineSystem({
  name: 'steer',
  stage: 'before',
  run(world) {
    for (const e of world.query(Wizard, Carpet)) {
      const { player } = world.need(e, Wizard);
      const c = world.need(e, Carpet);
      if (!c.flying) takeOff(groundOf(world), world.need(e, Transform), c);
      for (const command of world.commands(Fly)) {
        if (command.player !== player) continue;
        const d = command.data;
        c.want = {
          yaw: wrapAngle(d.yaw),
          pitch: clamp(d.pitch, -Math.PI / 2, Math.PI / 2),
          climb: clamp(d.climb, -1, 1),
          forward: clamp(d.forward, -1, 1),
          right: clamp(d.right, -1, 1),
          leftHand: d.leftHand,
          rightHand: d.rightHand,
        };
      }
    }
  },
});

export const flySystem = defineSystem({
  name: 'fly',
  stage: 'step',
  run(world, dt) {
    const ground = groundOf(world);
    for (const e of world.query(Wizard, Carpet)) {
      const at = world.need(e, Transform), carpet = world.need(e, Carpet);
      if (isFallen(world, e)) fallOne(ground, at, carpet, dt);
      else flyOne(ground, at, carpet, paceOf(world, e), dt);
    }
  },
});

/** What spells do to a wizard's flight. */
interface Pace {
  /** Times the usual speed, and times the usual rate of turn. */
  speed: number;
  turn: number;
  /** The way a wind carries a carpet that is not told where to go. */
  drift: number;
  /** Metres a second that a grapple drags it. */
  pull: { x: number; z: number };
}

function paceOf(world: World, e: Entity): Pace {
  const body = world.get(e, Body);
  if (body === undefined) return { speed: 1, turn: 1, drift: 0, pull: { x: 0, z: 0 } };
  const pull = pullOf(world, e, body);
  const windy = world.tick < body.windUntil;
  const slowed = (world.tick < body.mendUntil ? 0.5 : 1) * (pull === undefined ? 1 : HELD);
  return { speed: (windy ? body.wind : 1) * slowed, turn: windy ? 0.5 : 1, drift: windy ? body.windWay : 0, pull: pull ?? { x: 0, z: 0 } };
}

/** A wizard with no health left drops out of the sky. */
function fallOne(ground: Ground, at: DataOf<typeof Transform.schema>, c: CarpetData, dt: number): void {
  c.velocity.set(0, Math.max(-40, c.velocity.y - 20 * dt), 0);
  at.position.y = Math.max(ground.surfaceAt(at.position.x, at.position.z), at.position.y + c.velocity.y * dt);
  c.nose += (-1.2 - c.nose) * Math.min(1, 3 * dt);
  setEulerYXZ(at.rotation, -c.nose, c.yaw, -c.bank);
}

function flyOne(ground: Ground, at: DataOf<typeof Transform.schema>, c: CarpetData, pace: Pace, dt: number): void {
  const { position } = at;
  const v = c.velocity;

  const turn = clamp(wrapAngle(c.want.yaw - c.yaw) * Math.min(1, c.turnEase * dt * pace.turn), -c.turnRate * dt * pace.turn, c.turnRate * dt * pace.turn);
  c.yaw = wrapAngle(c.yaw + turn);
  const fx = sameSin(c.yaw), fz = sameCos(c.yaw);

  // A wind blows as hard backwards as forwards.
  const push = pace.drift !== 0 && Math.abs(c.want.forward) < 0.1 ? pace.drift : c.want.forward;
  const forward = push * (push >= 0 || pace.drift !== 0 ? c.speed : c.reverse) * pace.speed, right = c.want.right * c.slide * Math.min(1, pace.speed);
  // To the right of +z is -x.
  const grip = Math.min(1, c.grip * dt);
  v.x += (fx * forward - fz * right - v.x) * grip;
  v.z += (fz * forward + fx * right - v.z) * grip;

  const edge = ground.size / 2 - c.margin;
  const toX = position.x + (v.x + pace.pull.x) * dt, toZ = position.z + (v.z + pace.pull.z) * dt;
  const x = clamp(toX, -edge, edge), z = clamp(toZ, -edge, edge);
  if (x !== toX) v.x = 0;
  if (z !== toZ) v.z = 0;

  const along = clamp((v.x * fx + v.z * fz) / c.speed, -1, 1);
  c.lift = clamp(c.lift + c.want.climb * along * c.climbRate * dt, c.lowest, c.highest);
  const target = highestAhead(ground, x, z, c) + c.lift;
  v.y = clamp((target - position.y) * c.follow, -c.sink, c.rise);
  const y = Math.max(position.y + v.y * dt, ground.surfaceAt(x, z) + c.lowest);
  position.set(x, y, z);

  const ease = Math.min(1, 6 * dt);
  const lean = clamp(turn / (c.turnRate * dt), -1, 1) - c.want.right * 0.5;
  c.bank += (clamp(lean, -1, 1) * c.lean - c.bank) * ease;
  c.nose += (clamp(v.y / c.climbRate, -1, 1) * c.tip - c.nose) * ease;
  setEulerYXZ(at.rotation, -c.nose, c.yaw, -c.bank);
}
