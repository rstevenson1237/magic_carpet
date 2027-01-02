# The pause menu cannot differ from game to game

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

In a match between two people the pause menu must have no Save, Load or Start again. The flow record names one pause screen, and Escape, the pause action and a hidden tab all open that one.
Opening another from play puts it on top of the first, so that Back shows the wrong one.

## What was expected

`ui.pause("friend-pause")`, or a setting on the ui plugin that picks the pause screen now.

## How to see it

In a match, press P, then Escape.

## Where the cause is

engine: `ui/plugin.ts` and `ui/flow.ts`.

## Work-around in this game

`src/view/friend.ts` puts functions of its own in place of `ui.pause` and `ui.back`.
