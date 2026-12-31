# Queries cost most of a tick in a busy level

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

A tick of level 3 (two wizards, about 130 entities) takes 0.16 ms on average in Node 22 in the build container, so this is not a problem today. In a
processor profile, though, `world.query` was the largest single cost. Game rules ask many small questions, such as "the nearest loose globe" or
"every enemy within 50 m", and each question walks a fresh query. It matters most for matches played without a screen: the balance check
plays about 20 matches of 13 minutes each.

## What was expected

Either a query that a system can keep between ticks and walk again without making a new one, or a spatial question on the world, such as
`world.near(Component, point, radius)`, so that games don't each write their own.

## How to see it

Run `npm run balance` under `node --cpu-prof`.

## Where the cause is

engine: `world.query` and `queryOf` in the core.

## Work-around in this game

None needed yet. The computer wizard decides only every 0.1 seconds, which keeps the number of questions down.
