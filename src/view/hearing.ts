// Plays the sounds that content/audio/hears.kdl names for the game's events, and the music, which grows tense as danger nears. It only reads
// the game. What a creature itself says and hums is in `sounds` on its prefab, which the engine plays.

import { Vector3 } from 'three';
import { Transform, type Entity } from 'display-engine/core';
import { findByName } from 'display-engine/content';
import { type AudioPlugin } from 'display-engine/audio';
import { type ClientPlugin, type Engine } from 'display-engine/render';
import { type UiPlugin } from 'display-engine/ui';
import { Creature, Hurt } from '../sim/harm.ts';
import { NOBODY } from '../sim/mana.ts';
import { CastleHurt } from '../sim/siege.ts';
import { HearsKind, ScoreKind } from '../sim/sounds.ts';
import { Body, isUnseen, Wizard } from '../sim/wizard.ts';
import { raidersAt } from './panel.ts';

/** Ticks between two looks for danger. */
const LOOKS = 15;

/** Plays the game's sounds and music. List it after the audio plugin. */
export function hearing(ui: UiPlugin, audio: AudioPlugin): ClientPlugin {
  return {
    name: 'hearing',
    requires: ['game', audio.name],
    client(e: Engine) {
      const { world } = e;
      const player = (): Entity => findByName(world, 'player');
      const number = (): number => world.get(player(), Wizard)?.player ?? NOBODY;
      const wizardOf = (who: number): Entity | undefined => world.query(Wizard).entities().find((w) => world.need(w, Wizard).player === who);

      const stops: (() => void)[] = [];
      let ready: Record<string, number> = {};
      for (const id of e.content.ids(HearsKind)) {
        const hears = e.content.get(HearsKind, id), type = e.sim.registry.events.get(hears.event);
        if (type === undefined) {
          e.assets.warnOnce(`hears:${id}`, `hears "${id}": there is no event "${hears.event}"`);
          continue;
        }
        stops.push(e.sim.on(type, (happened) => {
          const data = happened as Record<string, unknown>;
          const { field, is, not, by, whose, at, gap, cue } = hears;
          if (field !== '' && ((is !== '' && String(data[field]) !== is) || (not !== '' && String(data[field]) === not))) return;
          const who = data[by] as number | undefined, entity = type.schema[by]?.kind === 'entity';
          const mine = who !== undefined && who === (entity ? player() : number());
          if ((whose === 'mine' && !mine) || (whose === 'others' && (mine || who === undefined || who === NOBODY))) return;
          // After a save is loaded, the tick may be an earlier one.
          const wait = gap / world.dt, until = ready[id] ?? 0;
          if (world.tick < until && until - world.tick <= wait) return;
          let place = data[at] as Vector3 | undefined;
          if (place === undefined && who !== undefined) {
            const wizard = entity ? who : wizardOf(who);
            // A cloak hides what its wizard casts.
            if (wizard !== undefined && !entity && !mine && isUnseen(world, wizard, number())) return;
            place = wizard === undefined ? undefined : world.get(wizard, Transform)?.position;
          }
          ready[id] = world.tick + wait;
          audio.play(cue, place === undefined ? {} : { at: new Vector3().copy(place) });
        }));
      }

      const score = e.content.get(ScoreKind, 'default');
      let fightUntil = 0, looked = -1, mood = '', playing = '';
      /** When the horn may sound again. */
      let warns = 0;
      const fight = (): void => { fightUntil = world.tick + score.holds / world.dt; };
      stops.push(e.sim.on(Hurt, ({ target, amount }) => { if (amount > 0 && target === player()) fight(); }));
      stops.push(e.sim.on(CastleHurt, ({ owner, amount }) => { if (amount > 0 && owner === number()) fight(); }));

      const feel = (): string => {
        const here = world.get(player(), Transform)?.position;
        if (here === undefined) return 'calm';
        let closest = Infinity;
        for (const c of world.query(Creature, Transform)) {
          const { hostile, hidden } = world.need(c, Creature);
          if (hostile && !hidden) closest = Math.min(closest, here.distanceTo(world.need(c, Transform).position));
        }
        for (const w of world.query(Wizard, Body, Transform)) {
          if (w !== player() && !isUnseen(world, w, number())) closest = Math.min(closest, here.distanceTo(world.need(w, Transform).position));
        }
        if (closest < score.near) fight();
        return world.tick < fightUntil ? 'fight' : closest < score.uneasy ? 'explore' : 'calm';
      };
      const guard = (): void => {
        if (world.tick < warns || raidersAt(world, number()).length === 0) return;
        warns = world.tick + score.again / world.dt;
        audio.play(score.raid);
      };
      const set = (next: string): void => {
        if (next !== mood) audio.intensity(mood = next);
      };

      const startAfresh = (): void => {
        ready = {};
        fightUntil = 0;
        warns = 0;
        looked = -1;
      };
      return {
        frameEnd() {
          const inLevel = ui.state === 'play' || ui.state === 'pause';
          if (!inLevel && ui.state !== 'menu') return;
          const track = !inLevel ? score.menu : world.query(Wizard).entities().length > 1 ? score.rivals : score.level;
          if (track !== playing) audio.music(playing = track);
          if (!inLevel) set('calm');
          else if (looked < 0 || world.tick - looked >= LOOKS) {
            looked = world.tick;
            set(feel());
            guard();
          }
        },
        levelLoaded: startAfresh,
        restored: startAfresh,
        dispose() { for (const stop of stops) stop(); },
      };
    },
  };
}
