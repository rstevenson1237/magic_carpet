// How two computers reach each other, as src/net/session.ts sees it. src/net/internet.ts is the real one; tests use one in memory.

/** Why a link came to an end that cannot be mended. */
export type LinkEnd = 'no-room' | 'full' | 'closed' | 'unreachable';

export interface Link {
  /** Sends a message that arrives, in order, for as long as the link holds. */
  send(message: string): void;
  /** Sends a message that may be lost or come late, but never waits for one before it. */
  sendFast(message: string): void;
  onMessage: (message: string) => void;
  /** Called when the other player comes to the room, and when they are gone from it. */
  onPeer: (here: boolean) => void;
  close(): void;
}

/** What goes wrong on a real network, to test with: milliseconds one way, how unevenly, and the share of fast messages that are lost. */
export interface Trouble { delay: number; uneven: number; loss: number }

/** Makes a link as bad as `trouble` says, for what it receives. `later` calls back after so many milliseconds, and `dice` gives 0 to 1. */
export function troubled(link: Link, { delay, uneven, loss }: Trouble, later: (ms: number, then: () => void) => void, dice: () => number): Link {
  /** Fast messages are JSON lists and the others objects (src/net/session.ts). */
  const isFast = (message: string): boolean => message.startsWith('[');
  /** Messages that must come in order, each after the one before. */
  const waiting: { message: string; due: boolean }[] = [];
  const bad: Link = {
    send: (m) => link.send(m),
    sendFast: (m) => link.sendFast(m),
    onMessage: () => {},
    onPeer: () => {},
    close: () => link.close(),
  };
  link.onPeer = (here) => bad.onPeer(here);
  link.onMessage = (message) => {
    const takes = delay + (dice() * 2 - 1) * uneven;
    if (isFast(message)) {
      if (dice() >= loss) later(takes, () => bad.onMessage(message));
      return;
    }
    // A lost piece of a message that must arrive is sent again, which takes a round trip more.
    const item = { message, due: false };
    waiting.push(item);
    later(takes + (dice() < loss ? delay * 2 : 0), () => {
      item.due = true;
      while (waiting[0]?.due === true) bad.onMessage(waiting.shift()!.message);
    });
  };
  return bad;
}
