# Play carries on when the browser gives the mouse back

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-30
- Node: v22.24.0

## What happened

With `pointer-lock=#true`, two things are left to each game:

- **Escape.** A browser takes Escape to release the mouse. In Chrome the page may not get that key press, so the `pause` action does not fire, and the game would
  play on with no steering. This comes from how browsers are known to behave: a headless check cannot hold the mouse, so it was not reproduced here.
- **Play.** The button starts the level, but the mouse is taken only at the next click on the canvas. In this game that click also digs.

## What was expected

The ui's flow pauses when the lock is lost during play, and asks for the lock when play starts from a click.

## How to see it

Start from the main menu, click Play, then press Escape once.

## Where the cause is

engine: `input/browser.ts` and the flow in `ui/plugin.ts`.

## Work-around in this game

`mindTheMouse` in `src/view/flight.ts` does both.
