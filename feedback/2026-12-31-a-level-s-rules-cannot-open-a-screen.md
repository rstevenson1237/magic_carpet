# A level's rules cannot open a screen

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

When a castle holds the level's target, the game shows a "balance restored" screen. The screen, its texts and its buttons are all KDL, and
the event `balance-restored` is there for the level's rules. No action opens a screen, though, so the last step had to be code in the page.

## What was expected

A rule action such as `open-screen "won"`, so that a level says in KDL what a win or a loss shows:

```kdl
on "balance-restored" {
    open-screen "won"
}
```

It would raise an event that the ui plugin hears, as `show-text` does for captions. The screen's labels also need values from the event, such as
the time taken.

## How to see it

Look for a rule action that opens a `screen` record. `docs/content-reference.md` lists none.

## Where the cause is

engine: `packages/engine/src/ui`, which has no such action.

## Work-around in this game

`src/view/flight.ts` listens for `BalanceRestored`, sets the values and calls `ui.open('won')` at the end of the frame.
