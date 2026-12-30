// Flying. A player's hands arrive as `fly` commands; the carpet turns toward where the player looks, slides a little, and rides at a
// height above the land that looking up or down changes. It rises over land by itself, so nobody can crash.

import {
  defineCommand, defineComponent, defineSystem, sameAtan2, sameCos, sameSin, setEulerYXZ, t, Transform, wrapAngle,
  type DataOf, type World,
} from 'display-engine/core';
import { landOf, type LandGrid } from './land.ts';

const deg = (d: number): number => (d * Math.PI) / 180;

/** Who flies this carpet: the player number that its commands carry. */
export const Wizard = defineComponent('Wizard', { player: t.int(0) });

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

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The highest thing under the carpet's path over the next `ahead` seconds. */
function highestAhead(land: LandGrid, x: number, z: number, c: CarpetData): number {
  let top = land.surfaceAt(x, z);
  for (let i = 1; i <= 4; i++) {
    const s = (c.ahead * i) / 4;
    top = Math.max(top, land.surfaceAt(x + c.velocity.x * s, z + c.velocity.z * s));
  }
  return top;
}

function takeOff(land: LandGrid, at: DataOf<typeof Transform.schema>, c: CarpetData): void {
  // Where the carpet's +z points.
  const { x, y, z, w } = at.rotation;
  c.yaw = sameAtan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  c.lift = clamp(at.position.y - land.surfaceAt(at.position.x, at.position.z), c.lowest, c.highest);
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
      if (!c.flying) takeOff(landOf(world), world.need(e, Transform), c);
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
    for (const e of world.query(Wizard, Carpet)) flyOne(world, world.need(e, Transform), world.need(e, Carpet), dt);
  },
});

function flyOne(world: World, at: DataOf<typeof Transform.schema>, c: CarpetData, dt: number): void {
  const land = landOf(world);
  const { position } = at;
  const v = c.velocity;

  const turn = clamp(wrapAngle(c.want.yaw - c.yaw) * Math.min(1, c.turnEase * dt), -c.turnRate * dt, c.turnRate * dt);
  c.yaw = wrapAngle(c.yaw + turn);
  const fx = sameSin(c.yaw), fz = sameCos(c.yaw);

  const forward = c.want.forward * (c.want.forward >= 0 ? c.speed : c.reverse), right = c.want.right * c.slide;
  // To the right of +z is -x.
  const grip = Math.min(1, c.grip * dt);
  v.x += (fx * forward - fz * right - v.x) * grip;
  v.z += (fz * forward + fx * right - v.z) * grip;

  const edge = land.size / 2 - c.margin;
  const x = clamp(position.x + v.x * dt, -edge, edge), z = clamp(position.z + v.z * dt, -edge, edge);
  if (x !== position.x + v.x * dt) v.x = 0;
  if (z !== position.z + v.z * dt) v.z = 0;

  const along = clamp((v.x * fx + v.z * fz) / c.speed, -1, 1);
  c.lift = clamp(c.lift + c.want.climb * along * c.climbRate * dt, c.lowest, c.highest);
  const target = highestAhead(land, x, z, c) + c.lift;
  v.y = clamp((target - position.y) * c.follow, -c.sink, c.rise);
  const y = Math.max(position.y + v.y * dt, land.surfaceAt(x, z) + c.lowest);
  position.set(x, y, z);

  const ease = Math.min(1, 6 * dt);
  const lean = clamp(turn / (c.turnRate * dt), -1, 1) - c.want.right * 0.5;
  c.bank += (clamp(lean, -1, 1) * c.lean - c.bank) * ease;
  c.nose += (clamp(v.y / c.climbRate, -1, 1) * c.tip - c.nose) * ease;
  setEulerYXZ(at.rotation, -c.nose, c.yaw, -c.bank);
}
