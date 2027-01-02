// The page: starts the engine with the game's plugins, boots the menus and reports to checks through a test hook.
//
// Address options: `#join=ABCDEF` is a friend's invitation. For checks of a match between two, `?rooms=` names a room server on this computer, `?direct=0`
// sends everything through it, and `?net=75,30,0.02` makes the connection that bad: milliseconds one way, unevenness, and the share lost.
// `?debug=1` shows the frame budget and the replay panel. `?loop=manual` stops the clock so a check
// steps the game itself through `__engineTest.step`; menus are then off unless `&menus=1`, and `&level=` names the level.

import { ENGINE_VERSION, type ReplayBundle, Transform } from 'display-engine/core';
import { type CompiledContent, reloadContent } from 'display-engine/content';
import { scenePlugin } from 'display-engine/scene';
import { audioPlugin } from 'display-engine/audio';
import { budgetOverlay, replayPanel } from 'display-engine/debug';
import { createEngine, type Engine } from 'display-engine/render';
import { effectsPlugin } from 'display-engine/effects';
import { inputPlugin } from 'display-engine/input';
import { procgenPlugin } from 'display-engine/procgen';
import { saveSlots } from 'display-engine/save';
import { uiPlugin } from 'display-engine/ui';
import { artgenPlugin } from 'display-engine/artgen';
import { playAsBot } from './bot.ts';
import { content } from './content.gen.ts';
import { HEADLESS } from './headless.ts';
import { playMatch } from './match.ts';
import { game } from './sim/game.ts';
import { castleOf } from './sim/castle.ts';
import { goalOf } from './sim/goal.ts';
import { Life } from './sim/harm.ts';
import { LandEdits, LandRef } from './sim/land.ts';
import { Purse, totalMana } from './sim/mana.ts';
import { Hands } from './sim/spells.ts';
import { Wizard } from './sim/wizard.ts';
import { chosenDifficulty, savedGames } from './view/games.ts';
import { friendClient, invitedTo } from './view/friend.ts';
import { flightClient } from './view/flight.ts';
import { hearing } from './view/hearing.ts';
import { myWizard } from './view/me.ts';
import { isPhone, showPhonePage } from './view/phone.ts';
import { menus as menuDress } from './view/menus.ts';

/** What browser checks read (see CLAUDE.md, "Checks"). */
interface TestHook {
  ready: boolean;
  error?: string;
  info: Record<string, unknown>;
  step?(ticks: number, alpha?: number): void;
  /** Everything played since the level loaded, to play again elsewhere. */
  bundle?(): ReplayBundle;
  /** Loads the level afresh, as an end screen's "again" does. */
  restart?(): Promise<void>;
  /** Lets the scripted player play for so many ticks, then draws a frame. `mind` names how it plays. */
  bot?(ticks: number, mind?: string): void;
  /** In a match with a friend: lets the scripted player fly for this page's player. `undrawn` leaves the picture as it is. */
  autopilot?(mind: string, undrawn?: boolean): void;
  /** Plays the scripted match in this browser and returns its hashes. */
  match?(): Promise<string[]>;
  warnings: string[];
}
// The match draws nothing, so it is there from the start, even in a browser with no WebGL.
const hook: TestHook = { ready: false, info: { engine: ENGINE_VERSION }, warnings: [], match: playMatch };
(globalThis as { __engineTest?: TestHook }).__engineTest = hook;

const params = new URLSearchParams(location.search);
const manual = params.get('loop') === 'manual';
const menus = params.get('menus') === null ? !manual : params.get('menus') === '1';

const input = inputPlugin();
const saves = saveSlots({ game: HEADLESS.id });
const ui = uiPlugin({ input, saves });
const effects = effectsPlugin();
const bad = params.get('net')?.split(',').map(Number);
const friend = friendClient(ui, {
  rooms: params.get('rooms') ?? '',
  direct: params.get('direct') !== '0',
  ...(bad?.length === 3 && bad.every(Number.isFinite) ? { trouble: { delay: bad[0]!, uneven: bad[1]!, loss: bad[2]! } } : {}),
});
const together = (): boolean => friend.together;
const flight = flightClient(input, ui, effects, () => friend.outbox);
const procgen = procgenPlugin({
  worker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'generate' }),
});
const audio = audioPlugin({ ui, procgen });
const budgets = budgetOverlay();
const panel = replayPanel({ game: HEADLESS.id });

