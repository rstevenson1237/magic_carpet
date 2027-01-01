// What shows over play: health and spell mana, the mana meter, the map with its standing stones, the spells, and a hint for what to do next. The engine's HUD
// record cannot draw a map, a mark on a bar or a list that changes (see feedback/), so this builds its own elements in the engine's
// overlay, in the colours of the theme. Every text is a text id.

import { Transform, type Entity, type World } from 'display-engine/core';
import { contentOf } from 'display-engine/content';
import { type Engine } from 'display-engine/render';
import { type UiPlugin } from 'display-engine/ui';
import { Balloon } from '../sim/balloons.ts';
import { Castle, castleOf, groundOf, hasLevel, levelRecord, manaFor, mostFor, roomIn, underKeepstone } from '../sim/castle.ts';
import { Carpet } from '../sim/flight.ts';
import { goalOf } from '../sim/goal.ts';
import { Creature, Life } from '../sim/harm.ts';
import { Land } from '../sim/island.ts';
import { LandRef, type LandGrid } from '../sim/land.ts';
import { Globe, NOBODY, Purse } from '../sim/mana.ts';
import { isStranded, Maw } from '../sim/maw.ts';
import { drained, Mirage } from '../sim/mirage.ts';
import { Cinderwing, isSearching } from '../sim/cinderwing.ts';
import { Rival } from '../sim/mind.ts';
import { isAsleep, Sleeper } from '../sim/sleeper.ts';
import { aimAt, costOf, Hands, readyAt, SpellKind } from '../sim/spells.ts';
import { isUnvisited, Stone } from '../sim/stones.ts';
import { nextRise, tideTop, waterline, willFloodAt } from '../sim/tide.ts';
import { Soldier } from '../sim/undead.ts';
import { House } from '../sim/village.ts';
import { Body, Caster, isHeld, isUnseen, mostMana, spellLevel, Wizard } from '../sim/wizard.ts';
import { type Look } from './aim.ts';
import { colorOf } from './owned.ts';

const CSS = `
.game-hud { position: absolute; inset: 0; pointer-events: none; font-size: 0.92em; }
.game-hud[hidden], .game-hud [hidden] { display: none !important; }
.game-hud > div { position: absolute; }
.game-hud .box { background: color-mix(in srgb, var(--ui-panel) 82%, transparent); border-radius: var(--ui-radius); padding: 0.45em 0.7em; }
.game-hud .bar { position: relative; height: 0.7em; background: var(--ui-background); border-radius: 0.35em; margin: 0.15em 0 0.4em; }
.game-hud .bar > i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 0.35em; }
.game-hud .bar > b { position: absolute; top: -0.25em; bottom: -0.25em; width: 0.22em; background: #fff; animation: game-mark 1s steps(2, jump-none) infinite; }
.game-hud .bar > em { position: absolute; top: 0; bottom: 0; background: rgb(255 255 255 / 0.38); border-radius: 0.2em; }
.game-hud .bar.thin { height: 0.3em; margin-top: -0.2em; }
.game-hud .row { display: flex; justify-content: space-between; gap: 1em; }
.game-hud .body { left: 0.6em; top: 0.6em; width: 13em; }
.game-hud .meter { top: 0.6em; left: 50%; transform: translateX(-50%); width: 27em; max-width: 44%; white-space: nowrap; }
.game-hud .map { right: 0.6em; top: 0.6em; width: 12.6em; }
.game-hud .map canvas { width: 100%; display: block; border-radius: 0.3em; }
.game-hud .map p { margin: 0.3em 0 0; font-size: 0.9em; }
.game-hud .spells { bottom: 0.6em; left: 50%; transform: translateX(-50%); display: flex; gap: 0.3em; max-width: 98%; }
.game-hud .spell { position: relative; width: 6.1em; height: 3.2em; box-sizing: border-box; padding: 0.25em 0.4em; overflow: hidden; border: 2px solid transparent; font-size: 0.88em; }
.game-hud .spell > span:first-of-type { white-space: nowrap; }
.game-hud .spell.long > span:first-of-type { font-size: 0.8em; letter-spacing: -0.03em; line-height: 1.5; }
.game-hud .spell small { display: block; color: var(--ui-muted); }
.game-hud .spell small b { color: var(--ui-text); margin-right: 0.5em; }
.game-hud .spell.locked { opacity: 0.45; }
.game-hud .spell.held { border-color: var(--ui-focus); }
.game-hud .spell .wait { position: absolute; left: 0; right: 0; bottom: 0; background: rgb(0 0 0 / 0.55); }
.game-hud .spell .hand { position: absolute; right: 0.25em; bottom: 0.2em; background: var(--ui-focus); color: var(--ui-background); border-radius: 0.25em; padding: 0 0.3em; font-weight: 700; }
.game-hud.two .spells { display: grid; grid-template-columns: repeat(10, auto); }
.game-hud.two .hint { bottom: 7.7em; }
.game-hud.two ~ .de-layer-captions { padding-bottom: 10.6em; }
.game-hud .hint { bottom: 4.6em; left: 50%; transform: translateX(-50%); white-space: nowrap; }
.game-hud .hurt { inset: 0; opacity: 0; box-shadow: inset 0 0 7em 1.5em #d02a1c; }
.game-hud .box { outline: 1px solid color-mix(in srgb, var(--ui-accent) 55%, transparent); outline-offset: -1px; }
.game-hud .bar > i { transition: filter 0.4s; }
.game-hud .bar.flash > i { filter: brightness(1.9); transition: none; }
.game-hud .warn { color: #ffb3a0; font-weight: 700; }
.de-ui .de-layer-captions { padding-bottom: 7.4em; }
@keyframes game-mark { 0% { opacity: 1; } 100% { opacity: 0.25; } }
.de-reduced-motion .game-hud .bar > b { animation: none; }
`;

