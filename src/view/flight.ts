// The page's half of flying: it turns the mouse and keys into `fly` commands, moves the camera, fills the HUD, and draws the land,
// the sea, the carpet and the aim. It never changes the game itself.

import { Transform, wrapAngle, type DataOf } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { type InputPlugin } from 'display-engine/input';
import { type ClientPlugin, type Engine } from 'display-engine/render';
import { ThirdPersonCameraKind } from 'display-engine/scene';
import { type UiPlugin } from 'display-engine/ui';
import { FirstPersonCameras, ThirdPersonCameras } from '../content.gen.ts';
import { Carpet, Fly } from '../sim/flight.ts';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { aimView, type Look } from './aim.ts';
import { carpetView } from './carpet.ts';
import { landView } from './land.ts';
import { seaView } from './sea.ts';

type Wish = DataOf<typeof Fly.schema>;

const deg = (d: number): number => (d * Math.PI) / 180;
/** Looking this far from level climbs or sinks at the full rate. Closer than `STILL` to level, the carpet keeps its height. */
const FULL_CLIMB = deg(32), STILL = deg(5);

const round = (v: number, places: number): number => Math.round(v * places) / places;
const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

/** How far a ball can go from one point toward another before it meets the land or water. For the camera behind the carpet. */
function clearance(land: LandGrid | undefined, from: Vec, to: Vec, radius: number): number {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (land === undefined) return length;
  for (let s = 0.5; s < length; s += 0.5) {
    const k = s / length;
    if (from.y + dy * k - radius < land.surfaceAt(from.x + dx * k, from.z + dz * k)) return s - 0.5;
  }
  return length;
}
interface Vec { x: number; y: number; z: number }

export interface FlightClient extends ClientPlugin {
  /** The commands still held back by the steering delay. */
  readonly waiting: number;
}

/** Draws the game and flies the entity named `player`. List it after `input` and before `ui`. */
export function flightClient(input: InputPlugin, ui: UiPlugin): FlightClient {
  let engine: Engine | undefined;
  /** Commands to send, and the tick each is for. */
  let queue: { tick: number; wish: Wish }[] = [];
  let last = '';
  /** The last tick that a wish was read for: one a tick is enough. */
  let read = -1;
  /** Presses since the last wish, so that a click shorter than a tick still counts. */
  let tapped = { left: false, right: false };
  let wasPlaying = false;
  let wasLocked = false;

  const player = (): number => (engine === undefined ? 0 : findByName(engine.world, 'player'));
  const inEyes = (): boolean => engine?.cameras.kind === 'first-person';
  const delay = (): number => Number(ui.settings.get('steering-delay'));

  /** The way the camera looks. A camera at yaw 0 looks along -z, and a carpet at yaw 0 faces +z. */
  const look = (): Look => {
    if (engine === undefined) return { yaw: 0, pitch: 0 };
    const { yaw, pitch } = engine.cameras;
    return { yaw: wrapAngle(yaw + Math.PI), pitch: inEyes() ? pitch : -pitch };
  };

  const useCamera = (id: string, blend?: number): void => {
    if (engine === undefined) return;
    // Starting afresh puts it behind the carpet, whatever way it looked when it was last used.
    engine.cameras.reset(id);
    engine.cameras.use(id, { target: player(), ...(blend === undefined ? {} : { blend }) });
  };

  const startAfresh = (): void => {
    queue = [];
    last = '';
    read = -1;
    tapped = { left: false, right: false };
    if (player() !== 0) useCamera(ThirdPersonCameras.behind, 0);
  };

  const wish = (e: Engine): Wish => {
    const move = input.axis2('move');
    const { yaw, pitch } = look();
    const level = inEyes() ? 0 : -e.content.get(ThirdPersonCameraKind, ThirdPersonCameras.behind).pitch;
    const up = pitch - level;
    return {
      yaw: round(yaw, 1e4),
      pitch: round(pitch, 1e4),
      climb: round(clamp1((Math.sign(up) * Math.max(0, Math.abs(up) - STILL)) / (FULL_CLIMB - STILL)), 1e3),
      forward: round(move.y, 1e3),
      right: round(move.x, 1e3),
      leftHand: tapped.left || input.pressed('left-hand'),
      rightHand: tapped.right || input.pressed('right-hand'),
    };
  };

  /** Takes the mouse when play starts, and pauses when the browser gives it back, as it does for Escape. */
  const mindTheMouse = (e: Engine): void => {
    const playing = ui.state === 'play';
    if (playing && !wasPlaying && !input.locked && e.canvas.requestPointerLock !== undefined) {
      // Refused when no click led here, such as in a check: then the first click on the game takes it.
      (e.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {});
    }
    if (playing && wasPlaying && wasLocked && !input.locked) ui.pause();
    wasPlaying = playing;
    wasLocked = input.locked;
  };

  return {
    name: 'flight-client',
    requires: ['game', 'input'],
    views: [landView, seaView, carpetView((e) => inEyes() && e === player()), aimView(look, (e) => engine?.views.rootOf(e))],
    get waiting() { return queue.length; },
    client(e) {
      engine = e;
      e.cameras.probe = (from, to, radius = 0) => clearance(e.world.resource(LandRef).grid, from, to, radius);
      return {
        frameStart() {
          mindTheMouse(e);
          if (player() === 0 || ui.state !== 'play') return;
          if (input.justPressed('view')) useCamera(inEyes() ? ThirdPersonCameras.behind : FirstPersonCameras.eyes);
          tapped.left ||= input.justPressed('left-hand');
          tapped.right ||= input.justPressed('right-hand');
          const { tick } = e.world;
          // Until the camera has been placed behind the carpet once, it has no direction to give.
          if (tick !== read && e.cameras.state !== undefined) {
            read = tick;
            const now = wish(e);
            tapped = { left: false, right: false };
            const key = JSON.stringify(now);
            if (key !== last) queue.push({ tick: tick + delay(), wish: now });
            last = key;
          }
          while (queue.length > 0 && queue[0]!.tick <= tick) e.sim.send(Fly, queue.shift()!.wish);
        },
        frameEnd() {
          const carpet = e.world.get(player(), Carpet), at = e.world.get(player(), Transform);
          const land = e.world.resource(LandRef).grid;
          if (carpet !== undefined && at !== undefined && land !== undefined) {
            ui.values.set('speed', Math.round(Math.hypot(carpet.velocity.x, carpet.velocity.z)));
            ui.values.set('height', Math.round(at.position.y - land.surfaceAt(at.position.x, at.position.z)));
          }
          ui.values.set('delay', delay());
        },
        levelLoaded: startAfresh,
        restored: startAfresh,
        dispose() { engine = undefined; },
      };
    },
  };
}
