// Shows and says what happened in the last ticks: bursts, lightning, dust over a burrower's tunnel, captions, and the end screens.

import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Vector3 } from 'three';
import { Transform } from 'display-engine/core';
import { type EffectsPlugin } from 'display-engine/effects';
import { type Engine } from 'display-engine/render';
import { ScreenKind, type UiPlugin } from 'display-engine/ui';
import { BoltHit, Mirrored } from '../sim/bolts.ts';
import { Burrower, Surfaced } from '../sim/burrower.ts';
import { Castle, CastleRaised, castleOf, Crushed, hasLevel, manaFor } from '../sim/castle.ts';
import { CinderwingHunts, CinderwingLost } from '../sim/cinderwing.ts';
import { BalloonLost, Slain } from '../sim/death.ts';
import { ArcStruck, Grappled, Siphoned } from '../sim/duel.ts';
import { EruptionComing } from '../sim/eruption.ts';
import { BalanceNear, BalanceRestored, goalOf } from '../sim/goal.ts';
import { Hurt, Shrugged } from '../sim/harm.ts';
import { Eaten, EggHatched, EggsLaid } from '../sim/hoarder.ts';
import { LandRef } from '../sim/land.ts';
import { NOBODY } from '../sim/mana.ts';
import { MawGathers } from '../sim/maw.ts';
import { drained, Mirage, MirageCame } from '../sim/mirage.ts';
import { raidOf, Rival } from '../sim/mind.ts';
import { ShotHit, ShotKind } from '../sim/shots.ts';
import { CastleShaken } from '../sim/shaping.ts';
import { CastleBroken, CastleHurt } from '../sim/siege.ts';
import { RockLanded, StormStruck } from '../sim/sky.ts';
import { isAsleep, Sleeper, SleeperSettled, SleeperWoke } from '../sim/sleeper.ts';
import { Hands, SpellKind } from '../sim/spells.ts';
import { isUnvisited, Stone, StoneVisited } from '../sim/stones.ts';
import { TideRises, TideStands } from '../sim/tide.ts';
import { HouseClaimed, HouseLost, HouseWavers } from '../sim/village.ts';
import { UndeadFell, UndeadRose } from '../sim/undead.ts';
import { Body, isUnseen, Refused, spellLevel, Wizard, WizardBack, WizardFell, WizardHome } from '../sim/wizard.ts';
import { nameOf, raidersAt, type Panel } from './panel.ts';

/** Corners of a flash of lightning, how many flashes there can be at once, and the ticks that each shows. */
const CORNERS = 9, FLASHES = 6, SHOWN = 6;
/** Ticks between two captions about the same danger. */
const AGAIN = 900;
/** Metres at which a stone's hum or smoke is noticed, and at which a cloak shimmers. Metres at which a sleeper's smoke is. */
const NOTICED = 95, SHIMMERS = 28, SMOKES = 170;

export interface Happenings {
  /** Once a frame, after the ticks. */
  frame(): void;
  startAfresh(): void;
  dispose(): void;
}

