// What the page keeps between games: saves, a save of its own every few minutes, and the difficulty that the player chose.

import { type ClientPlugin, type Engine } from 'display-engine/render';
import { type SaveSlots } from 'display-engine/save';
import { type UiPlugin } from 'display-engine/ui';
import { Carpet } from '../sim/flight.ts';
import { Difficulty, SetDifficulty } from '../sim/difficulty.ts';
import { goalOf } from '../sim/goal.ts';

/** The slot that the page fills by itself, and the player's own. The screens in content/ui/screens.kdl name them too. */
const OWN = 'auto', SLOTS = [OWN, '1', '2', '3'];
/** Minutes of play between two saves that the page makes. */
const EVERY = 2;

/** Keeps the game at the difficulty of the settings, by a command, so that replays know it. A match between two people, when `together`, is always `fair`. List it before the ui. */
export function chosenDifficulty(ui: UiPlugin, together: () => boolean): ClientPlugin {
  let sent = -1;
  return {
    name: 'chosen-difficulty',
    requires: ['game'],
    client(e: Engine) {
      return {
        frameStart() {
          const difficulty = String(ui.settings.get('difficulty'));
          if (ui.state !== 'play' || together() || e.world.tick === sent || e.world.resource(Difficulty).id === difficulty) return;
          sent = e.world.tick;
          e.sim.send(SetDifficulty, { difficulty });
        },
      };
    },
  };
}

/** Saves the game every few minutes, and tells the save screens what each slot holds. A match between two people is not saved. List it after the ui. */
export function savedGames(ui: UiPlugin, saves: SaveSlots, together: () => boolean): ClientPlugin {
  /** The tick of the page's last save, or of the start. */
  let last = 0;
  return {
    name: 'saved-games',
    requires: ['save-slots', 'ui'],
    client(e: Engine) {
      const minute = 60 * e.content.game.tickRate;
      /** The tick in which the saved level started. A save from before the game kept it says 0. */
      const started = (slot: string): number => (saves.read(slot)?.snapshot.resources['LevelClock'] as { start?: number } | undefined)?.start ?? 0;
      const describe = (slot: string): void => {
        const save = saves.list().find((s) => s.slot === slot && !s.damaged);
        ui.values.set(`slot-${slot}`, save === undefined ? ui.text('slot-empty') : ui.text('slot-holds', { level: ui.text(`level-${save.level}`), minutes: Math.floor((save.tick - started(slot)) / minute) }));
      };
      for (const slot of SLOTS) describe(slot);
      // The screens save through this too, and show what a slot holds as they open.
      const save = saves.saveGame.bind(saves);
      saves.saveGame = (slot, label) => {
        const info = save(slot, label);
        describe(slot);
        return info;
      };
      const afresh = (): void => { last = e.world.tick; };
      return {
        frameEnd() {
          if (together() || e.world.tick - last < EVERY * minute || ui.state !== 'play' || goalOf(e.world).winner >= 0 || e.world.query(Carpet).size === 0) return;
          last = e.world.tick;
          // A full or missing store must not stop play. The player's own saves say so when they fail.
          try { saves.saveGame(OWN); } catch { /* Tried again after the next few minutes. */ }
        },
        levelLoaded: afresh,
        restored: afresh,
      };
    },
  };
}
