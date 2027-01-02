// The record that says how two people play together: where they meet, and how long one waits for the other. The rules never read it; `src/net/`
// and `src/view/friend.ts` do.

import { defineKind, t } from 'display-engine/core';

export const FriendKind = defineKind('friend', {
  /** The address of the room server (`rooms/`). Empty until there is one: then the menu says that two-player is not set up. */
  rooms: t.str(''),
  /** The address of the published game, for a link made in a copy that is not served from a site. */
  site: t.str(''),
  /** The server that tells each browser its own address, so that the two can connect directly. */
  stun: t.str(''),
  /** Ticks between giving a command and its effect: at first, at least and at most. */
  delay: t.int(3),
  delayLeast: t.int(2),
  delayMost: t.int(6),
  /** Seconds of silence before the other player is said to be waited for, and before the link counts as lost. */
  waits: t.num(1),
  lost: t.num(3),
  /** Seconds away before the computer takes a seat, and seconds of count before play goes on. */
  takeover: t.num(60),
  count: t.num(3),
  /** How the computer flies the seat of a player who has gone. */
  standIn: t.ref('mind'),
  standInName: t.ref('text', ''),
});
