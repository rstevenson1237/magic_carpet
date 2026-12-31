# Captions cover a HUD item at the bottom that has two lines

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

A HUD label at the `bottom` anchor that needed two lines was partly hidden by a caption. Captions stand a fixed 3.2 em above the edge, which is
room for a label of one line.

## What was expected

Captions stand above whatever the HUD shows at the bottom.

## How to see it

In a view 960 pixels wide, give `item "label" anchor="bottom"` a text of about 90 letters, then call `ui.caption(…)`.

## Where the cause is

engine: `ui/dom.ts`, `padding-bottom: 3.2em` on `.de-layer-captions`. Related: "HUD items at the same anchor cover each other" (2026-12-30).

## Work-around in this game

Every hint is short enough for one line.
