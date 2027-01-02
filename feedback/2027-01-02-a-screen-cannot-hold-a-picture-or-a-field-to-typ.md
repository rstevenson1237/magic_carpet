# A screen cannot hold a picture or a field to type in

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

The screen on which a player invites a friend needs a QR code, a link to copy and a line that changes, and the screen to join needs a field for a code. Screens hold headings, labels,
bars, buttons, settings and key bindings. Labels fill `{name}` only when the whole screen is drawn again.

## What was expected

An item such as `item "slot" target="qr"` that the game fills with an element of its own, which the screen keeps when it is drawn again. An item for a line of text that is typed, whose keys
do not also move through the menu. Labels that follow `ui.values`, as the HUD's do.

## How to see it

Main menu, Play with a friend.

## Where the cause is

engine: `ui/plugin.ts`, `renderItem`.

## Work-around in this game

`dress` in `src/view/friend.ts` looks in every frame whether its parts are in the open screen, and puts them there.
