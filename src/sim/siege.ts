// Attack and defence of castles: what harm does to one, what it spills when it breaks, how it mends itself, and its archers.

import { defineEvent, defineSystem, sameCos, sameSin, t, Transform, type Entity, type World } from 'display-engine/core';
import { Castle, castleHeight, castleRules, hasLevel, levelRecord, manaFor } from './castle.ts';
import { Carpet } from './flight.ts';
import { goalOf } from './goal.ts';
import { canHurt, Creature, isProof, Life } from './harm.ts';
import { dropGlobe, Purse, takeMana } from './mana.ts';
import { fireShot } from './shots.ts';
import { Caster, isUnseen, Wizard } from './wizard.ts';

/** Raised when a castle loses health. */
export const CastleHurt = defineEvent('castle-hurt', { owner: t.int(), by: t.int(), amount: t.num(), at: t.vec3() });

/** Raised when a castle breaks and spills mana. `level` is what is left of it: 0 when it fell. */
export const CastleBroken = defineEvent('castle-broken', { owner: t.int(), level: t.int(), spilled: t.int(), at: t.vec3() });

/** Takes health from a castle, unless it has just spilled. */
export function harmCastle(world: World, e: Entity, amount: number, by: number): void {
  const castle = world.need(e, Castle);
  if (world.tick < castle.guardUntil || castle.health <= 0) return;
  castle.health = Math.max(0, castle.health - amount);
  castle.hurtAt = world.tick;
  world.emit(CastleHurt, { owner: castle.owner, by, amount, at: world.need(e, Transform).position.clone() });
}

/** Breaks castles with no health left, and mends those that have had a rest. */
export const siegeSystem = defineSystem({
  name: 'siege',
  stage: 'step',
  after: ['bolts', 'shots', 'skyfall', 'squall', 'eruptions', 'burrowers'],
  run(world, dt) {
    const rules = castleRules(world);
    for (const e of world.query(Castle, Purse)) {
      const castle = world.need(e, Castle);
      if (castle.health <= 0) breakCastle(world, e);
      else if (world.tick - castle.hurtAt >= rules.repairAfter / dt) {
        castle.health = Math.min(levelRecord(world, castle.level).health, castle.health + rules.repair * dt);
      }
    }
  },
});

function breakCastle(world: World, e: Entity): void {
  const castle = world.need(e, Castle), purse = world.need(e, Purse), at = world.need(e, Transform).position;
  const rules = castleRules(world);
  for (const w of world.query(Wizard, Caster)) {
    if (world.need(w, Wizard).player !== castle.owner) continue;
    const caster = world.need(w, Caster);
    caster.keptLevel = castle.level;
    caster.keptUntil = world.tick + Math.round(rules.keepSpells / world.dt);
  }
  const share = Math.ceil(rules.spill * goalOf(world).target);
  const falls = purse.mana < share;
  const spilled = spill(world, e, at, falls ? purse.mana : share);
  let level = 0;
  if (falls) {
    world.despawn(e);
  } else {
    level = 1;
    while (level < castle.level && hasLevel(world, level + 1) && manaFor(world, level + 1) <= purse.mana) level += 1;
    castle.level = level;
    castle.health = levelRecord(world, level).health;
    castle.guardUntil = world.tick + Math.round(rules.guard / world.dt);
  }
  world.emit(CastleBroken, { owner: castle.owner, level, spilled, at: at.clone() });
}

/** Throws mana out of a castle as free globes in a ring outside its walls. Returns how much. */
function spill(world: World, e: Entity, at: { x: number; y: number; z: number }, mana: number): number {
  const { spillGlobe, side } = castleRules(world);
  const count = Math.ceil(mana / Math.max(1, spillGlobe));
  let left = mana;
  for (let i = 0; i < count; i++) {
    const part = takeMana(world, e, Math.ceil(left / (count - i)));
    left -= part;
    const angle = ((i + world.random() * 0.6) / count) * Math.PI * 2, far = side / 2 + 6 + world.random() * 14;
    dropGlobe(world, { x: at.x + sameSin(angle) * far, y: at.y + 12, z: at.z + sameCos(angle) * far }, part);
  }
  return mana;
}

/** Each archer looses an arrow at the nearest enemy in reach, in turn, so that the arrows come as a stream. */
export const archerSystem = defineSystem({
  name: 'archers',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    const { archerEvery, archerReach, archerShot } = castleRules(world);
    const every = Math.max(1, Math.round(archerEvery / dt));
    for (const c of world.query(Castle)) {
      const castle = world.need(c, Castle), { archers } = levelRecord(world, castle.level);
      const at = world.need(c, Transform).position;
      for (let i = 0; i < archers; i++) {
        if ((world.tick + Math.floor((i * every) / archers)) % every !== 0) continue;
        const angle = (i / archers) * Math.PI * 2;
        const from = { x: at.x + sameSin(angle) * 9, y: at.y + castleHeight(world, castle) * 0.75, z: at.z + sameCos(angle) * 9 };
        const target = nearestFoe(world, castle.owner, from, archerReach);
        if (target !== 0) fireShot(world, archerShot, castle.owner, from, target);
      }
    }
  },
});

/** The nearest rival wizard or hostile creature, or 0. */
function nearestFoe(world: World, owner: number, from: { x: number; z: number }, reach: number): Entity {
  let best = 0, least = reach * reach;
  for (const e of world.query(Life, Transform)) {
    if (!(world.has(e, Carpet) || world.get(e, Creature)?.hostile === true) || !canHurt(world, e, owner)) continue;
    if ((world.has(e, Wizard) && isUnseen(world, e, owner)) || isProof(world, e, false)) continue;
    const { position } = world.need(e, Transform);
    const x = position.x - from.x, z = position.z - from.z, d = x * x + z * z;
    if (d < least) { best = e; least = d; }
  }
  return best;
}
