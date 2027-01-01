// Signs that answer what the player does and warn of what is done to them: stars of light, a cross for a hit, an arc toward whoever struck, smoke
// over a battered castle, and a shake of the view. docs/PLAN.md lists them. They only read the game.

import { AdditiveBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, type Vector3 } from 'three';
import { Transform, type Entity } from 'display-engine/core';
import { type EffectsPlugin } from 'display-engine/effects';
import { type Engine } from 'display-engine/render';
import { type UiPlugin } from 'display-engine/ui';
import { Banked } from '../sim/balloons.ts';
import { Castle, castleHeight, CastleRaised, halfOf, levelRecord } from '../sim/castle.ts';
import { ArcStruck, Siphoned } from '../sim/duel.ts';
import { Creature, Hurt, Life } from '../sim/harm.ts';
import { LandRef } from '../sim/land.ts';
import { SignsKind } from '../sim/looks.ts';
import { Claimed, NOBODY } from '../sim/mana.ts';
import { ShotHit } from '../sim/shots.ts';
import { CastleBroken, CastleHurt } from '../sim/siege.ts';
import { RockLanded, StormStruck } from '../sim/sky.ts';
import { SleeperWoke } from '../sim/sleeper.ts';
import { SpellCast, SpellKind } from '../sim/spells.ts';
import { HouseClaimed } from '../sim/village.ts';
import { isUnseen, Wizard } from '../sim/wizard.ts';
import { colorOf } from './owned.ts';
import { paintStar } from './patterns.ts';
import { type Look } from './aim.ts';

/** Stars and arcs that can show at once. */
const STARS = 14, ARCS = 4;
/** Metres beyond which a star is not worth drawing, and from a wizard within which a blow must have come to be the one that hurt them. */
const SEEN = 260, NEAR = 9;
/** Ticks between two puffs of a castle's smoke, two bursts of its dust, and two showers of mana over it. */
const PUFF = 4, DUST = 5, SHOWER = 10;

interface Place { x: number; y: number; z: number }
const far = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const CSS = `
.game-signs { position: absolute; inset: 0; pointer-events: none; }
.game-signs > * { position: absolute; left: 50%; top: 50%; opacity: 0; }
.game-signs .cross { width: 34px; height: 34px; margin: -17px; background:
  linear-gradient(45deg, transparent 46%, currentColor 46% 54%, transparent 54%), linear-gradient(-45deg, transparent 46%, currentColor 46% 54%, transparent 54%);
  mask: radial-gradient(circle, transparent 7px, #000 8px); color: #fff; }
.game-signs .cross.kill { color: #ffc933; width: 46px; height: 46px; margin: -23px; }
.game-signs .arc { width: 300px; height: 300px; margin: -150px; border-radius: 50%; border: 12px solid transparent; border-top-color: #ff3a24; box-sizing: border-box;
  mask: conic-gradient(from -32deg, transparent, #000 32deg, transparent 64deg); }
.game-signs .faint { inset: 0; box-shadow: inset 0 0 8em 1em #b01410; }
.game-signs .faint.on { opacity: 0.55; animation: game-faint 1.1s ease-in-out infinite; }
@keyframes game-faint { 50% { opacity: 0.18; } }
.de-reduced-motion .game-signs .faint.on { animation: none; opacity: 0.35; }
`;

export interface Signs {
  /** Once a frame, after the ticks. */
  frame(look: Look): void;
  startAfresh(): void;
  dispose(): void;
}

