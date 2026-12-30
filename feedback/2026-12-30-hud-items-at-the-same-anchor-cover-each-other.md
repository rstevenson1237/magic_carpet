# HUD items at the same anchor cover each other

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-30
- Node: v22.24.0

## What happened

Two `label` items with `anchor="top-left"` were drawn on top of each other, so only the second could be read. `content:check` said nothing.

## What was expected

Items at one anchor stack in the order they are written. If not, `content:check` warns about two at the same anchor.

## How to see it

Add a second `item "label" … anchor="top-left"` to `content/ui/hud.kdl`.

## Where the cause is

engine: `ui/dom.ts`, where each `.de-hud-item` is placed absolutely at its anchor.

## Work-around in this game

One label holds all three values.
