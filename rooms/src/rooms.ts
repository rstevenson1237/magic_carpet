// The room server. A room is where two players find each other: it gives each a seat, and passes what one says to the other. Once their browsers
// are connected directly it has nothing more to do, and where that is not possible the whole match goes through it. It understands nothing of the game and
// keeps nothing but who sits where.
//
//   POST /rooms               opens a room, and answers { "code": "ABCDEF" }
//   GET  /rooms/ABCDEF?me=…   joins it with a WebSocket. `me` is a secret of the browser's own, with which it gets its seat back
//
// Messages from the server start with "!": {"seat": 0 or 1} once, then {"here": true or false} as the other player comes and goes.

import { DurableObject } from 'cloudflare:workers';

interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  SITES: string;
}

/** Letters that are not taken for others when read aloud or typed: no I and no O. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', CODE = /^[A-HJ-NP-Z]{6}$/;
/** Milliseconds until a room closes that nobody has joined, or that both have left. */
const UNUSED = 10 * 60_000;
/** The longest message, in characters. A game's state goes in pieces that are far shorter. */
const LONGEST = 64_000;

/** Why the server closes a connection. src/net/internet.ts reads these. */
const NO_ROOM = 4004, FULL = 4009, REPLACED = 4001, CLOSED = 4008, TOO_LONG = 4013;

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url), origin = request.headers.get('Origin') ?? '';
    const allowed = env.SITES.split(' ').includes(origin) || origin === 'null' || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const headers = { 'Access-Control-Allow-Origin': allowed ? origin : 'null', 'Access-Control-Allow-Methods': 'POST', 'Vary': 'Origin' };
    if (url.pathname === '/' && request.method === 'GET') return new Response('The room server of The Wind of Wadi Abqar is running.\n');
    if (!allowed) return new Response('This site may not use the room server.\n', { status: 403, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    if (url.pathname === '/rooms' && request.method === 'POST') {
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode();
        if (await env.ROOMS.getByName(code).open()) return Response.json({ code }, { headers });
      }
      return new Response('No room is free. Try again.\n', { status: 503, headers });
    }

    const code = url.pathname.match(/^\/rooms\/([A-Z]{6})$/)?.[1];
    if (code === undefined || !CODE.test(code)) return new Response('There is nothing here.\n', { status: 404, headers });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('A room is joined with a WebSocket.\n', { status: 426, headers });
    return env.ROOMS.getByName(code).fetch(request);
  },
} satisfies ExportedHandler<Env>;

function newCode(): string {
  // Bytes from 240 would make the first letters a little likelier, so they are thrown again.
  let code = '';
  while (code.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(8))) if (b < 240 && code.length < 6) code += LETTERS[b % 24]!;
  return code;
}

/** One room, for as long as it is open. It sleeps while nobody says anything. */
export class Room extends DurableObject<Env> {
  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    // Answered without waking the room: a browser asks now and then whether the line still holds.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('?', '!'));
  }

  /** Opens the room, unless it is open already. */
  async open(): Promise<boolean> {
    if (await this.#seats() !== undefined) return false;
    await this.ctx.storage.put('seats', []);
    await this.ctx.storage.setAlarm(Date.now() + UNUSED);
    return true;
  }

  override async fetch(request: Request): Promise<Response> {
    const { 0: theirs, 1: ours } = new WebSocketPair();
    const me = (new URL(request.url).searchParams.get('me') ?? '').slice(0, 64), seats = await this.#seats();
    const seat = seats === undefined || me === '' ? -1 : this.#seatFor(seats, me);
    if (seats === undefined || seat < 0) {
      // A browser does not tell a page why a connection was refused, so it is opened and closed with the reason.
      ours.accept();
      ours.close(seats === undefined ? NO_ROOM : FULL);
      return new Response(null, { status: 101, webSocket: theirs });
    }
    for (const old of this.#in(seat)) old.close(REPLACED);
    this.ctx.acceptWebSocket(ours, [String(seat)]);
    seats[seat] = me;
    await this.ctx.storage.put('seats', seats);
    ours.send(`!${JSON.stringify({ seat })}`);
    const other = this.#in(1 - seat);
    if (other.length > 0) {
      await this.ctx.storage.deleteAlarm();
      for (const ws of [ours, ...other]) ws.send('!{"here":true}');
    }
    return new Response(null, { status: 101, webSocket: theirs });
  }

  override webSocketMessage(from: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== 'string' || message.length > LONGEST) {
      from.close(TOO_LONG);
      return;
    }
    // Only the server's own messages start so.
    if (message.startsWith('!')) return;
    for (const ws of this.#in(1 - this.#seatOf(from))) ws.send(message);
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.#gone(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.#gone(ws);
  }

  /** Nobody came, or nobody came back. */
  override async alarm(): Promise<void> {
    const left = this.ctx.getWebSockets();
    if (this.#in(0).length > 0 && this.#in(1).length > 0) return;
    for (const ws of left) ws.close(CLOSED);
    await this.ctx.storage.deleteAll();
  }

  #seats(): Promise<string[] | undefined> {
    return this.ctx.storage.get<string[]>('seats');
  }

  /** The seat of a browser: its own again, else a free one, else the one of a player who is not here now. -1 when both are here. */
  #seatFor(seats: readonly string[], me: string): number {
    const own = seats.indexOf(me);
    if (own >= 0) return own;
    if (seats.length < 2) return seats.length;
    return this.#in(1).length === 0 ? 1 : this.#in(0).length === 0 ? 0 : -1;
  }

  #seatOf(ws: WebSocket): number {
    return Number(this.ctx.getTags(ws)[0]);
  }

  #in(seat: number): WebSocket[] {
    return this.ctx.getWebSockets(String(seat)).filter((ws) => ws.readyState === WebSocket.OPEN);
  }

  async #gone(ws: WebSocket): Promise<void> {
    const seat = this.#seatOf(ws);
    try { ws.close(); } catch { /* Closed from the other end already. */ }
    if (this.#in(seat).some((other) => other !== ws)) return;
    const rest = this.#in(1 - seat);
    for (const other of rest) other.send('!{"here":false}');
    if (rest.length === 0 && await this.#seats() !== undefined) await this.ctx.storage.setAlarm(Date.now() + UNUSED);
  }
}
