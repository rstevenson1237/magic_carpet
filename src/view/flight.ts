// The page's half of play: it turns the mouse and keys into commands, moves the camera, says what happened, and lists what draws the
// game. It never changes the game itself.

import { wrapAngle, type DataOf } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { type EffectsPlugin } from 'display-engine/effects';
import { type InputPlugin } from 'display-engine/input';
import { type ClientPlugin, type Engine } from 'display-engine/render';
import { ThirdPersonCameraKind } from 'display-engine/scene';
import { type UiPlugin } from 'display-engine/ui';
import { FirstPersonCameras, ThirdPersonCameras } from '../content.gen.ts';
import { BoltHit } from '../sim/bolts.ts';
import { CastleRaised, castleOf, groundOf, hasLevel, manaFor, type Ground } from '../sim/castle.ts';
import { Fly } from '../sim/flight.ts';
import { BalanceRestored, goalOf } from '../sim/goal.ts';
import { LandRef } from '../sim/land.ts';
import { Choose, Hands, SpellKind } from '../sim/spells.ts';
import { Refused, Wizard } from '../sim/wizard.ts';
import { aimView, type Look } from './aim.ts';
import { carpetView } from './carpet.ts';
import { fillHud } from './hud.ts';
import { landView } from './land.ts';
import { balloonView, castleView, globeView } from './owned.ts';
import { seaView } from './sea.ts';

type Wish = DataOf<typeof Fly.schema>;
type Choice = DataOf<typeof Choose.schema>;

const deg = (d: number): number => (d * Math.PI) / 180;
/** Looking this far from level climbs or sinks at the full rate. Closer than `STILL` to level, the carpet keeps its height. */
const FULL_CLIMB = deg(32), STILL = deg(5);

/** The turn of the wheel that chooses the next spell. */
const NOTCH = 0.6;

const round = (v: number, places: number): number => Math.round(v * places) / places;
const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

/** How far a ball can go from one point toward another before it meets the ground. For the camera behind the carpet. */
function clearance(ground: Ground | undefined, from: Vec, to: Vec, radius: number): number {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (ground === undefined) return length;
  for (let s = 0.5; s < length; s += 0.5) {
    const k = s / length;
    if (from.y + dy * k - radius < ground.surfaceAt(from.x + dx * k, from.z + dz * k)) return s - 0.5;
  }
  return length;
}
interface Vec { x: number; y: number; z: number }

export interface FlightClient extends ClientPlugin {
  /** The commands still held back by the steering delay. */
  readonly waiting: number;
}