export function makeSigns(e: Engine, ui: UiPlugin, effects: EffectsPlugin, player: () => Entity): Signs {
  const { world } = e, rules = e.content.get(SignsKind, 'default'), doc = ui.root.ownerDocument;
  const mine = (who: number): boolean => who !== NOBODY && who === world.get(player(), Wizard)?.player;
  const here = (): Place | undefined => world.get(player(), Transform)?.position;
  const play = (effect: string, at: Place): void => { effects.play(effect, 0, scratchAt(at)); };
  const scratchAt = (at: Place): Vector3 => e.camera.position.clone().set(at.x, at.y, at.z);

  // Stars of light.
  const painted = paintStar(), map = new DataTexture(new Uint8Array(painted.data.buffer), painted.width, painted.height);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const sheet = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const stars = Array.from({ length: STARS }, () => {
    const mesh = new Mesh(sheet, new MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2, fog: false }));
    mesh.visible = false;
    mesh.renderOrder = 2;
    e.scene.add(mesh);
    return { mesh, from: 0, wide: 1, follows: 0 };
  });
  let nextStar = 0;
  const star = (at: Place, wide: number, color: number, follows: Entity = 0): void => {
    const eye = e.camera.position;
    if (far(at, eye) > SEEN + wide) return;
    const s = stars[nextStar = (nextStar + 1) % STARS]!;
    Object.assign(s, { from: world.tick, wide, follows });
    s.mesh.position.set(at.x, at.y, at.z);
    s.mesh.material.color.setHex(color);
    // Never dark, whatever a wizard's colour, or it could not be seen by day.
    s.mesh.material.color.offsetHSL(0, 0.1, 0.16);
    s.mesh.visible = true;
  };
  const onGround = (at: Place): Place => {
    const land = world.resource(LandRef).grid;
    return { ...at, y: (land?.surfaceAt(at.x, at.z) ?? at.y) + 0.5 };
  };

  // Marks on the screen.
  const style = doc.createElement('style'), root = doc.createElement('div');
  style.textContent = CSS;
  doc.head.appendChild(style);
  root.className = 'game-signs';
  const mark = (name: string): HTMLElement => {
    const made = doc.createElement('div');
    made.className = name;
    root.appendChild(made);
    return made;
  };
  const faint = mark('faint'), cross = mark('cross'), arcs = Array.from({ length: ARCS }, () => ({ box: mark('arc'), from: -1e6, at: { x: 0, y: 0, z: 0 } }));
  ui.root.insertBefore(root, ui.root.querySelector('.de-layer-hud')?.nextSibling ?? null);
  let hitAt = -1e6, killed = false, nextArc = 0;
  const hit = (kill: boolean): void => {
    // A kill still shows when another shot hits just after it.
    killed = kill || (killed && world.tick - hitAt < rules.hitLasts / world.dt);
    hitAt = world.tick;
  };

  /** Blows that struck somewhere in these ticks, and where each came from. The event of a wound does not say. */
  let blows: { at: Place; from: Place }[] = [];
  let wounds: { by: number; amount: number; at: Place }[] = [];
  const findSource = ({ by, at }: { by: number; at: Place }): Place | undefined => {
    const close = blows.filter((b) => far(b.at, at) < NEAR).sort((a, b) => far(a.at, at) - far(b.at, at))[0];
    if (close !== undefined && far(close.from, at) > 0.2) return close.from;
    const striker = by === NOBODY ? undefined : world.query(Wizard).entities().find((w) => world.need(w, Wizard).player === by);
    if (striker !== undefined) return world.need(striker, Transform).position;
    let best: Place | undefined;
    for (const c of world.query(Creature, Transform)) {
      const { hostile, hidden } = world.need(c, Creature), p = world.need(c, Transform).position;
      if (hostile && !hidden && (best === undefined || far(p, at) < far(best, at))) best = p;
    }
    return best;
  };

  const shake = (at: Place, full: number, trauma: number): void => {
    const d = far(at, e.camera.position), share = Math.max(0, Math.min(1, 2 - d / full));
    if (share > 0) e.cameras.shake(trauma * share);
  };
  /** The tick of the last dust from a castle, and of the last shower over one, by its owner. */
  let dusted: Record<number, number> = {}, showered: Record<number, number> = {};
  const castlesOf = (owner: number): Entity[] => world.query(Castle).entities().filter((c) => world.need(c, Castle).owner === owner);

  const listening = [
    e.sim.on(SpellCast, ({ player: who, spell }) => {
      const { wait, color } = e.content.get(SpellKind, spell);
      const caster = world.query(Wizard).entities().find((w) => world.need(w, Wizard).player === who);
      if (wait < rules.slowSpell || caster === undefined || (!mine(who) && isUnseen(world, caster, world.get(player(), Wizard)?.player ?? -1))) return;
      const { x, y, z } = world.need(caster, Transform).position;
      star({ x, y: y - 0.5, z }, rules.castStar, color, caster);
    }),
    e.sim.on(Claimed, ({ player: who, at }) => star(onGround(at), rules.claimStar, colorOf(world, who))),
    e.sim.on(HouseClaimed, ({ player: who, at }) => star(onGround(at), rules.houseStar, colorOf(world, who))),
    e.sim.on(CastleRaised, ({ owner, at }) => star({ ...at, y: at.y + 1 }, rules.castleStar, colorOf(world, owner))),
    e.sim.on(Banked, ({ owner }) => {
      if (world.tick - (showered[owner] ?? -1e6) < SHOWER) return;
      showered[owner] = world.tick;
      for (const c of castlesOf(owner)) {
        const { x, y, z } = world.need(c, Transform).position;
        play('mana-banked', { x, y: y + castleHeight(world, world.need(c, Castle)) * 0.8, z });
      }
    }),
    e.sim.on(ArcStruck, ({ from, at }) => { blows.push({ at, from }); }),
    e.sim.on(Siphoned, ({ from, at }) => { blows.push({ at, from }, { at: from, from: at }); }),
    e.sim.on(StormStruck, ({ from, at }) => { blows.push({ at, from }); }),
    // A shot bursts on the side that it came from.
    e.sim.on(ShotHit, ({ at }) => { blows.push({ at, from: at }); }),
    e.sim.on(RockLanded, ({ at }) => {
      blows.push({ at, from: at });
      shake(at, rules.rockShakes, 0.5);
    }),
    e.sim.on(Hurt, ({ target, by, amount, at }) => {
      if (amount <= 0) return;
      if (target === player()) wounds.push({ by, amount, at });
      else if (mine(by)) {
        const dead = (world.get(target, Life)?.points ?? 0) <= 0;
        hit(dead);
        play(dead ? 'kill-burst' : 'hit-burst', at);
      }
    }),
    e.sim.on(CastleHurt, ({ owner, by, at }) => {
      if (mine(by)) hit(false);
      if (world.tick - (dusted[owner] ?? -1e6) < DUST) return;
      dusted[owner] = world.tick;
      const c = castlesOf(owner)[0];
      if (c === undefined) return;
      // From a wall, on the side that the eye can see.
      const half = halfOf(world, world.need(c, Castle)) * 0.6, eye = e.camera.position, way = Math.atan2(eye.x - at.x, eye.z - at.z) + (Math.random() - 0.5) * 1.6;
      play('castle-dust', { x: at.x + Math.sin(way) * half, y: at.y + 2 + Math.random() * 6, z: at.z + Math.cos(way) * half });
    }),
    e.sim.on(CastleBroken, ({ at }) => shake(at, rules.castleShakes, 0.8)),
    e.sim.on(SleeperWoke, ({ at }) => shake(at, rules.castleShakes, 0.6)),
  ];

  let puffed = 0;
  /** Smoke and fire over castles that have lost much of their health. */
  const smoke = (): void => {
    if (world.tick - puffed < PUFF && world.tick >= puffed) return;
    puffed = world.tick;
    for (const c of world.query(Castle)) {
      const castle = world.need(c, Castle), well = castle.health / levelRecord(world, castle.level).health;
      if (well >= rules.smokes) continue;
      const { x, y, z } = world.need(c, Transform).position, half = halfOf(world, castle) * 0.4, tall = castleHeight(world, castle);
      // The same few places burn, or the whole castle would seem to boil.
      const place = Math.floor(world.tick / PUFF) % 3, turn = place * 2.1 + c;
      const at = { x: x + Math.sin(turn) * half, y: y + tall * (0.35 + place * 0.14), z: z + Math.cos(turn) * half };
      play('castle-smoke', at);
      if (well < rules.burns) play('castle-fire', at);
    }
  };

  const fade = (from: number, lasts: number): number => {
    const k = ((world.tick - from) * world.dt) / lasts;
    return k < 0 || k > 1 ? 0 : 1 - k;
  };

  return {
    frame(look) {
      const at = here();
      root.hidden = at === undefined || (ui.state !== 'play' && ui.state !== 'pause');
      for (const w of wounds) {
        const from = findSource(w);
        if (w.amount >= 8) e.cameras.shake(Math.min(0.4, w.amount / 60));
        if (from === undefined) continue;
        const a = arcs[nextArc = (nextArc + 1) % ARCS]!;
        a.at = { ...from };
        a.from = world.tick;
        // The way from the wizard, kept as a far place so that the arc turns as they do.
        const dx = from.x - w.at.x, dz = from.z - w.at.z, size = Math.hypot(dx, dz) || 1;
        a.at = { x: w.at.x + (dx / size) * 1e4, y: 0, z: w.at.z + (dz / size) * 1e4 };
      }
      wounds = [];
      blows = [];
      if (!e.paused) smoke();
      for (const s of stars) {
        if (!s.mesh.visible) continue;
        const left = fade(s.from, rules.starLasts), k = 1 - left, root3 = s.follows === 0 ? undefined : e.views.rootOf(s.follows)?.position;
        s.mesh.visible = left > 0;
        if (root3 !== undefined) s.mesh.position.set(root3.x, root3.y - 0.5, root3.z);
        s.mesh.scale.setScalar(s.wide * (0.25 + 0.75 * (1 - (1 - k) ** 3)));
        s.mesh.rotation.y = k * 0.9;
        s.mesh.material.opacity = Math.min(1, left * 1.6);
      }
      cross.style.opacity = fade(hitAt, rules.hitLasts) > 0 ? '1' : '0';
      cross.classList.toggle('kill', killed);
      for (const a of arcs) {
        const left = fade(a.from, rules.arcLasts);
        a.box.style.opacity = left.toFixed(2);
        if (left <= 0 || at === undefined) continue;
        // Yaw grows to the left, and a turn on the screen to the right.
        const turn = look.yaw - Math.atan2(a.at.x - at.x, a.at.z - at.z);
        a.box.style.transform = `rotate(${turn.toFixed(3)}rad)`;
      }
      const life = world.get(player(), Life);
      faint.classList.toggle('on', life !== undefined && life.points > 0 && life.points < rules.faint);
    },
    startAfresh() {
      wounds = [];
      blows = [];
      dusted = {};
      showered = {};
      hitAt = -1e6;
      puffed = 0;
      for (const a of arcs) a.from = -1e6;
      for (const s of stars) s.mesh.visible = false;
      // The graphics card lets go of them until the next star.
      sheet.dispose();
      map.dispose();
    },
    dispose() {
      for (const stop of listening) stop();
      for (const s of stars) {
        s.mesh.removeFromParent();
        s.mesh.material.dispose();
      }
      sheet.dispose();
      map.dispose();
      root.remove();
      style.remove();
    },
  };
}
