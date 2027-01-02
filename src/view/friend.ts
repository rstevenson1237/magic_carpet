// A match with a friend, as the page shows it: opening and joining a room, the QR code, what the other player is doing, and the end. The match
// itself is src/net/session.ts, and the way to the other computer src/net/internet.ts.

import { type ClientPlugin, type Engine } from 'display-engine/render';
import { type UiPlugin } from 'display-engine/ui';
import qrcode from 'qrcode-generator';
import { playAsBot } from '../bot.ts';
import { Internet, openRoom } from '../net/internet.ts';
import { troubled, type Link, type Trouble } from '../net/link.ts';
import { Session, type Notice } from '../net/session.ts';
import { type Mood } from '../net/wire.ts';
import { SetDifficulty } from '../sim/difficulty.ts';
import { FriendKind } from '../sim/friend.ts';
import { Rival } from '../sim/mind.ts';
import { Wizard } from '../sim/wizard.ts';
import { type Outbox } from './flight.ts';
import { sitAt } from './me.ts';

const CSS = `
.friend-qr { display: block; width: 13em; height: 13em; margin: 0.6em auto; border-radius: var(--ui-radius); }
.de-ui p.friend-code { text-align: center; font-size: 1.9em; font-weight: 700; letter-spacing: 0.25em; padding-left: 0.25em; user-select: text; }
.de-ui .friend-link, .de-ui .friend-field { box-sizing: border-box; width: 100%; font: inherit; color: var(--ui-text); background: var(--ui-background);
  border: 2px solid var(--ui-muted); border-radius: var(--ui-radius); padding: 0.35em 0.6em; margin: 0.35em 0; }
.de-ui .friend-link { font-size: 0.85em; text-align: center; }
.de-ui .friend-field { text-transform: uppercase; text-align: center; font-size: 1.5em; letter-spacing: 0.25em; }
.de-ui .friend-link:focus, .de-ui .friend-field:focus { outline: none; border-color: var(--ui-focus); }
.de-ui p.friend-status { text-align: center; color: var(--ui-accent); min-height: 1.35em; max-width: 28em; margin: 0.6em auto; }
.de-ui > .friend-notice { inset: auto; top: 24%; left: 50%; transform: translateX(-50%); background: var(--ui-panel); border-radius: var(--ui-radius);
  padding: 0.6em 1.2em; font-size: 1.15em; text-align: center; outline: 1px solid var(--ui-accent); }
.de-ui > .friend-notice.small { top: 5.6em; font-size: 0.9em; padding: 0.25em 0.8em; }
.de-ui > .friend-notice[hidden] { display: none; }
`;

/** Milliseconds between two turns of the match while no picture is drawn, as in a tab that is hidden. */
const IDLE = 100;
/** Letters in a room's code, and what a code looks like (rooms/src/rooms.ts). */
const CODE = /^[A-HJ-NP-Z]{6}$/;
const MINE = 'friend-me';

