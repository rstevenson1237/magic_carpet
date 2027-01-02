# Rigged models cannot be drawn in a crowd, nor set below their entity

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

This game has up to 60 creatures and shots on the screen, made by the `model` contract. Two things kept it from `art-model` with `animator`. It has no offset: a creature's entity is at its middle, where shots must meet it, and a model stands on its foot. And each model with bones is a drawing for each of its surfaces, so a swarm would take the budget of drawings.

## What was expected

`drop` on `art-model`, metres down to the model's foot. And models whose parts only turn and do not bend (`weights` of one bone to a corner) drawn as shared batches, one for each bone, with the poses worked out on the page.

## How to see it

`src/view/models.ts`. The Wild Shore draws about 110 such things in 24 batches.

## Where the cause is

engine (missing features)

## Work-around in this game

The game draws its own models with `src/view/models.ts`: it makes each once from its maker in the page, so no file is fetched either, and the single-page build needs nothing else.
