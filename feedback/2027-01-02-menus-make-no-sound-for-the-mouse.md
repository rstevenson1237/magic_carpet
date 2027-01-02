# Menus make no sound for the mouse

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

`flow` takes `sound-move`, `sound-accept` and `sound-back`, and they play for keys and gamepads only. Clicking a button is silent.

## What was expected

A click on a menu button plays `sound-accept`, or `sound-back` on a button that goes back.

## How to see it

Give a game `audioPlugin({ ui })` and open its main menu. Enter on "Settings" makes a sound; a click on it does not.

## Where the cause is

engine (`ui/plugin.ts`: only the input actions call `sound`)

## Work-around in this game

`src/view/menus.ts` listens for clicks on the page and plays the cue. A click with `detail` 0 came from a key, which the engine has already sounded.