/** Arrows by eighths of a turn to the right from straight ahead. */
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
/** Pixels along the side of the map's picture. */
const MAP = 256;
/** Metres at which another wizard shows on the map, and metres from a castle at which one is a raid. */
const SEEN = 160, RAID = 130;
/** Metres at which a village house that nobody has claimed is worth a hint. */
const VILLAGE = 130;
/** Metres from a village house at which the Drowned are a danger to it. */
const MARCH = 200;
/** Ticks that a bar flashes, and that a castle which was hit blinks on the map. */
const FLASH = 5, BLINK = 60;
/** Metres at which a great creature is worth a hint. */
const GREAT = 110;

interface Place { x: number; z: number }

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
const far = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.z - b.z);

/** How far a place is, and an arrow toward it from the way the player looks. */
function wayTo(from: Place, to: Place, yaw: number): { metres: number; arrow: string } {
  // Yaw grows to the left, seen from above.
  const right = yaw - Math.atan2(to.x - from.x, to.z - from.z);
  const eighth = ((Math.round(right / (Math.PI / 4)) % 8) + 8) % 8;
  return { metres: Math.round(far(from, to)), arrow: ARROWS[eighth]! };
}

function nearest(world: World, from: Place, among: Iterable<Entity>): Entity {
  let best = 0, least = Infinity;
  for (const e of among) {
    const d = far(from, world.need(e, Transform).position);
    if (d < least) { best = e; least = d; }
  }
  return best;
}

/** The rival wizards who are near a player's castle. */
export function raidersAt(world: World, player: number): Entity[] {
  const home = castleOf(world, player);
  if (home === undefined) return [];
  return world.query(Wizard, Rival).entities().filter((e) =>
    world.need(e, Wizard).player !== player && !isUnseen(world, e, player) && far(world.need(e, Transform).position, home.at) < RAID);
}

/** The text id of what to call a wizard: `who-other` for one that no computer plays. */
export function nameOf(world: World, player: number): string {
  const rival = world.query(Wizard, Rival).entities().find((e) => world.need(e, Wizard).player === player);
  return rival === undefined ? 'who-other' : world.need(rival, Rival).name;
}

/** The player that a creature fights for, or -1. */
const leaderOf = (world: World, e: Entity): number => world.get(e, Soldier)?.owner ?? NOBODY;