const r = (n: number): number => Math.round(n * 1000) / 1000;

function report(engine: Engine): void {
  const world = engine.world;
  const eye = engine.camera.position;
  const land = world.resource(LandRef).grid;
  const home = castleOf(world, world.get(myWizard(world), Wizard)?.player ?? 0);
  const me = myWizard(world);
  const hands = world.get(me, Hands);
  const at = world.get(me, Transform)?.position;
  hook.info = {
    engine: ENGINE_VERSION,
    level: engine.level,
    tick: world.tick,
    // Hashing the whole state costs time, so only a stepped page does it.
    ...(manual ? { hash: engine.sim.hash() } : {}),
    paused: engine.paused,
    ui: { state: ui.state },
    camera: [r(eye.x), r(eye.y), r(eye.z)],
    view: engine.cameras.active,
    player: at === undefined ? null : [r(at.x), r(at.y), r(at.z)],
    middle: land?.groundAt(0, 0) ?? null,
    edited: world.resource(LandEdits).chunks.length,
    mana: totalMana(world),
    castle: home === undefined ? null : { level: home.castle.level, banked: world.need(home.e, Purse).mana },
    winner: goalOf(world).winner,
    health: world.get(me, Life)?.points ?? null,
    hands: hands === undefined ? null : [hands.left, hands.right],
    waiting: flight.waiting,
    generated: procgen.last?.stats() ?? null,
    stats: engine.stats(),
    sound: { ...audio.stats(), track: audio.track, enabled: audio.enabled },
    friend: friend.state(),
    budget: budgets.state ?? null,
  };
}

async function start(): Promise<void> {
  const invited = invitedTo(location.hash);
  if (invited !== '' && isPhone()) {
    showPhonePage(content, invited);
    return;
  }
  if (manual) document.querySelector<HTMLElement>('#view')!.classList.add('fixed');
  const engine = await createEngine({
    canvas: document.querySelector<HTMLElement>('#view')!,
    content,
    // Order matters: input before what reads it, and flight before the ui, whose HUD shows its values. The sound comes after the ui, whose settings it reads.
    plugins: [scenePlugin, budgets, panel, saves, procgen, effects, game, input, flight, chosenDifficulty(ui, together), ui, friend, audio, hearing(ui, audio), menuDress(ui, audio), savedGames(ui, saves, together), artgenPlugin()],
    seed: HEADLESS.seed,
    loop: manual ? 'manual' : 'auto',
    assetBase: `${import.meta.env.BASE_URL}assets/`,
    warn: (m) => { hook.warnings.push(m); console.warn(m); },
  });

  if (menus) {
    await ui.boot();
    if (invited !== '') friend.invite(invited);
  } else {
    await ui.play(params.get('level') ?? undefined);
  }

  hook.step = (ticks, alpha = 0) => {
    engine.advance(ticks, alpha);
    report(engine);
  };
  hook.bot = (ticks, mind) => {
    for (let i = 0; i < ticks && !engine.paused; i++) {
      playAsBot(engine.sim, 0, mind);
      engine.sim.tick();
    }
    engine.advance(0);
    report(engine);
  };
  hook.autopilot = (mind, undrawn) => {
    friend.autopilot = mind;
    if (undrawn !== true) return;
    // Everything but the drawing itself, which software drawing is too slow for.
    engine.renderer.render = () => {};
  };
  hook.bundle = () => panel.bundle();
  hook.restart = () => ui.restart();
  // Saving a KDL file sends the new content to the running game.
  if (import.meta.hot) {
    import.meta.hot.on('display-engine:content', (data: CompiledContent) => {
      if (reloadContent(engine.sim, data).needsPageReload) location.reload();
    });
  }
  engine.advance(0);
  report(engine);
  if (!manual) setInterval(() => report(engine), 250);
  hook.ready = true;
}

start().catch((err: unknown) => {
  hook.error = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  console.error(err);
});
