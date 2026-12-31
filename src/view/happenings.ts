// Shows and says what happened in the last ticks: bursts, lightning, dust over a burrower's tunnel, captions, and the end screens.

import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Vector3 } from 'three';
import { Transform } from 'display-engine/core';
import { type EffectsPlugin } from 'display-engine/effects';
import { type Engine } from 'display-engine/render';
import { ScreenKind, type UiPlugin } from 'display-engine/ui';
import { BoltHit } from '../sim/bolts.ts';
import { Burrower, Surfaced } from '../sim/burrower.ts';
import { CastleRaised, castleOf, Crushed, hasLevel, manaFor } from '../sim/castle.ts';
import { BalloonLost } from '../sim/death.ts';
import { BalanceNear, BalanceRestored, goalOf } from '../sim/goal.ts';
import { Hurt } from '../sim/harm.ts';
import { LandRef } from '../sim/land.ts';
import { ShotHit, ShotKind } from '../sim/shots.ts';
import { CastleBroken, CastleHurt } from '../sim/siege.ts';
import { RockLanded, StormStruck } from '../sim/sky.ts';
import { SpellKind } from '../sim/spells.ts';
import { Body, Refused, Wizard, WizardBack, WizardFell } from '../sim/wizard.ts';
import { raiderAt, type Panel } from './panel.ts';

/** Corners of a flash of lightning, how many flashes there can be at once, and the ticks that each shows. */
const CORNERS = 9, FLASHES = 6, SHOWN = 6;
/** Ticks between two captions about the same danger. */
const AGAIN = 900;

export interface Happenings {
  /** Once a frame, after the ticks. */
  frame(): void;
  startAfresh(): void;
  dispose(): void;
}

export function happenings(e: Engine, ui: UiPlugin, effects: EffectsPlugin, panel: Panel, playerNumber: () => number): Happenings {
  /** The screen to open at the end of the frame, once the last tick is drawn. */
  let ending = '';
  let warned: Record<string, number> = {};
  let drawn = -1;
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

  const play = (effect: string, at: { x: number; y: number; z: number }): void => {
    if (effect !== '') effects.play(effect, 0, place.set(at.x, at.y, at.z).clone());
  };
  const ofSpell = (spell: string): string => (e.content.has(SpellKind, spell) ? e.content.get(SpellKind, spell).effect : '');
  const mine = (player: number): boolean => player === playerNumber();
  /** Says something, but not again within half a minute. */
  const warn = (id: string, extra: Record<string, string | number> = {}): void => {
    if (e.world.tick < (warned[id] ?? 0)) return;
    warned[id] = e.world.tick + AGAIN;
    ui.caption(id, 5, extra);
  };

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
    e.sim.on(Surfaced, ({ at }) => play('burrower-surfaces', at)),
    e.sim.on(Crushed, ({ owner, at }) => {
      play('crushed', at);
      if (mine(owner)) ui.caption('creature-crushed', 3);
    }),
    e.sim.on(CastleRaised, (raised) => {
      play(ofSpell('keepstone'), raised.at);
      if (mine(raised.owner)) ui.caption(raised.level === 1 ? 'castle-built' : 'castle-grew', 4, { level: raised.level });
    }),
    e.sim.on(CastleBroken, ({ owner, level, spilled, at }) => {
      play('castle-breaks', { ...at, y: at.y + 6 });
      ui.caption(`${mine(owner) ? 'castle' : 'rival'}-${level === 0 ? 'fell' : 'broke'}`, 6, { level, spilled });
    }),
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
      ui.caption(mine(player) ? 'you-fell' : 'rival-fell-down', 5);
    }),
    e.sim.on(WizardBack, ({ player, at }) => { if (mine(player)) play('wizard-falls', at); }),
    e.sim.on(BalanceNear, ({ player, mana }) => { if (!mine(player)) ui.caption('rival-near', 8, { mana, target: goalOf(e.world).target }); }),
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
      const own = `won-${e.level}`;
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
    for (const w of world.query(Body, Transform)) {
      const body = world.need(w, Body), at = world.need(w, Transform).position;
      if (world.tick < body.windUntil) play('wind-trail', at);
      if (world.tick < body.mendUntil) play('mend-glow', { ...at, y: at.y + 1 });
    }
  };

  return {
    frame() {
      if (!e.paused) trails();
      for (const f of flashes) if (f.line.visible && e.world.tick >= f.until) f.line.visible = false;
      if (raiderAt(e.world, playerNumber()) !== 0) warn('raid-warning');
      if (ending !== '') ui.open(ending);
      ending = '';
    },
    startAfresh() {
      ending = '';
      warned = {};
      drawn = -1;
      for (const f of flashes) f.line.visible = false;
    },
    dispose() {
      for (const stop of listening) stop();
      for (const { line } of flashes) {
        line.removeFromParent();
        line.geometry.dispose();
        line.material.dispose();
      }
    },
  };
}
