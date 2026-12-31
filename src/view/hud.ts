// Fills the texts over play: the wizard, their castle, the way to what matters, and a hint for what to do next. A map takes over the
// last two in phase 3.

import { Transform, type World } from 'display-engine/core';
import { type Engine } from 'display-engine/render';
import { type UiPlugin } from 'display-engine/ui';
import { Life } from '../sim/bolts.ts';
import { castleOf, groundOf, hasLevel, manaFor } from '../sim/castle.ts';
import { Carpet } from '../sim/flight.ts';
import { goalOf } from '../sim/goal.ts';
import { LandRef } from '../sim/land.ts';
import { Globe, Purse } from '../sim/mana.ts';
import { Hands, SpellKind } from '../sim/spells.ts';
import { Caster, mostMana, Wizard } from '../sim/wizard.ts';
import { type Look } from './aim.ts';

/** Arrows by eighths of a turn to the right from straight ahead. */
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

interface Place { x: number; z: number }

/** How far a place is, and an arrow toward it from the way the player looks. */
function wayTo(from: Place, to: Place, yaw: number): { metres: number; arrow: string } {
  const dx = to.x - from.x, dz = to.z - from.z;
  // Yaw grows to the left, seen from above.
  const right = yaw - Math.atan2(dx, dz);
  const eighth = ((Math.round(right / (Math.PI / 4)) % 8) + 8) % 8;
  return { metres: Math.round(Math.hypot(dx, dz)), arrow: ARROWS[eighth]! };
}

function nearestPrey(world: World, from: Place): Place | undefined {
  let best: Place | undefined, least = Infinity;
  for (const e of world.query(Life)) {
    const { position } = world.need(e, Transform), d = Math.hypot(position.x - from.x, position.z - from.z);
    if (d < least) { best = position; least = d; }
  }
  return best;
}

function hintFor(world: World, player: number): string {
  const goal = goalOf(world);
  if (goal.target === 0) return 'hint-practice';
  if (goal.winner >= 0) return 'hint-won';
  const home = castleOf(world, player);
  if (home === undefined) return 'hint-build';
  const next = home.castle.level + 1;
  if (hasLevel(world, next) && world.need(home.e, Purse).mana >= manaFor(world, next)) return 'hint-grow';
  if (world.query(Globe).entities().some((e) => world.need(e, Globe).owner !== player)) return 'hint-claim';
  return world.query(Life).size > 0 ? 'hint-hunt' : 'hint-wait';
}

export function fillHud(engine: Engine, ui: UiPlugin, e: number, look: Look, delay: number): void {
  const { world, content } = engine;
  const carpet = world.get(e, Carpet), at = world.get(e, Transform)?.position;
  if (carpet === undefined || at === undefined || world.resource(LandRef).grid === undefined) return;
  const { player } = world.need(e, Wizard);
  const caster = world.get(e, Caster), home = castleOf(world, player), { target } = goalOf(world);

  ui.values.set('status', caster !== undefined
    ? ui.text('status-caster', { mana: Math.floor(caster.mana), most: mostMana(world, e) })
    : ui.text('status-flight', {
      speed: Math.round(Math.hypot(carpet.velocity.x, carpet.velocity.z)),
      height: Math.round(at.y - groundOf(world).surfaceAt(at.x, at.z)),
      delay,
    }));
  const banked = home === undefined ? 0 : world.need(home.e, Purse).mana;
  ui.values.set('banked', banked);
  ui.values.set('balance', target === 0 ? ui.text('balance-practice')
    : home === undefined ? ui.text('balance-none', { target }) : ui.text('balance-castle', { level: home.castle.level, banked, target }));

  const prey = nearestPrey(world, at);
  ui.values.set('way', [
    ...(home === undefined ? [] : [ui.text('way-castle', wayTo(at, home.at, look.yaw))]),
    ...(prey === undefined ? [] : [ui.text('way-shoal', wayTo(at, prey, look.yaw))]),
  ].join(' · ') || '–');

  const hands = world.get(e, Hands);
  for (const hand of ['left', 'right'] as const) {
    const id = hands?.[hand] ?? '';
    if (!content.has(SpellKind, id)) continue;
    const { name, cost } = content.get(SpellKind, id), spell = ui.text(name);
    ui.values.set(hand, cost > 0 ? ui.text('spell-cost', { spell, cost }) : spell);
  }
  ui.values.set('hint', ui.text(hintFor(world, player)));
}
