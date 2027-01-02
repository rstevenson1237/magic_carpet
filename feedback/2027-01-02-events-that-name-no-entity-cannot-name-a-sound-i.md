# Events that name no entity cannot name a sound in content

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

`sounds { on "<event>" "<cue>" }` plays for events that name an entity with that component. Most of this game's events name a player's number and a place (`spell-cast`, `castle-raised`, `shot-hit`), or something that is already gone, so no prefab can hear them.

## What was expected

A record that gives an event its cue, with a way to pick by a field's value, to tell the player's own from others', to say which field holds the place, and to leave a gap between two. This game's is `hears`, and every one of its 60 or so lines is content, not code.

## How to see it

`content/audio/hears.kdl` and `src/view/hearing.ts`. The engine finds and renders the cues that `hears` names with no change, because it follows reference fields: that worked very well.

## Where the cause is

engine (a missing feature)

## Work-around in this game

`src/sim/sounds.ts` defines the record, and `src/view/hearing.ts` plays it. The same file holds `score`: which music plays in menus and levels, and the distances that make it tense. Other games may want that too.