/** True when one of the Drowned is out of the sea and near a house. */
function drownedNear(world: World): boolean {
  const houses = world.query(House).entities();
  return world.query(Soldier).entities().some((s) => leaderOf(world, s) === NOBODY && !world.need(s, Creature).hidden
    && houses.some((h) => far(world.need(h, Transform).position, world.need(s, Transform).position) < MARCH));
}

/** True when a stone teaches a wizard a spell that a castle of this level opens. */
function teaches(world: World, stone: Entity, wizard: Entity, level: number): boolean {
  const { gives, spell } = world.need(stone, Stone);
  return gives === 'spell' && isUnvisited(world, stone, wizard) && contentOf(world).content.get(SpellKind, spell).level <= level;
}

/** What to do about the great creature that is near a wizard, or ''. */
function greatHint(world: World, at: Place): string {
  const near = world.query(Creature, Life).entities().filter((c) => far(at, world.need(c, Transform).position) < GREAT);
  if (near.some((c) => world.has(c, Sleeper) && !isAsleep(world, c))) return 'hint-sleeper';
  if (near.some((c) => isSearching(world, c))) return 'hint-cinderwing-lost';
  if (near.some((c) => world.get(c, Cinderwing)?.prey)) return 'hint-cinderwing';
  const maw = near.find((c) => world.has(c, Maw)) ?? 0;
  return maw === 0 ? '' : isStranded(world, maw) ? 'hint-maw-stranded' : 'hint-maw';
}

/** True when a wizard holds Keepstone and looks at a place for a castle that the tide will reach. */
function buildsLow(world: World, e: Entity, look: Look): boolean {
  const { left, right } = world.need(e, Hands), { content } = contentOf(world);
  const stone = [left, right].map((id) => content.get(SpellKind, id)).find((s) => s.does === 'keepstone');
  return stone !== undefined && willFloodAt(world, aimAt(groundOf(world), world.need(e, Transform).position, world.need(e, Carpet).eye, look.yaw, look.pitch, stone.range));
}

function hintFor(world: World, e: Entity, player: number, look: Look): string {
  const goal = goalOf(world);
  if (goal.target === 0) return 'hint-practice';
  if (goal.winner >= 0) return goal.winner === player ? 'hint-won' : 'hint-lost';
  if (isHeld(world, e)) return 'hint-held';
  const home = castleOf(world, player);
  if (home === undefined) return tideTop(world) === 0 ? 'hint-build' : buildsLow(world, e, look) ? 'hint-build-floods' : 'hint-build-tide';
  if (raidersAt(world, player).length > 0) return 'hint-raided';
  const next = home.castle.level + 1;
  if (hasLevel(world, next) && world.need(home.e, Purse).mana >= manaFor(world, next)) return roomIn(world, home.e) === 0 ? 'hint-full' : 'hint-grow';
  const at = world.need(e, Transform).position;
  for (const near of underKeepstone(world, at.x, at.z, 90)) {
    if (!world.has(near, Mirage)) return 'hint-crush';
    if (drained(world, near) === e) return 'hint-mirage';
  }
  const great = greatHint(world, at);
  if (great !== '') return great;
  if (drownedNear(world)) return 'hint-drowned';
  const castle = home.castle.level;
  if (world.query(Stone).entities().some((s) => teaches(world, s, e, castle))) return 'hint-stone';
  if (world.query(House).entities().some((h) => world.need(h, House).owner === NOBODY && far(at, world.need(h, Transform).position) < VILLAGE)) return 'hint-village';
  if (world.query(Globe).entities().some((g) => world.need(g, Globe).owner !== player)) return 'hint-claim';
  if (world.query(Creature, Life).entities().some((c) => leaderOf(world, c) === NOBODY)) return 'hint-hunt';
  return world.query(Castle).size > 1 ? 'hint-raid' : 'hint-wait';
}

export interface Panel {
  fill(e: Entity, look: Look, delay: number): void;
  /** Reddens the edges of the view for a moment. */
  hurt(share: number): void;
  dispose(): void;
}