/** The code in the address of an invitation, or ''. */
export function invitedTo(hash: string): string {
  const code = new URLSearchParams(hash.replace(/^#/, '')).get('join')?.toUpperCase() ?? '';
  return CODE.test(code) ? code : '';
}

/** The address that brings a friend into a room. What follows the # is not sent to the site. */
export function invitation(code: string, site: string, here: Location): string {
  const page = /^https?:$/.test(here.protocol) ? `${here.origin}${here.pathname}` : site;
  return `${page}#join=${code}`;
}

export interface FriendOptions {
  /** Another room server, for checks. Only one on this computer is taken. */
  rooms?: string;
  /** False to send everything through the room. */
  direct?: boolean;
  /** Makes the connection bad, for checks. */
  trouble?: Trouble;
}

export interface FriendClient extends ClientPlugin {
  /** Where this player's commands go while there is a match, else undefined. */
  readonly outbox: Outbox | undefined;
  /** True from the moment that a room is opened or joined until the player leaves. */
  readonly together: boolean;
  /** Shows the invitation of the page's address. */
  invite(code: string): void;
  /** Turns the match by hand, when no picture does it. Returns the first tick that may not run. */
  turn(): number;
  /** How a check's scripted player flies for this player, or '' for the person. */
  autopilot: string;
  /** For checks. */
  state(): Record<string, unknown>;
}

/** List it after `ui`, so that it hears in the same frame what the player did. */
export function friendClient(ui: UiPlugin, options: FriendOptions = {}): FriendClient {
  let engine: Engine | undefined;
  let session: Session | undefined, internet: Internet | undefined;
  let code = '', status = '', trouble = '', again = false, leaving = false;
  /** Raised whenever the player starts or leaves something, so that an answer that comes too late is not taken. */
  let round = 0;
  let turned = -Infinity, flown = -1;
  let notice: HTMLElement | undefined;

  const need = (): Engine => {
    if (engine === undefined) throw new Error('friend: the engine has not started yet');
    return engine;
  };
  const rules = () => need().content.get(FriendKind, 'default');
  const rooms = (): string => (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(options.rooms ?? '') ? options.rooms! : rules().rooms);
  const doc = (): Document => ui.root.ownerDocument;
  const mood = (): Mood => (doc().visibilityState === 'hidden' ? 'hidden' : ui.state === 'play' ? 'play' : again ? 'again' : 'menu');
  /** The screens that an open room belongs to. */
  const inLobby = (): boolean => ui.screens.some((s) => s === 'friend-room' || s === 'friend-joining' || s === 'friend-trouble');

  /** A secret of this tab, with which it gets its seat back after the page is loaded again. */
  const me = (): string => {
    const fresh = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    try {
      const kept = sessionStorage.getItem(MINE) ?? fresh();
      sessionStorage.setItem(MINE, kept);
      return kept;
    } catch { return fresh(); }
  };

  const showCode = (shown: string): void => {
    const { location, history } = globalThis;
    history.replaceState(history.state, '', `${location.pathname}${location.search}${shown === '' ? '' : `#join=${shown}`}`);
  };

  const fail = (why: string): void => {
    trouble = `friend-${why}`;
    ui.open('friend-trouble');
  };

  const outbox: Outbox = {
    get delay() { return session?.delay ?? 0; },
    // While a check's scripted player flies, the person's hands are off.
    give: (type, data) => { if (client.autopilot === '') session?.give(type, data); },
  };

  /** Goes into a room that exists. */
  const enter = (into: string): void => {
    const e = need(), mine = round;
    code = into;
    status = 'friend-status-joining';
    showCode(code);
    const line = internet = new Internet(code, me(), { rooms: rooms(), stun: rules().stun, direct: options.direct ?? true });
    line.onSeat = (seat) => {
      if (mine !== round) return;
      status = seat === 0 ? 'friend-status-waiting' : 'friend-status-meeting';
      sitAt(seat);
      const link: Link = options.trouble === undefined ? line : troubled(line, options.trouble, (ms, then) => { setTimeout(then, ms); }, Math.random);
      session = new Session(link, seat, {
        sim: e.sim,
        now: () => performance.now(),
        async start() {
          again = false;
          const level = String(ui.settings.get('friend-island'));
          await (e.level === level ? ui.restart() : ui.play(level));
          e.sim.send(SetDifficulty, { difficulty: 'fair' });
          e.sim.tick();
        },
        async restore(snapshot, fresh) {
          await e.restore(snapshot);
          // Left while it was loading: the match's island must not stay.
          if (mine !== round) { await ui.boot(); return; }
          if (!fresh) return;
          again = false;
          await ui.play(e.level);
        },
        isComputer: (player) => e.world.query(Wizard, Rival).entities().some((w) => e.world.need(w, Wizard).player === player),
      }, rules(), { build: __BUILD__, content: e.content.hash });
    };
    // Once there is a match, a room that closes matters only when the other player is lost too, and the match says so itself.
    line.onEnd = (why) => { if (mine === round && session?.started !== true) fail(why); };
  };

  const open = async (): Promise<void> => {
    if (rooms() === '') { fail('no-server'); return; }
    const mine = ++round;
    code = '';
    status = 'friend-status-opening';
    ui.open('friend-room');
    try {
      const fresh = await openRoom(rooms());
      if (mine === round) enter(fresh);
    } catch (err) {
      console.warn('no room:', err);
      if (mine === round) fail('unreachable');
    }
  };

  const join = (into: string): void => {
    if (!CODE.test(into)) { status = 'friend-bad-code'; return; }
    if (rooms() === '') { fail('no-server'); return; }
    round += 1;
    ui.open('friend-joining');
    enter(into);
  };

  /** Lets go of the match and the room. */
  const letGo = (): void => {
    round += 1;
    session?.leave();
    internet?.close();
    session = internet = undefined;
    code = status = trouble = '';
    again = false;
    showCode('');
    sitAt(0);
    need().stopAt = null;
  };

  const leave = async (): Promise<void> => {
    if (leaving) return;
    leaving = true;
    const played = session?.started === true;
    letGo();
    // The match's island is not one of the player's own games, so it does not stay loaded.
    try { if (played) await ui.boot(); else ui.menu(); } finally { leaving = false; }
  };

  const copy = (): void => {
    const field = ui.root.querySelector<HTMLInputElement>('.friend-link');
    field?.select();
    navigator.clipboard?.writeText(field?.value ?? '').then(() => ui.caption('friend-copied', 3), () => ui.caption('friend-copy-failed', 4));
  };

  const turn = (): number => {
    const e = need();
    turned = performance.now();
    if (session === undefined) return Infinity;
    const gate = session.update(mood());
    if (client.autopilot !== '' && session.started && e.world.tick !== flown) {
      flown = e.world.tick;
      playAsBot(e.sim, session.seat, client.autopilot, (type, data) => session?.give(type, data));
    }
    if (session.trouble !== '' && !ui.screens.includes('friend-trouble')) fail(session.trouble);
    return gate;
  };

  // -- What the engine's screens cannot hold ------------------------------------------------------------------------

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = ''): HTMLElementTagNameMap[K] => {
    const made = doc().createElement(tag);
    made.className = name;
    made.textContent = text;
    return made;
  };
  const write = (to: HTMLElement | null | undefined, text: string): void => { if (to && to.textContent !== text) to.textContent = text; };

  /** The engine draws a screen anew whenever something on it changes, so this looks in every frame whether its own parts are there. */
  const dress = (): void => {
    const panel = ui.root.querySelector<HTMLElement>('.de-panel[data-screen^="friend-"]');
    if (panel === null) return;
    const before = panel.querySelector('button'), screen = panel.dataset['screen'];
    let line = panel.querySelector<HTMLElement>('.friend-status');
    if (line === null) {
      line = make('p', 'friend-status');
      line.setAttribute('role', 'status');
      panel.insertBefore(line, before);
    }
    if (screen === 'friend-room' && code !== '' && panel.querySelector('.friend-qr') === null) {
      const link = make('input', 'friend-link');
      link.readOnly = true;
      link.value = invitation(code, rules().site, location);
      link.addEventListener('focus', () => link.select());
      panel.insertBefore(drawQr(doc(), link.value), line);
      panel.insertBefore(make('p', 'friend-code', code), line);
      panel.insertBefore(link, line);
    }
    if (screen === 'friend-join' && panel.querySelector('.friend-field') === null) {
      const field = make('input', 'friend-field');
      field.maxLength = 6;
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.setAttribute('aria-label', ui.text('friend-code'));
      // The menus listen to letters too: W and S move through them.
      field.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') join(typed());
        if (!['Escape', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.key)) event.stopPropagation();
      });
      field.addEventListener('input', () => { if (status === 'friend-bad-code') status = ''; });
      panel.insertBefore(field, line);
      field.focus();
    }
    write(line, lineFor(screen ?? ''));
  };
  const typed = (): string => (ui.root.querySelector<HTMLInputElement>('.friend-field')?.value ?? '').trim().toUpperCase();

  const lineFor = (screen: string): string => {
    if (screen === 'friend-trouble') return trouble === '' ? '' : ui.text(trouble);
    if (screen === 'friend-won' || screen === 'friend-lost') return again ? ui.text('friend-again-waits') : session?.theyAreReady ? ui.text('friend-again-asks') : '';
    if (screen === 'friend-room' || screen === 'friend-joining') return ui.text(session?.notice?.kind === 'starting' ? 'friend-status-starting' : status);
    return screen === 'friend-join' && status === 'friend-bad-code' ? ui.text(status) : '';
  };

  /** Says over play what the other player does, and why play waits. */
  const say = (said: Notice | undefined): void => {
    if (notice === undefined) return;
    const shows = said !== undefined && said.kind !== 'meeting' && session?.started === true && (ui.state === 'play' || (ui.state === 'pause' && said.kind !== 'menu' && said.kind !== 'count'));
    notice.hidden = !shows;
    if (!shows) return;
    notice.classList.toggle('small', said.kind === 'alone' || said.kind === 'left');
    write(notice, ui.text(`friend-notice-${said.kind}`, { seconds: said.seconds }));
  };

  const client: FriendClient = {
    name: 'friend',
    requires: ['game', 'ui'],
    autopilot: '',
    get outbox() { return session?.started === true ? outbox : undefined; },
    get together() { return session !== undefined; },
    turn,
    invite(into) {
      code = into;
      ui.open('friend-invited');
    },
    state: () => ({
      code, seat: session?.seat ?? -1, started: session?.started ?? false, way: internet?.way ?? 'none', notice: session?.notice?.kind ?? '',
      agreed: session?.agreed ?? 0, mended: session?.mended ?? 0, alone: session?.alone ?? false, delay: session?.delay ?? 0,
    }),
    client(e) {
      engine = e;
      const { root } = ui, style = root.ownerDocument.createElement('style');
      style.textContent = CSS;
      notice = make('div', 'friend-notice');
      notice.hidden = true;
      notice.setAttribute('role', 'status');
      root.append(style, notice);

      // In a match, the pause menu is the match's own: it has nothing to save, load or start again. Going back from it goes on with play.
      const pause = ui.pause.bind(ui), back = ui.back.bind(ui);
      ui.pause = () => { if (client.outbox === undefined) pause(); else if (ui.state === 'play') ui.open('friend-pause'); };
      ui.back = () => { if (client.outbox !== undefined && ui.state === 'pause' && ui.screens.length <= 2) ui.resume(); else back(); };
      const stops = [
        ui.on('friend-open', () => void open()),
        ui.on('friend-copy', copy),
        ui.on('friend-join', () => join(typed())),
        ui.on('friend-accept', () => join(code)),
        ui.on('friend-again', () => { again = true; }),
        ui.on('friend-leave', () => void leave()),
      ];
      // A tab that is hidden draws nothing, but must still say so to the other player.
      const idle = setInterval(() => { if (session !== undefined && performance.now() - turned > IDLE) turn(); }, IDLE);
      const closes = (): void => session?.leave();
      addEventListener('pagehide', closes);
      return {
        frameStart() {
          if (session !== undefined) e.stopAt = turn();
          // Escape closes the room's screen, and then nobody waits in the room any more.
          if (internet !== undefined && session?.started !== true && ui.state === 'menu' && !inLobby()) letGo();
        },
        frameEnd() {
          dress();
          say(session?.notice);
        },
        dispose() {
          clearInterval(idle);
          removeEventListener('pagehide', closes);
          for (const stop of stops) stop();
          session?.leave();
          internet?.close();
          style.remove();
          notice?.remove();
        },
      };
    },
  };
  return client;
}

/** A QR code as a picture, dark on white with the quiet edge that cameras need. */
function drawQr(document: Document, text: string): SVGSVGElement {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount(), edge = 4, size = count + edge * 2, ns = 'http://www.w3.org/2000/svg';
  let path = '';
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) if (qr.isDark(y, x)) path += `M${x + edge} ${y + edge}h1v1h-1z`;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'friend-qr');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', text);
  for (const [tag, set] of [['rect', { width: size, height: size, fill: '#fff' }], ['path', { d: path, fill: '#000' }]] as const) {
    const part = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(set)) part.setAttribute(name, String(value));
    svg.append(part);
  }
  return svg;
}
