// What a phone shows that scans the QR code. Phones cannot play yet (docs/PLAN.md, phase 10), so it helps to send the link on to a computer.

import { type Content } from 'display-engine/content';
import { themeOf } from 'display-engine/theme';

/** True on a phone or tablet with no mouse or trackpad. */
export const isPhone = (): boolean => matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

export function showPhonePage(content: Content, code: string): void {
  const look = themeOf(content) as unknown as Record<string, string>, { language } = content.game;
  const text = (id: string): string => content.text(id, {}, language);
  const page = document.createElement('main');
  page.style.cssText = `box-sizing: border-box; min-height: 100%; padding: 12vh 1.5rem; text-align: center; font: 1.1rem/1.5 system-ui, sans-serif; color: ${look['text']}; background: ${look['background']};`;
  const add = (tag: string, words: string, css = ''): HTMLElement => {
    const made = document.createElement(tag);
    made.textContent = words;
    made.style.cssText = css;
    page.append(made);
    return made;
  };
  add('h1', text('friend-invited-title'), `color: ${look['accent']}; font-size: 1.5rem;`);
  add('p', text('friend-phone'));
  add('p', code, 'font-size: 2rem; font-weight: 700; letter-spacing: 0.25em;');
  if ('share' in navigator) {
    add('button', text('friend-phone-share'), `font: inherit; padding: 0.7em 1.4em; border: 0; border-radius: 6px; color: ${look['accentText']}; background: ${look['accent']};`)
      .addEventListener('click', () => { navigator.share({ title: content.game.title, url: location.href }).catch(() => { /* Closed without sending. */ }); });
  } else {
    add('p', location.href, 'word-break: break-all; user-select: all;');
  }
  document.body.replaceChildren(page);
}