/** Draws the game and flies the entity named `player`. List it after `input` and before `ui`. */
export function flightClient(input: InputPlugin, ui: UiPlugin, effects: EffectsPlugin): FlightClient {
  let engine: Engine | undefined;
  /** Commands to send, and the tick each is for. */
  let queue: { tick: number; wish: Wish | Choice }[] = [];
  let last = '';
  /** The last tick that a wish was read for: one a tick is enough. */
  let read = -1;
  /** Presses since the last wish, so that a click shorter than a tick still counts. */
  let tapped = { left: false, right: false };
  let wasPlaying = false;
  let wasLocked = false;
  /** True from a win until its screen opens, at the end of the frame. */
  let won = false;
  /** How far the wheel has turned since it last chose a spell. */
  let wheel = 0;
  let listening: (() => void)[] = [];

  const player = (): number => (engine === undefined ? 0 : findByName(engine.world, 'player'));
  const inEyes = (): boolean => engine?.cameras.kind === 'first-person';
  const delay = (): number => Number(ui.settings.get('steering-delay'));

  /** The way the camera looks. A camera at yaw 0 looks along -z, and a carpet at yaw 0 faces +z. */
  const look = (): Look => {
    if (engine === undefined) return { yaw: 0, pitch: 0 };
    const { yaw, pitch } = engine.cameras;
    return { yaw: wrapAngle(yaw + Math.PI), pitch: inEyes() ? pitch : -pitch };
  };

  const playerNumber = (): number => engine?.world.get(player(), Wizard)?.player ?? -1;

  /** Queues a choice of spell. `by` is a step along the spells the wizard knows; `place` is a spell's own place in them, from 0. */
  const choose = (e: Engine, hand: 'left' | 'right', to: { by: number } | { place: number }): void => {
    const hands = e.world.get(player(), Hands);
    if (hands === undefined || hands.knows.length === 0) return;
    const { knows } = hands;
    const other = hand === 'left' ? hands.right : hands.left;
    let at = 'place' in to ? to.place : knows.indexOf(hands[hand]);
    if ('by' in to) {
      // Past the spell in the other hand, when there is a third: stepping onto it would only swap the hands.
      do at = (at + to.by + knows.length) % knows.length; while (knows[at] === other && knows.length > 2);
    }
    const spell = knows[at];
    if (spell !== undefined) queue.push({ tick: e.world.tick + delay(), wish: { hand, spell } });
  };

  const readChoices = (e: Engine): void => {
    // A mouse wheel turns in notches, and a trackpad in many small steps that add up to one.
    wheel += input.axis('right-spell').delta;
    if (Math.abs(wheel) >= NOTCH) {
      choose(e, 'right', { by: Math.sign(wheel) });
      wheel = 0;
    }
    if (input.justPressed('next-left')) choose(e, 'left', { by: 1 });
    if (input.justPressed('next-right')) choose(e, 'right', { by: 1 });
    ['spell-1', 'spell-2', 'spell-3'].forEach((action, place) => { if (input.justPressed(action)) choose(e, 'right', { place }); });
  };

  /** Shows and says what happened in the last ticks. */
  const listen = (e: Engine): (() => void)[] => [
    e.sim.on(BoltHit, (hit) => {
      const { effect } = e.content.get(SpellKind, hit.spell);
      if (effect !== '') effects.play(effect, 0, hit.at);
    }),
    e.sim.on(CastleRaised, (raised) => {
      const { effect } = e.content.get(SpellKind, 'keepstone');
      if (effect !== '') effects.play(effect, 0, raised.at);
      if (raised.owner === playerNumber()) ui.caption(raised.level === 1 ? 'castle-built' : 'castle-grew', 4, { level: raised.level });
    }),
    e.sim.on(Refused, ({ player: who, why }) => {
      if (who !== playerNumber()) return;
      const next = (castleOf(e.world, who)?.castle.level ?? 0) + 1;
      ui.caption(`refused-${why}`, 3, { needs: hasLevel(e.world, next) ? manaFor(e.world, next) : 0 });
    }),
    e.sim.on(BalanceRestored, ({ player: who }) => {
      if (who !== playerNumber()) return;
      const seconds = Math.round(goalOf(e.world).wonAt * e.world.dt);
      ui.values.set('minutes', Math.floor(seconds / 60));
      ui.values.set('seconds', seconds % 60);
      won = true;
    }),
  ];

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
    won = false;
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
    views: [landView, seaView, globeView, castleView, balloonView, carpetView((e) => inEyes() && e === player()), aimView(look, (e) => engine?.views.rootOf(e))],
    get waiting() { return queue.length; },
    client(e) {
      engine = e;
      e.cameras.probe = (from, to, radius = 0) => clearance(e.world.resource(LandRef).grid === undefined ? undefined : groundOf(e.world), from, to, radius);
      listening = listen(e);
      return {
        frameStart() {
          mindTheMouse(e);
          if (player() === 0 || ui.state !== 'play') return;
          if (input.justPressed('view')) useCamera(inEyes() ? ThirdPersonCameras.behind : FirstPersonCameras.eyes);
          readChoices(e);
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
          while (queue.length > 0 && queue[0]!.tick <= tick) {
            const { wish: next } = queue.shift()!;
            if ('spell' in next) e.sim.send(Choose, next);
            else e.sim.send(Fly, next);
          }
        },
        frameEnd() {
          if (player() !== 0) fillHud(e, ui, player(), look(), delay());
          if (won) ui.open('won');
          won = false;
        },
        levelLoaded: startAfresh,
        restored: startAfresh,
        dispose() {
          for (const stop of listening) stop();
          engine = undefined;
        },
      };
    },
  };
}