export function makePanel(engine: Engine, ui: UiPlugin): Panel {
  const { world, content } = engine;
  const doc = ui.root.ownerDocument;
  const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, name = ''): HTMLElementTagNameMap[K] => {
    const made = doc.createElement(tag);
    if (name !== '') made.className = name;
    to.appendChild(made);
    return made;
  };
  const style = add(doc.head, 'style');
  style.textContent = CSS;
  const root = doc.createElement('div');
  root.className = 'game-hud';
  root.hidden = true;
  // Over the engine's HUD and under its captions and menus.
  const hud = ui.root.querySelector('.de-layer-hud');
  ui.root.insertBefore(root, hud?.nextSibling ?? null);

  const red = add(root, 'div', 'hurt');
  const body = add(root, 'div', 'body box'), meter = add(root, 'div', 'meter box'), map = add(root, 'div', 'map box');
  const hint = add(root, 'div', 'hint box'), spells = add(root, 'div', 'spells');
  const canvas = add(map, 'canvas'), ways = add(map, 'p');
  canvas.width = canvas.height = MAP;
  const pen = canvas.getContext('2d')!;

  /** Writes a text only when it changed, since the page would lay it out again. */
  const write = (to: HTMLElement, text: string): void => { if (to.textContent !== text) to.textContent = text; };
  const line = (to: HTMLElement): { name: HTMLElement; value: HTMLElement } => {
    const row = add(to, 'div', 'row');
    return { name: add(row, 'span'), value: add(row, 'span') };
  };
  const bar = (to: HTMLElement, color: string, name = 'bar'): HTMLElement => {
    const fill = add(add(to, 'div', name), 'i');
    fill.style.background = color;
    return fill;
  };
  const share = (fill: HTMLElement, part: number): void => { fill.style.width = `${Math.round(Math.max(0, Math.min(1, part)) * 1000) / 10}%`; };

  const health = line(body), healthBar = bar(body, '#e0604a');
  const mana = line(body), manaBar = bar(body, '#6fb7e8');
  const state = add(body, 'div');

  interface Store { player: number; box: HTMLElement; name: HTMLElement; value: HTMLElement; fill: HTMLElement; band: HTMLElement; walls: HTMLElement; room: HTMLElement; banked: number; grew: number }
  let stores: Store[] = [];
  interface Slot { id: string; box: HTMLElement; sub: HTMLElement; wait: HTMLElement; hand: HTMLElement }
  let slots: Slot[] = [];
  let linePicture: { land: LandGrid; revision: number; at: number; path: Path2D } | undefined;
  let landPicture: { land: LandGrid; revision: number; at: number; image: HTMLCanvasElement } | undefined;
  let glow = 0;

  const lately = (tick: number): boolean => world.tick >= tick && world.tick - tick < FLASH;

  /** One row of the mana meter for each wizard in the level. The mark stands at the target, and the player's own pale band runs from what the next castle
   * level needs to the most that the castle holds. */
  const fillMeter = (player: number): void => {
    const wizards = world.query(Wizard, Caster).entities().map((e) => world.need(e, Wizard).player).sort((a, b) => (a === player ? -1 : b === player ? 1 : a - b));
    if (stores.map((s) => s.player).join() !== wizards.join()) {
      meter.replaceChildren();
      stores = wizards.map((p) => {
        const box = add(meter, 'div'), { name, value } = line(box);
        const fill = bar(box, css(colorOf(world, p)));
        add(fill.parentElement!, 'b').style.left = '92%';
        const band = add(fill.parentElement!, 'em'), walls = bar(box, '#d8cbb0', 'bar thin'), room = add(box, 'div');
        band.hidden = room.hidden = true;
        return { player: p, box, name, value, fill, band, walls, room, banked: 0, grew: -1e6 };
      });
    }
    const { target } = goalOf(world);
    meter.hidden = target === 0;
    for (const s of stores) {
      const home = castleOf(world, s.player);
      const banked = home === undefined ? 0 : world.need(home.e, Purse).mana;
      // It flashes as mana comes in, and the bar of the walls as they are hit.
      if (banked > s.banked) s.grew = world.tick;
      s.banked = banked;
      s.fill.parentElement!.classList.toggle('flash', lately(s.grew));
      s.walls.parentElement!.classList.toggle('flash', home !== undefined && lately(home.castle.hurtAt));
      const who = s.player === player ? 'meter-you' : nameOf(world, s.player);
      write(s.name, `${ui.text(who)} · ${home === undefined ? ui.text('meter-no-castle') : ui.text('meter-castle', { level: home.castle.level })}`);
      write(s.value, ui.text('meter-mana', { banked, target }));
      share(s.fill, (banked / Math.max(1, target)) * 0.92);
      s.walls.parentElement!.hidden = home === undefined;
      if (home !== undefined) share(s.walls, home.castle.health / levelRecord(world, home.castle.level).health);
      if (s.player === player) {
        ui.values.set('banked', banked);
        s.room.hidden = home === undefined;
        s.band.hidden = home === undefined || !hasLevel(world, home.castle.level + 1);
        if (home !== undefined) fillRoom(s, home.castle.level, banked, target);
      }
    }
  };

  /** Shows what a player's own castle needs to grow and the most that it holds. */
  const fillRoom = (s: Store, level: number, banked: number, target: number): void => {
    const needs = manaFor(world, level + 1), most = mostFor(world, level), full = banked >= most;
    const id = !hasLevel(world, level + 1) ? 'meter-grown' : full ? 'meter-full' : banked >= needs ? 'meter-ready' : 'meter-grows';
    write(s.room, ui.text(id, { needs, most }));
    s.room.classList.toggle('warn', id === 'meter-full');
    const along = (mana: number): number => Math.min(100, (mana / Math.max(1, target)) * 92);
    s.band.style.left = `${along(needs)}%`;
    s.band.style.width = `${along(most) - along(needs)}%`;
  };

  const fillSpells = (e: Entity): void => {
    const hands = world.need(e, Hands), caster = world.get(e, Caster), level = spellLevel(world, e);
    if (slots.map((s) => s.id).join() !== hands.knows.join()) {
      spells.replaceChildren();
      root.classList.toggle('two', hands.knows.length > 10);
      slots = hands.knows.map((id, i) => {
        const box = add(spells, 'div', 'spell box'), spell = content.get(SpellKind, id);
        box.style.boxShadow = `inset 0 0.22em 0 ${css(spell.color)}`;
        const wait = add(box, 'div', 'wait');
        add(box, 'span').textContent = ui.text(spell.name);
        box.classList.toggle('long', ui.text(spell.name).length > 12);
        const under = add(box, 'small');
        add(under, 'b').textContent = String((i + 1) % 10).repeat(i < 10 ? 1 : 2);
        return { id, box, wait, sub: add(under, 'span'), hand: add(box, 'span', 'hand') };
      });
    }
    for (const s of slots) {
      const spell = content.get(SpellKind, s.id), cost = costOf(world, e, spell);
      const locked = caster !== undefined && spell.level > level;
      const held = s.id === hands.left ? 'left' : s.id === hands.right ? 'right' : '';
      s.box.classList.toggle('locked', locked || (caster !== undefined && caster.mana < cost));
      s.box.classList.toggle('held', held !== '');
      s.hand.hidden = held === '';
      if (held !== '') write(s.hand, ui.text(`hand-${held}`));
      write(s.sub, locked ? ui.text('spell-locked', { level: spell.level }) : caster === undefined ? '' : ui.text('spell-cost', { cost: Math.ceil(cost) }));
      const left = (readyAt(hands, s.id) - world.tick) * world.dt;
      // Not for the short waits of quick spells, which would only flicker.
      s.wait.style.height = `${left > 0 && spell.wait > 1 ? Math.min(1, left / spell.wait) * 100 : 0}%`;
    }
  };

  /** The land from above, painted again when it changed, a few times a second at most. */
  const landFrom = (land: LandGrid): HTMLCanvasElement => {
    const now = world.tick;
    if (landPicture !== undefined && landPicture.land === land && (landPicture.revision === land.revision || Math.abs(now - landPicture.at) < 12)) return landPicture.image;
    const image = landPicture?.image ?? doc.createElement('canvas');
    image.width = image.height = land.cells;
    const ground = world.query(Land).first();
    const bands = ground === 0 ? [] : world.need(ground, Land).bands;
    const paint = image.getContext('2d')!, picture = paint.createImageData(land.cells, land.cells);
    for (let z = 0; z < land.cells; z++) {
      for (let x = 0; x < land.cells; x++) {
        const i = z * land.posts + x, height = land.heights[i]! / 100;
        let color = 0x35aaa8;
        if (land.wet[i] === 0) {
          color = 0xbfae86;
          for (const band of bands) if (height >= band.at) color = band.color;
        } else if (land.levelAt(i) - land.heights[i]! > 500) {
          color = 0x1a6a8c;
        }
        picture.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], (z * land.cells + x) * 4);
      }
    }
    paint.putImageData(picture, 0, 0);
    landPicture = { land, revision: land.revision, at: now, image };
    return image;
  };

  /** Where the shore will run once the tide has come to its highest, over the land as it is now. */
  const highLine = (land: LandGrid): Path2D | undefined => {
    const wet = waterline(world), now = world.tick;
    if (wet === undefined) return undefined;
    if (linePicture !== undefined && linePicture.land === land && (linePicture.revision === land.revision || Math.abs(now - linePicture.at) < 12)) return linePicture.path;
    const path = new Path2D(), px = MAP / land.cells;
    for (let z = 0; z < land.cells; z++) {
      for (let x = 0; x < land.cells; x++) {
        const i = z * land.posts + x;
        if (wet[i] !== wet[i + 1] || wet[i] !== wet[i + land.posts]) path.rect(x * px, z * px, px, px);
      }
    }
    linePicture = { land, revision: land.revision, at: now, path };
    return path;
  };

  const fillMap = (e: Entity, player: number, yaw: number): void => {
    const land = world.resource(LandRef).grid!;
    pen.drawImage(landFrom(land), 0, 0, MAP, MAP);
    const line = highLine(land);
    if (line !== undefined) {
      pen.fillStyle = '#1f49c8';
      pen.fill(line);
    }
    const to = (v: number): number => ((v + land.size / 2) / land.size) * MAP;
    const dot = (at: Place, r: number, color: string, ring = ''): void => {
      pen.beginPath();
      pen.arc(to(at.x), to(at.z), r, 0, Math.PI * 2);
      pen.fillStyle = color;
      pen.fill();
      if (ring !== '') { pen.strokeStyle = ring; pen.lineWidth = 1; pen.stroke(); }
    };
    const placeOf = (o: Entity): Place => world.need(o, Transform).position;
    // A stone with something left for the player blinks. One of danger looks no different: go and look, and listen.
    for (const s of world.query(Stone)) {
      const { x, z } = placeOf(s), left = isUnvisited(world, s, e);
      pen.save();
      pen.translate(to(x), to(z));
      pen.rotate(Math.PI / 4);
      pen.fillStyle = left ? (world.tick % 24 < 14 ? '#ffffff' : '#7fe3e0') : '#4c5560';
      pen.strokeStyle = '#10252a';
      pen.lineWidth = 1.5;
      const half = left ? 5 : 3;
      pen.fillRect(-half, -half, half * 2, half * 2);
      pen.strokeRect(-half, -half, half * 2, half * 2);
      pen.restore();
    }
    for (const h of world.query(House)) {
      const { x, z } = placeOf(h), { owner } = world.need(h, House);
      pen.fillStyle = owner === NOBODY ? '#e9e4d6' : css(colorOf(world, owner));
      pen.strokeStyle = '#2a1c12';
      pen.lineWidth = 1;
      pen.fillRect(to(x) - 2.5, to(z) - 2.5, 5, 5);
      pen.strokeRect(to(x) - 2.5, to(z) - 2.5, 5, 5);
    }
    // A mountain that smokes: its sleeper does not show, but nobody should wake one without knowing.
    for (const s of world.query(Sleeper)) if (isAsleep(world, s)) dot(placeOf(s), 5, '#8d8a86', '#2a1c12');
    for (const c of world.query(Creature, Life)) {
      const { hostile, hidden } = world.need(c, Creature);
      const leader = leaderOf(world, c);
      if (leader !== NOBODY) dot(placeOf(c), 2.6, css(colorOf(world, leader)), '#f4ecd0');
      else if (!hidden) dot(placeOf(c), hostile ? 4 : 1.8, hostile ? '#ff6a3a' : '#fff6c0', hostile ? '#3a1008' : '');
    }
    for (const g of world.query(Globe)) {
      const { owner } = world.need(g, Globe);
      dot(placeOf(g), 2.4, owner < 0 ? '#ffc933' : css(colorOf(world, owner)), '#241a00');
    }
    for (const b of world.query(Balloon)) dot(placeOf(b), 3, css(colorOf(world, world.need(b, Balloon).owner)), '#ffffff');
    for (const c of world.query(Castle)) {
      const at = placeOf(c), { owner } = world.need(c, Castle), half = 6;
      const struck = owner === player && world.tick >= world.need(c, Castle).hurtAt && world.tick - world.need(c, Castle).hurtAt < BLINK && world.tick % 10 < 5;
      pen.fillStyle = css(colorOf(world, owner));
      pen.strokeStyle = struck ? '#ff2a14' : '#ffffff';
      pen.lineWidth = struck ? 5 : 2;
      pen.fillRect(to(at.x) - half, to(at.z) - half, half * 2, half * 2);
      pen.strokeRect(to(at.x) - half, to(at.z) - half, half * 2, half * 2);
    }
    const here = placeOf(e), raiders = raidersAt(world, player);
    const arrow = (at: Place, way: number, color: string, size: number): void => {
      pen.save();
      pen.translate(to(at.x), to(at.z));
      // Yaw 0 looks along +z, which is down on the map.
      pen.rotate(Math.PI - way);
      pen.beginPath();
      pen.moveTo(0, -size);
      pen.lineTo(size * 0.7, size * 0.8);
      pen.lineTo(0, size * 0.4);
      pen.lineTo(-size * 0.7, size * 0.8);
      pen.closePath();
      pen.fillStyle = color;
      pen.strokeStyle = '#ffffff';
      pen.lineWidth = 1.5;
      pen.fill();
      pen.stroke();
      pen.restore();
    };
    const looksOut = world.tick < (world.get(e, Body)?.lookUntil ?? 0);
    for (const o of world.query(Wizard, Carpet)) {
      const { player: who } = world.need(o, Wizard);
      if (o !== e && !isUnseen(world, o, player) && (looksOut || raiders.includes(o) || far(placeOf(o), here) < SEEN)) arrow(placeOf(o), world.need(o, Carpet).yaw, css(colorOf(world, who)), 8);
    }
    arrow(here, yaw, css(colorOf(world, player)), 9);
    const home = castleOf(world, player);
    if (raiders.length > 0 && home !== undefined) {
      const beat = (world.tick % 24) / 24;
      pen.beginPath();
      pen.arc(to(home.at.x), to(home.at.z), 10 + beat * 16, 0, Math.PI * 2);
      pen.strokeStyle = `rgba(255, 70, 40, ${1 - beat})`;
      pen.lineWidth = 3;
      pen.stroke();
    }
  };

  /** The ways to what matters, which a map alone does not give at a glance. */
  const fillWays = (e: Entity, at: Place, player: number, yaw: number): void => {
    const out: string[] = [];
    const rise = nextRise(world);
    if (rise !== undefined) {
      const seconds = Math.ceil(rise.starts);
      out.push(seconds > 0 ? ui.text('tide-next', { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }) : ui.text('tide-now'));
      out.push(ui.text('tide-line'));
    }
    const home = castleOf(world, player);
    if (home !== undefined) out.push(ui.text('way-castle', wayTo(at, home.at, yaw)));
    const stone = nearest(world, at, world.query(Stone).entities().filter((s) => isUnvisited(world, s, e)));
    if (stone !== 0) out.push(ui.text('way-stone', wayTo(at, world.need(stone, Transform).position, yaw)));
    const prey = nearest(world, at, world.query(Creature, Life).entities().filter((c) => !world.need(c, Creature).hidden && leaderOf(world, c) !== player));
    if (prey !== 0) out.push(ui.text('way-prey', { ...wayTo(at, world.need(prey, Transform).position, yaw), name: ui.text(world.need(prey, Creature).name) }));
    const wild = nearest(world, at, world.query(Soldier).entities().filter((s) => leaderOf(world, s) === NOBODY && !world.need(s, Creature).hidden));
    if (wild !== 0 && wild !== prey) out.push(ui.text('way-prey', { ...wayTo(at, world.need(wild, Transform).position, yaw), name: ui.text('creature-drowned') }));
    const others = world.query(Castle).entities().filter((c) => world.need(c, Castle).owner !== player);
    if (others.length > 0) out.push(ui.text('way-rivals'));
    for (const c of others) {
      const { owner } = world.need(c, Castle);
      out.push(ui.text('way-rival', { ...wayTo(at, world.need(c, Transform).position, yaw), rival: ui.text(nameOf(world, owner)) }));
    }
    ways.style.whiteSpace = 'pre-line';
    write(ways, out.join('\n'));
  };

  return {
    fill(e, look, delay) {
      root.hidden = world.resource(LandRef).grid === undefined || !world.has(e, Carpet) || (ui.state !== 'play' && ui.state !== 'pause');
      if (root.hidden) return;
      const { player } = world.need(e, Wizard), at = world.need(e, Transform).position, carpet = world.need(e, Carpet);
      const life = world.get(e, Life), caster = world.get(e, Caster), state3 = world.get(e, Body);
      health.name.parentElement!.hidden = healthBar.parentElement!.hidden = life === undefined;
      mana.name.parentElement!.hidden = manaBar.parentElement!.hidden = caster === undefined;
      if (life !== undefined) {
        write(health.name, ui.text('hud-health'));
        write(health.value, String(Math.ceil(life.points)));
        share(healthBar, life.points / life.most);
      }
      if (caster !== undefined) {
        const most = mostMana(world, e);
        write(mana.name, ui.text('hud-mana'));
        write(mana.value, ui.text('hud-of', { now: Math.floor(caster.mana), most }));
        share(manaBar, caster.mana / most);
      }
      const seconds = (until: number): number => Math.ceil((until - world.tick) * world.dt);
      const states: string[] = [];
      if (state3 !== undefined) {
        if (world.tick < state3.fallenUntil) states.push(ui.text('state-fallen', { seconds: seconds(state3.fallenUntil) }));
        if (world.tick < state3.wardUntil) states.push(ui.text('state-ward', { seconds: seconds(state3.wardUntil), left: Math.ceil(state3.ward) }));
        if (world.tick < state3.windUntil) states.push(ui.text('state-wind', { seconds: seconds(state3.windUntil) }));
        if (world.tick < state3.mendUntil) states.push(ui.text('state-mend'));
        for (const [until, id] of [[state3.heldUntil, 'state-held'], [state3.mirrorUntil, 'state-mirror'], [state3.cloakUntil, 'state-cloak'],
          [state3.lookUntil, 'state-lookout']] as const) if (world.tick < until) states.push(ui.text(id, { seconds: seconds(until) }));
        if (state3.homeAt > 0) states.push(ui.text('state-home'));
      }
      const dead = world.query(Soldier).entities().filter((s) => leaderOf(world, s) === player);
      if (dead.length > 0) states.push(ui.text('state-dead', { count: dead.length, seconds: seconds(Math.max(...dead.map((s) => world.need(s, Soldier).until))) }));
      if (caster === undefined) {
        states.push(ui.text('status-flight', {
          speed: Math.round(Math.hypot(carpet.velocity.x, carpet.velocity.z)), height: Math.round(at.y - groundOf(world).surfaceAt(at.x, at.z)), delay,
        }));
      }
      write(state, states.join(' · '));
      fillMeter(player);
      fillSpells(e);
      fillMap(e, player, look.yaw);
      fillWays(e, at, player, look.yaw);
      const id = hintFor(world, e, player, look);
      write(hint, ui.text(id));
      hint.classList.toggle('warn', id === 'hint-raided' || id === 'hint-full' || id === 'hint-held' || id === 'hint-lost' || id === 'hint-build-floods');
      glow *= 0.9;
      red.style.opacity = glow < 0.02 ? '0' : glow.toFixed(2);
    },
    hurt(part) { glow = Math.min(0.6, glow + part); },
    dispose() {
      root.remove();
      style.remove();
    },
  };
}
