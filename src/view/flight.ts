// The page's half of play: it turns the mouse and keys into commands, moves the camera, says what happened, and lists what draws the
// game. It never changes the game itself.

import { wrapAngle, type DataOf } from 'display-engine/core';
import { type EffectsPlugin } from 'display-engine/effects';
import { type InputPlugin } from 'display-engine/input';
import { type ClientPlugin, type Engine } from 'display-engine/render';
import { ThirdPersonCameraKind } from 'display-engine/scene';
import { type UiPlugin } from 'display-engine/ui';
import { type Send } from '../bot.ts';
import { content, FirstPersonCameras, ThirdPersonCameras } from '../content.gen.ts';
import { groundOf, type Ground } from '../sim/castle.ts';
import { Fly } from '../sim/flight.ts';
import { LandRef } from '../sim/land.ts';
import { Choose, Hands, SpellKind } from '../sim/spells.ts';
import { Caster, spellLevel, Wizard } from '../sim/wizard.ts';
import { aimView, type Look } from './aim.ts';
import { carpetView } from './carpet.ts';
import { castleView } from './castle.ts';
import { grovesView } from './groves.ts';
import { happenings, type Happenings } from './happenings.ts';
import { landView } from './land.ts';
import { balloonView, globeView } from './owned.ts';
import { modelViews } from './models.ts';
import { makePanel, type Panel } from './panel.ts';
import { seaView } from './sea.ts';
import { stoneView } from './stones.ts';
import { makeSigns, type Signs } from './signs.ts';
import { Surfaces } from './surfaces.ts';
import { myWizard } from './me.ts';
import { houseView } from './village.ts';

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

/** Where commands go instead of straight to the game, in a match between two people. */
export interface Outbox {
  /** Ticks until a command takes effect. */
  readonly delay: number;
  readonly give: Send;
}

/** Draws the game and flies this player's wizard. `outbox` gives the match's, while there is one. List it after `input` and before `ui`. */
export function flightClient(input: InputPlugin, ui: UiPlugin, effects: EffectsPlugin, outbox: () => Outbox | undefined): FlightClient {
  let engine: Engine | undefined;
  const surfaces = new Surfaces(content), figures = modelViews();
  /** Commands to send, and the tick each is for. */
  let queue: { tick: number; wish: Wish | Choice }[] = [];
  let last = '';
  /** The last tick that a wish was read for: one a tick is enough. */
  let read = -1;
  /** Presses since the last wish, so that a click shorter than a tick still counts. */
  let tapped = { left: false, right: false };
  let wasPlaying = false;
  let wasLocked = false;
  /** How far the wheel has turned since it last chose a spell. */
  let wheel = 0;
  let panel: Panel | undefined;
  let shows: Happenings | undefined;
  let signs: Signs | undefined;

  const player = (): number => (engine === undefined ? 0 : myWizard(engine.world));
  const inEyes = (): boolean => engine?.cameras.kind === 'first-person';
  /** The ticks that this page itself holds commands back. */
  const delay = (): number => (outbox() === undefined ? Number(ui.settings.get('steering-delay')) : 0);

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
    // A key stands for two spells once a wizard knows more than ten: pressed again, it goes to the other.
    if ('place' in to && knows[at] === hands[hand] && at + 10 < knows.length) at += 10;
    if ('by' in to) {
      // Past the spell in the other hand, when there is a third: stepping onto it would only swap the hands.
      // Past those that the castle has not opened yet, too.
      const open = (id: string): boolean => !e.world.has(player(), Caster) || e.content.get(SpellKind, id).level <= spellLevel(e.world, player());
      for (let i = 0; i < knows.length; i++) {
        at = (at + to.by + knows.length) % knows.length;
        if ((knows[at] !== other || knows.length === 2) && open(knows[at]!)) break;
      }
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
    for (let place = 0; place < 10; place++) {
      if (input.justPressed(`spell-${place + 1}`)) choose(e, input.pressed('other-hand') ? 'left' : 'right', { place });
    }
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
    // Made with the first level: the ui, which it draws in, starts after this plugin.
    if (engine !== undefined && panel === undefined) {
      panel = makePanel(engine, ui);
      shows = happenings(engine, ui, effects, panel, playerNumber, () => (outbox() === undefined ? undefined : { won: 'friend-won', lost: 'friend-lost' }));
      signs = makeSigns(engine, ui, effects, player);
    }
    shows?.startAfresh();
    signs?.startAfresh();
    figures.startAfresh();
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
    views: [landView(surfaces), grovesView(surfaces), seaView, globeView, castleView(surfaces), balloonView(surfaces), houseView(surfaces), figures.view,
      carpetView(surfaces, (e) => inEyes() && e === player(), () => playerNumber()), stoneView(surfaces, () => player()),
      aimView(look, (e) => engine?.views.rootOf(e))],
    get waiting() { return queue.length; },
    client(e) {
      engine = e;
      const stopListening = figures.listen(e);
      e.cameras.probe = (from, to, radius = 0) => clearance(e.world.resource(LandRef).grid === undefined ? undefined : groundOf(e.world), from, to, radius);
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
            const match = outbox();
            if ('spell' in next) { if (match === undefined) e.sim.send(Choose, next); else match.give(Choose, next); }
            else if (match === undefined) e.sim.send(Fly, next);
            else match.give(Fly, next);
          }
        },
        frameEnd() {
          if (player() !== 0) panel?.fill(player(), look(), outbox()?.delay ?? delay());
          shows?.frame();
          signs?.frame(look());
        },
        levelLoaded: startAfresh,
        restored: startAfresh,
        dispose() {
          shows?.dispose();
          signs?.dispose();
          panel?.dispose();
          stopListening();
          figures.dispose();
          surfaces.dispose();
          engine = undefined;
        },
      };
    },
  };
}