export function happenings(e: Engine, ui: UiPlugin, effects: EffectsPlugin, panel: Panel, playerNumber: () => number, endings: () => { won: string; lost: string } | undefined): Happenings {
  /** The screen to open at the end of the frame, once the last tick is drawn. */
  let ending = '';
  let warned: Record<string, number> = {};
  let drawn = -1;
  /** The rivals on their way to the player's castle, and when that was last looked at. */
  let raiding: number[] = [], looked = -1;
  const place = new Vector3();
  const flashes = Array.from({ length: FLASHES }, () => {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(CORNERS * 3), 3));
    const line = new Line(geometry, new LineBasicMaterial({ color: 0xf0ecff, transparent: true, fog: false }));
    line.frustumCulled = false;
    line.visible = false;
    e.scene.add(line);
    return { line, until: 0 };
  });
  let next = 0;
  /** The beams of grapples, one for each wizard who is held, and of mirages that drain a wizard. */
  const beams = Array.from({ length: 6 }, () => {
    const line = new Line(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3)),
      new LineBasicMaterial({ transparent: true, fog: false }));
    line.frustumCulled = false;
    line.visible = false;
    e.scene.add(line);
    return line;
  });

  const play = (effect: string, at: { x: number; y: number; z: number }): void => {
    if (effect !== '') effects.play(effect, 0, place.set(at.x, at.y, at.z).clone());
  };
  const ofSpell = (spell: string): string => (e.content.has(SpellKind, spell) ? e.content.get(SpellKind, spell).effect : '');
  const mine = (player: number): boolean => player === playerNumber();
  /** Says something, but not again within half a minute. */
  const warn = (id: string, extra: Record<string, string | number> = {}): void => {
    // Each rival is a danger of its own.
    const key = `${id} ${extra['rival'] ?? ''}`;
    if (e.world.tick < (warned[key] ?? 0)) return;
    warned[key] = e.world.tick + AGAIN;
    ui.caption(id, 5, extra);
  };

  const rival = (player: number): string => ui.text(nameOf(e.world, player));
  const wizardOf = (player: number): number => e.world.query(Wizard).entities().find((w) => e.world.need(w, Wizard).player === player) ?? 0;

  const flash = (from: Vector3, to: Vector3): void => {
    const f = flashes[next = (next + 1) % FLASHES]!;
    const at = f.line.geometry.getAttribute('position');
    for (let i = 0; i < CORNERS; i++) {
      const k = i / (CORNERS - 1), off = i === 0 || i === CORNERS - 1 ? 0 : 2.6;
      at.setXYZ(i, from.x + (to.x - from.x) * k + (Math.random() - 0.5) * off * 2, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k + (Math.random() - 0.5) * off * 2);
    }
    at.needsUpdate = true;
    f.line.visible = true;
    f.until = e.world.tick + SHOWN;
  };

  const listening = [
    e.sim.on(BoltHit, (hit) => play(ofSpell(hit.spell), hit.at)),
    e.sim.on(ShotHit, (hit) => play(e.content.get(ShotKind, hit.shot).effect, hit.at)),
    e.sim.on(RockLanded, (hit) => play(ofSpell(hit.spell), hit.at)),
    e.sim.on(StormStruck, (hit) => {
      flash(hit.from as Vector3, hit.at as Vector3);
      play(ofSpell(hit.spell), hit.at);
    }),
    e.sim.on(ArcStruck, ({ from, at }) => flash(from as Vector3, at as Vector3)),
    e.sim.on(Mirrored, ({ at }) => play('mirror-turns', at)),
    e.sim.on(Grappled, ({ player, by }) => { if (mine(player)) ui.caption(by === NOBODY ? 'maw-seizes' : 'you-are-grappled', 4, { rival: rival(by) }); }),
    e.sim.on(Siphoned, ({ player, by, mana, from, at }) => {
      flash(from as Vector3, at as Vector3);
      if (mine(player)) ui.caption('you-are-siphoned', 4, { mana: Math.round(mana), rival: rival(by) });
      if (mine(by)) ui.caption('you-siphoned', 3, { mana: Math.round(mana) });
    }),
    e.sim.on(EruptionComing, ({ castle }) => { if (mine(castle)) ui.caption('firemount-coming', 5); }),
    e.sim.on(WizardHome, ({ from, at }) => {
      play('home-flash', from);
      play('home-flash', at);
    }),
    e.sim.on(StoneVisited, ({ player, gives, spell, at }) => {
      play('stone-wakes', { ...at, y: at.y + 4 });
      if (!mine(player)) return;
      if (gives !== 'spell') {
        ui.caption(`stone-${gives}`, 5);
        return;
      }
      const { name, level } = e.content.get(SpellKind, spell), wizard = wizardOf(player);
      const place = e.world.need(wizard, Hands).knows.indexOf(spell), key = String((place + 1) % 10);
      if (spellLevel(e.world, wizard) < level) ui.caption('stone-taught-locked', 6, { name: ui.text(name), level });
      else ui.caption('stone-taught', 6, { name: ui.text(name), key: ui.text(place < 10 ? 'key-once' : 'key-twice', { key }) });
    }),
    e.sim.on(Surfaced, ({ at }) => play('burrower-surfaces', at)),
    e.sim.on(Crushed, ({ owner, at }) => {
      play('crushed', at);
      if (mine(owner)) ui.caption('creature-crushed', 3);
    }),
    e.sim.on(Slain, ({ mana, at }) => { if (mana > 0) play('slain', at); }),
    e.sim.on(Shrugged, ({ by, at }) => {
      play('shrugs', at);
      if (mine(by)) warn('warden-shrugs');
    }),
    e.sim.on(Eaten, ({ owner, at }) => {
      play('claim-hit', at);
      if (mine(owner)) warn('mana-eaten');
    }),
    e.sim.on(EggsLaid, ({ at }) => play('egg-hatches', at)),
    e.sim.on(EggHatched, ({ at }) => play('egg-hatches', at)),
    e.sim.on(MirageCame, ({ from, at }) => {
      play('mirage-comes', { ...from, y: from.y + 2 });
      play('mirage-comes', { ...at, y: at.y + 3 });
    }),
    e.sim.on(HouseClaimed, ({ player, from, at }) => {
      play('claim-hit', { ...at, y: at.y + 6 });
      if (mine(player)) ui.caption('house-claimed', 4);
      else if (mine(from)) warn('house-taken', { rival: rival(player) });
    }),
    e.sim.on(HouseWavers, ({ player, left, at }) => {
      play('claim-hit', { ...at, y: at.y + 6 });
      if (mine(player)) ui.caption('house-wavers', 2, { left });
    }),
    e.sim.on(HouseLost, ({ owner, flooded, mana, at }) => {
      play(flooded ? 'house-drowns' : 'house-burns', { ...at, y: at.y + 4 });
      if (mine(owner)) ui.caption(flooded ? 'house-drowned' : 'house-burned', 5, { mana });
    }),
    e.sim.on(UndeadRose, ({ owner, count, house, at }) => {
      play(owner === NOBODY && !house ? 'drowned-rise' : 'undead-rise', { ...at, y: e.world.resource(LandRef).grid?.surfaceAt(at.x, at.z) ?? at.y });
      if (owner === NOBODY) ui.caption(house ? 'drowned-multiply' : 'drowned-rise', 6);
      else if (mine(owner)) ui.caption(house ? 'dead-multiply' : 'dead-rise', 4, { count });
      else if (!house) ui.caption('rival-dead-rise', 5, { rival: rival(owner) });
    }),
    e.sim.on(TideRises, ({ left }) => ui.caption(left === 0 ? 'tide-rises-last' : 'tide-rises', 7, { left })),
    e.sim.on(TideStands, ({ left }) => ui.caption(left === 0 ? 'tide-stands-last' : 'tide-stands', 5, { left })),
    e.sim.on(UndeadFell, ({ at }) => play('undead-falls', at)),
    e.sim.on(MawGathers, ({ from, at }) => {
      play('maw-gathers', from);
      play('maw-mark', at);
    }),
    e.sim.on(CinderwingHunts, ({ player, balloon }) => { if (mine(player)) warn(balloon ? 'cinderwing-hunts' : 'cinderwing-comes'); }),
    e.sim.on(CinderwingLost, ({ player, at }) => {
      play('cinderwing-lost', at);
      if (mine(player)) ui.caption('cinderwing-lost', 4);
    }),
    e.sim.on(SleeperWoke, ({ at }) => {
      play('sleeper-wakes', at);
      ui.caption('sleeper-wakes', 6);
    }),
    e.sim.on(SleeperSettled, ({ at }) => {
      play('burrower-surfaces', at);
      ui.caption('sleeper-settles', 5);
    }),
    e.sim.on(CastleRaised, (raised) => {
      play(ofSpell('keepstone'), raised.at);
      if (mine(raised.owner)) ui.caption(raised.level === 1 ? 'castle-built' : `castle-grew-${raised.level}`, 4);
    }),
    e.sim.on(CastleBroken, ({ owner, level, spilled, at }) => {
      play('castle-breaks', { ...at, y: at.y + 6 });
      ui.caption(`${mine(owner) ? 'castle' : 'rival'}-${level === 0 ? 'fell' : 'broke'}`, 6, { level, spilled, rival: rival(owner) });
    }),
    // The ground that the castle covers does not move, so earth flies up to show that the spell struck.
    e.sim.on(CastleShaken, ({ at }) => play('burrower-surfaces', at)),
    e.sim.on(CastleHurt, ({ owner }) => { if (mine(owner)) warn('castle-hurt'); }),
    e.sim.on(BalloonLost, ({ owner, mana, at }) => {
      play('wizard-falls', at);
      if (mine(owner)) warn(mana > 0 ? 'balloon-lost-cargo' : 'balloon-lost', { mana });
    }),
    e.sim.on(Hurt, ({ target, amount }) => {
      if (amount > 0 && mine(e.world.get(target, Wizard)?.player ?? -2)) panel.hurt(0.08 + amount / 80);
    }),
    e.sim.on(WizardFell, ({ player, at }) => {
      play('wizard-falls', at);
      ui.caption(mine(player) ? 'you-fell' : 'rival-fell-down', 5, { rival: rival(player) });
    }),
    e.sim.on(WizardBack, ({ player, at }) => { if (mine(player)) play('wizard-falls', at); }),
    e.sim.on(BalanceNear, ({ player, mana }) => { if (!mine(player)) ui.caption('rival-near', 8, { mana, target: goalOf(e.world).target, rival: rival(player) }); }),
    e.sim.on(Refused, ({ player, spell, why }) => {
      if (!mine(player)) return;
      const level = (castleOf(e.world, player)?.castle.level ?? 0) + 1;
      ui.caption(`refused-${why}`, 3, {
        needs: hasLevel(e.world, level) ? manaFor(e.world, level) : 0,
        level: e.content.has(SpellKind, spell) ? e.content.get(SpellKind, spell).level : 0,
      });
    }),
    e.sim.on(BalanceRestored, ({ player }) => {
      const seconds = Math.round(goalOf(e.world).wonAt * e.world.dt);
      ui.values.set('minutes', Math.floor(seconds / 60));
      ui.values.set('seconds', seconds % 60);
      ui.values.set('winner', rival(player));
      const own = `won-${e.level}`, screens = endings();
      if (screens !== undefined) { ending = mine(player) ? screens.won : screens.lost; return; }
      ending = !mine(player) ? 'lost' : e.content.has(ScreenKind, own) ? own : 'won';
    }),
  ];

  /** Marks that last: dust over a tunnel, and the light of the spells that wizards cast on themselves. */
  const trails = (): void => {
    const { world } = e, land = world.resource(LandRef).grid;
    if (land === undefined || Math.floor(world.tick / 3) === drawn) return;
    drawn = Math.floor(world.tick / 3);
    for (const b of world.query(Burrower)) {
      if (world.need(b, Burrower).isUp) continue;
      const { x, z } = world.need(b, Transform).position;
      play('burrower-dust', { x, y: land.groundAt(x, z), z });
    }
    for (const s of world.query(Sleeper)) {
      if (!isAsleep(world, s)) continue;
      const { x, z } = world.need(s, Transform).position;
      play('sleeper-smoke', { x, y: land.groundAt(x, z), z });
    }
    for (const w of world.query(Body, Transform)) {
      const body = world.need(w, Body), at = world.need(w, Transform).position;
      if (world.has(w, Wizard) && isUnseen(world, w, playerNumber())) {
        const me = world.get(wizardOf(playerNumber()), Transform)?.position;
        if (me !== undefined && Math.hypot(at.x - me.x, at.z - me.z) < SHIMMERS) play('cloak-shimmer', { ...at, y: at.y + 0.8 });
        continue;
      }
      if (world.tick < body.windUntil) play('wind-trail', at);
      if (world.tick < body.mendUntil) play('mend-glow', { ...at, y: at.y + 1 });
    }
  };

  /** Joins each wizard who is held or drained to who does it, where both are drawn. */
  const drawBeams = (): void => {
    for (const line of beams) line.visible = false;
    let used = 0;
    const join = (a: number, b: number, up: number, color: number): void => {
      const from = e.views.rootOf(a)?.position, to = e.views.rootOf(b)?.position, line = beams[used];
      if (from === undefined || to === undefined || line === undefined) return;
      used += 1;
      const at = line.geometry.getAttribute('position');
      at.setXYZ(0, from.x, from.y + up, from.z);
      at.setXYZ(1, to.x, to.y + 0.5, to.z);
      at.needsUpdate = true;
      line.material.color.setHex(color);
      line.visible = true;
    };
    for (const w of e.world.query(Body)) {
      const { heldUntil, heldBy } = e.world.need(w, Body);
      if (e.world.tick < heldUntil) join(heldBy, w, 1, 0x7fe09a);
    }
    for (const m of e.world.query(Mirage)) {
      const victim = drained(e.world, m);
      if (victim === 0) continue;
      join(m, victim, 3, 0x9fd0ff);
      if (mine(e.world.get(victim, Wizard)?.player ?? -2)) warn('mirage-drains');
    }
  };

  /** Says what a stone of danger gives away, to a careful player who comes near but not too near. */
  const readStones = (): void => {
    const { world } = e, me = wizardOf(playerNumber());
    if (me === 0 || world.resource(LandRef).grid === undefined) return;
    const here = world.need(me, Transform).position;
    for (const s of world.query(Stone)) {
      const { gives } = world.need(s, Stone), at = world.need(s, Transform).position;
      if (gives === 'spell' || !isUnvisited(world, s, me) || Math.hypot(at.x - here.x, at.z - here.z) > NOTICED) continue;
      warn(gives === 'ambush' ? 'stone-hums' : 'stone-smokes');
    }
  };

  /** Warns a player who comes near a mountain that smokes. */
  const readMountain = (): void => {
    const { world } = e, here = world.get(wizardOf(playerNumber()), Transform)?.position;
    if (here === undefined) return;
    for (const s of world.query(Sleeper)) {
      const at = world.need(s, Transform).position;
      if (isAsleep(world, s) && Math.hypot(at.x - here.x, at.z - here.z) < SMOKES) warn('sleeper-near');
    }
  };

  /** Warns a player when a rival sets out for their castle, and when one is there. */
  const watchRaids = (): void => {
    const { world } = e, here = raidersAt(world, playerNumber());
    for (const r of here) warn('raid-warning', { rival: rival(world.need(r, Wizard).player) });
    const beat = Math.floor(world.tick / 15);
    if (beat === looked || world.resource(LandRef).grid === undefined || goalOf(world).winner >= 0) return;
    looked = beat;
    const coming: number[] = [];
    for (const r of world.query(Rival, Wizard)) {
      const { player } = world.need(r, Wizard), target = raidOf(world, r);
      if (mine(player) || isUnseen(world, r, playerNumber()) || target === 0 || !mine(world.need(target, Castle).owner)) continue;
      coming.push(r);
      if (!raiding.includes(r) && !here.includes(r)) warn('raid-coming', { rival: rival(player) });
    }
    raiding = coming;
  };

  return {
    frame() {
      drawBeams();
      readStones();
      readMountain();
      if (!e.paused) trails();
      for (const f of flashes) if (f.line.visible && e.world.tick >= f.until) f.line.visible = false;
      watchRaids();
      if (ending !== '') ui.open(ending);
      ending = '';
    },
    startAfresh() {
      ending = '';
      warned = {};
      drawn = -1;
      raiding = [];
      looked = -1;
      for (const f of flashes) f.line.visible = false;
    },
    dispose() {
      for (const stop of listening) stop();
      for (const line of [...flashes.map((f) => f.line), ...beams]) {
        line.removeFromParent();
        line.geometry.dispose();
        line.material.dispose();
      }
    },
  };
}
