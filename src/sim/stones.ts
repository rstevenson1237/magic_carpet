// Standing stones. A wizard who flies near one sets it off: it teaches a spell, wakes creatures that lay in wait round it, or brings down
// a shower of meteors. The level says which.

import { defineComponent, defineEvent, defineSystem, sameCos, sameSin, t, Transform, type DataOf, type Entity, type World } from 'display-engine/core';
import { landOf } from './land.ts';
import { NOBODY, Purse, takeMana } from './mana.ts';
import { dropRock } from './sky.ts';
import { Hands } from './spells.ts';
import { isFallen, Wizard } from './wizard.ts';

export const Stone = defineComponent('Stone', {
  gives: t.oneOf('spell', 'ambush', 'meteors'),
  /** Metres at which a wizard sets it off. */
  reach: t.num(30),
  /** For `spell`: what it teaches, to each wizard once. */
  spell: t.ref('spell', ''),
  /** For `ambush`: what rises, how many, and how many metres from the stone. They share the mana in the stone's purse. */
  creature: t.ref('prefab', ''),
  count: t.int(2),
  ring: t.num(20),
  /** For `meteors`: the spell that each is, seconds of warning, seconds of shower, seconds between two, and how many metres out they fall. */
  meteor: t.ref('spell', ''),
  warn: t.num(2),
  lasts: t.num(8),
  every: t.num(0.4),
  spread: t.num(30),
  /** The tick in which it was set off, or -1. A stone that teaches stays ready for the next wizard. */
  setOff: t.int(-1).state(),
}, { args: ['gives'] });

/** Raised when a wizard sets a stone off. */
export const StoneVisited = defineEvent('stone-visited', { player: t.int(), gives: t.str(), spell: t.str(), at: t.vec3() });

/** True when a stone still has something for a wizard. */
export function isUnvisited(world: World, stone: Entity, wizard: Entity): boolean {
  const { gives, spell, setOff } = world.need(stone, Stone);
  return gives === 'spell' ? world.get(wizard, Hands)?.knows.includes(spell) === false : setOff < 0;
}

export const stoneSystem = defineSystem({
  name: 'stones',
  stage: 'step',
  after: ['fly'],
  run(world, dt) {
    for (const e of world.query(Stone)) {
      const stone = world.need(e, Stone), at = world.need(e, Transform).position;
      at.y = landOf(world).groundAt(at.x, at.z);
      for (const w of world.query(Wizard, Hands)) {
        const { x, z } = world.need(w, Transform).position;
        if ((x - at.x) * (x - at.x) + (z - at.z) * (z - at.z) > stone.reach * stone.reach || isFallen(world, w) || !isUnvisited(world, e, w)) continue;
        if (stone.gives === 'spell') world.need(w, Hands).knows.push(stone.spell);
        else stone.setOff = world.tick;
        if (stone.gives === 'ambush') wake(world, e, stone, at);
        world.emit(StoneVisited, { player: world.need(w, Wizard).player, gives: stone.gives, spell: stone.spell, at: at.clone() });
      }
      if (stone.gives === 'meteors' && stone.setOff >= 0) shower(world, stone, at, dt);
    }
  },
});

/** Brings up the creatures that lay under a stone, in a ring round it, with its mana shared among them. */
function wake(world: World, e: Entity, stone: DataOf<typeof Stone.schema>, at: { x: number; z: number }): void {
  const turn = world.random();
  for (let i = 0; i < stone.count; i++) {
    const angle = ((i + turn) / stone.count) * 2 * Math.PI;
    const x = at.x + sameSin(angle) * stone.ring, z = at.z + sameCos(angle) * stone.ring;
    const position = Transform.schema.position.create().set(x, landOf(world).groundAt(x, z), z);
    const mana = takeMana(world, e, Math.ceil(world.need(e, Purse).mana / (stone.count - i)));
    world.instantiate(stone.creature, Transform.with({ position }), Purse.with({ mana }));
  }
}

function shower(world: World, stone: DataOf<typeof Stone.schema>, at: { x: number; z: number }, dt: number): void {
  const age = world.tick - stone.setOff - Math.round(stone.warn / dt);
  if (age < 0 || age >= Math.round(stone.lasts / dt) || age % Math.max(1, Math.round(stone.every / dt)) !== 0) return;
  const angle = world.random() * 2 * Math.PI, out = Math.sqrt(world.random()) * stone.spread;
  dropRock(world, stone.meteor, NOBODY, { x: at.x + sameSin(angle) * out, z: at.z + sameCos(angle) * out });
}
