# The room server

Two players of The Wind of Wadi Abqar find each other here. One opens a room and gets a six-letter code; the other joins with it. Their browsers then
connect directly. Where a home network does not allow that, the match goes through the room.

It is one small Cloudflare Worker, with a Durable Object for each room. It understands nothing of the game and keeps nothing but who sits where. A room
closes 10 minutes after nobody uses it.

## Set it up

You need a free Cloudflare account. It takes a few minutes, once.

1. Open [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/rstevenson1237/magic_carpet/tree/main/rooms), sign in and follow
   the steps. Cloudflare copies this folder to a repository of yours and starts the server from it.
2. When it is done, Cloudflare shows the server's address, such as `https://wadi-abqar-rooms.<your name>.workers.dev`. Open it: it says that the room server
   is running.
3. Write that address into `rooms=""` in `content/friend.kdl`, run `npm run content:build`, and publish the game.

Or, from a computer with Node, in this folder: `npm ci`, then `npx wrangler login`, then `npm run deploy`. It prints the address.

If the game is published anywhere other than <https://rstevenson1237.github.io>, add that site to `SITES` in `wrangler.jsonc`, with a space between two sites. The
server refuses pages from elsewhere.

## What it costs

Nothing, on [the free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) (read on 2027-01-02): 100,000 requests and 13,000 GB-seconds a day, with 20
messages to a room counted as one request. A match that connects directly uses a handful. A match of 20 minutes that goes through the room uses about
3,600 requests, so about 27 such matches a day fit. Past the limit, the free plan stops answering until the next day, and never charges.

## Work on it

```bash
npm ci
npm run dev     # the server on this computer, at http://localhost:8787
npm run check   # types
```

The game's `npm run accept` starts it by itself. To play on two windows of one computer, start it and `npm run dev` in the game's folder, and open
`http://localhost:5173/?rooms=http://localhost:8787` in both.
