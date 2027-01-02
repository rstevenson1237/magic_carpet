// What the engine's menus do not do by themselves: a band of eight-pointed stars under each title, and a sound when the mouse chooses something.
// The engine makes menu sounds for keys and gamepads only. Colours come from the theme.

import { type AudioPlugin } from 'display-engine/audio';
import { type ClientPlugin } from 'display-engine/render';
import { FlowKind, type UiPlugin } from 'display-engine/ui';

/** Two squares, one turned by an eighth, joined by a line to the next star. */
const STAR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 16"><path d="M0 7.5h7v1H0zM23 7.5h7v1h-7z"/><path d="M10 3h10v10H10z"/><path d="M15 .9 22.1 8 15 15.1 7.9 8z"/></svg>')}")`;

const CSS = `
.de-ui .de-panel { box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-accent) 55%, transparent), 0 0 0 5px var(--ui-panel), 0 0 0 6px var(--ui-accent), 0 1em 3em rgb(0 0 0 / 0.5); }
.de-ui .de-panel h1 { text-align: center; color: var(--ui-accent); font-family: "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif; font-size: 1.7em; letter-spacing: 0.02em; }
.de-ui .de-panel h1::after { content: ""; display: block; height: 0.5em; margin-top: 0.45em; background: var(--ui-accent);
  -webkit-mask: ${STAR} center / auto 100% repeat-x; mask: ${STAR} center / auto 100% repeat-x; }
.de-ui .de-panel button:not(:focus):hover { box-shadow: inset 0 0 0 1px var(--ui-accent); }
`;

/** Dresses the menus and gives the mouse their sounds. List it after the audio plugin. */
export function menus(ui: UiPlugin, audio: AudioPlugin): ClientPlugin {
  return {
    name: 'menus',
    requires: [audio.name],
    client(e) {
      const { root } = ui, style = root.ownerDocument.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);
      const { soundAccept } = e.content.get(FlowKind, 'default');
      const clicked = (event: MouseEvent): void => {
        // A key's press reaches the button as a click too, with `detail` 0. The engine has already made its sound.
        if (event.detail > 0 && soundAccept !== '' && (event.target as Element).closest('button') !== null) audio.play(soundAccept);
      };
      root.addEventListener('click', clicked, true);
      return {
        dispose() {
          root.removeEventListener('click', clicked, true);
          style.remove();
        },
      };
    },
  };
}
