# HUD items cannot be shown only sometimes, and a bar has no mark

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

The HUD of phase 2 needs things that the `hud` record cannot say:

- **An item only sometimes.** "Castle 249 m" makes sense only once there is a castle, and personal mana only on levels where casting costs any.
- **One of several texts.** A hint names the next thing to do, out of seven.
- **A mark on a bar.** The plan's mana meter shows a white mark at the target. A `bar` shows one value and nothing else.

A text with an empty value still draws its box.

## What was expected

- `when="<value>"` on an item, which shows it while the page's value is not empty or 0.
- A text id that comes from a value, such as `text-from="hint"`.
- `mark="<value>"` on a `bar`, for a line at a share of its length.

## How to see it

Write a `hud` item for a castle's distance, on a level that starts with no castle.

## Where the cause is

engine: `ui/kinds.ts` (`item`) and `ui/plugin.ts` (`updateHud`).

## Work-around in this game

`src/view/hud.ts` picks and fills the texts itself, and each HUD text in `content/text/en.kdl` is one bare placeholder such as `{hint}`. The mana
meter is a line of text until phase 3.
