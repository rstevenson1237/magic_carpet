// The real link between two browsers. They find each other in a room (rooms/), and then connect directly with WebRTC. Until that works, and where a home
// network does not allow it, everything goes through the room. Either way may fail and come back during a match: packets repeat what is missing, and
// src/net/session.ts sorts out the rest.

import { type Link, type LinkEnd } from './link.ts';

/** The reasons of rooms/src/rooms.ts that end a link for good. */
const ENDS: Readonly<Record<number, LinkEnd>> = { 4004: 'no-room', 4009: 'full', 4001: 'closed', 4008: 'closed' };
/** Milliseconds between tries to reach the room again, to a question whether the line holds, and until a direct connection is tried again. */
const AGAIN = 2000, ASKS = 20_000, RETRY = 15_000;
/** The most bytes that may wait to go out before packets that may be lost are left out. */
const CROWDED = 60_000;

type Signal = { rtc: 'offer' | 'answer'; sdp: string } | { rtc: 'ice'; ice: RTCIceCandidateInit | null };

export interface InternetOptions {
  /** The address of the room server. */
  rooms: string;
  stun: string;
  /** False to send everything through the room, to test that way. */
  direct: boolean;
}

/** Asks the room server for a new room, and gives its code. */
export async function openRoom(rooms: string): Promise<string> {
  const answer = await fetch(new URL('/rooms', rooms), { method: 'POST', signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(`the room server answered ${answer.status}`);
  return (await answer.json() as { code: string }).code;
}

export class Internet implements Link {
  onMessage: (message: string) => void = () => {};
  onPeer: (here: boolean) => void = () => {};
  /** Called once, when the room has given this browser its seat. */
  onSeat: (seat: number) => void = () => {};
  /** Called when the link has ended for good. */
  onEnd: (why: LinkEnd) => void = () => {};

  readonly #options: InternetOptions;
  readonly #address: string;
  #room: WebSocket | undefined;
  #seat = -1;
  #tries = 0;
  #here = false;
  #closed = false;
  #asking: ReturnType<typeof setInterval>;
  #rtc: RTCPeerConnection | undefined;
  #sure: RTCDataChannel | undefined;
  #fast: RTCDataChannel | undefined;
  #retry: ReturnType<typeof setTimeout> | undefined;
  /** Ways that came before the description they belong to. */
  #early: (RTCIceCandidateInit | null)[] = [];

  constructor(code: string, me: string, options: InternetOptions) {
    this.#options = options;
    const address = new URL(`/rooms/${code}?me=${encodeURIComponent(me)}`, options.rooms);
    address.protocol = address.protocol === 'http:' ? 'ws:' : 'wss:';
    this.#address = address.href;
    this.#asking = setInterval(() => { if (this.#room?.readyState === WebSocket.OPEN) this.#room.send('?'); }, ASKS);
    this.#enter();
  }

  /** How messages go now. */
  get way(): 'direct' | 'room' | 'none' {
    return this.#sure?.readyState === 'open' && this.#fast?.readyState === 'open' ? 'direct' : this.#room?.readyState === WebSocket.OPEN && this.#here ? 'room' : 'none';
  }

  send(message: string): void {
    if (this.way === 'direct') this.#sure!.send(message);
    else if (this.way === 'room') this.#room!.send(message);
  }

  sendFast(message: string): void {
    const way = this.way;
    if (way === 'direct' && this.#fast!.bufferedAmount < CROWDED) this.#fast!.send(message);
    else if (way === 'room' && this.#room!.bufferedAmount < CROWDED) this.#room!.send(message);
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    clearInterval(this.#asking);
    clearTimeout(this.#retry);
    // What was sent last, such as that this player leaves, goes out before the line closes.
    const room = this.#room, rtc = this.#rtc;
    setTimeout(() => {
      room?.close();
      rtc?.close();
    }, 300);
  }

  #enter(): void {
    if (this.#closed) return;
    const room = this.#room = new WebSocket(this.#address);
    room.onmessage = ({ data }) => { if (room === this.#room && typeof data === 'string') this.#heard(data); };
    room.onclose = ({ code }) => {
      if (room !== this.#room || this.#closed) return;
      const end = ENDS[code];
      // A match that goes on directly does not need the room, whatever became of it.
      if (end !== undefined && this.way !== 'direct') { this.#end(end); return; }
      if (end !== undefined) return;
      if (this.#seat < 0 && ++this.#tries >= 3) { this.#end('unreachable'); return; }
      if (this.way !== 'direct') this.#here = false;
      setTimeout(() => this.#enter(), AGAIN);
    };
  }

  #end(why: LinkEnd): void {
    this.close();
    this.onEnd(why);
  }

  #heard(data: string): void {
    if (data === '!') return;
    if (data.startsWith('!')) {
      const said = JSON.parse(data.slice(1)) as { seat?: number; here?: boolean };
      if (said.seat !== undefined && this.#seat < 0) {
        this.#seat = said.seat;
        this.onSeat(said.seat);
      }
      if (said.here !== undefined) this.#peer(said.here);
      return;
    }
    if (data.startsWith('{"rtc"')) {
      void this.#signal(JSON.parse(data) as Signal).catch((err: unknown) => console.warn('no direct connection:', err));
      return;
    }
    this.onMessage(data);
  }

  #peer(here: boolean): void {
    this.#here = here;
    // Whoever comes may be a page that was loaded again, which knows nothing of the old direct connection.
    if (here) {
      this.#rtc?.close();
      this.#rtc = this.#sure = this.#fast = undefined;
    }
    this.onPeer(here);
    // The one who opened the room calls the other.
    if (here && this.#seat === 0) this.#call();
  }

  #say(signal: Signal): void {
    if (this.#room?.readyState === WebSocket.OPEN) this.#room.send(JSON.stringify(signal));
  }

  #connection(): RTCPeerConnection {
    this.#rtc?.close();
    this.#sure = this.#fast = undefined;
    this.#early = [];
    const rtc = this.#rtc = new RTCPeerConnection({ iceServers: this.#options.stun === '' ? [] : [{ urls: this.#options.stun }] });
    rtc.onicecandidate = ({ candidate }) => this.#say({ rtc: 'ice', ice: candidate?.toJSON() ?? null });
    rtc.onconnectionstatechange = () => {
      if (rtc !== this.#rtc || rtc.connectionState !== 'failed') return;
      this.#sure = this.#fast = undefined;
      clearTimeout(this.#retry);
      if (this.#seat === 0 && !this.#closed) this.#retry = setTimeout(() => { if (this.#here && this.way !== 'direct') this.#call(); }, RETRY);
    };
    // Both sides name the same two channels, so that neither has to wait to be told of them.
    this.#sure = this.#channel(rtc.createDataChannel('sure', { negotiated: true, id: 0 }));
    this.#fast = this.#channel(rtc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }));
    return rtc;
  }

  #channel(channel: RTCDataChannel): RTCDataChannel {
    channel.onmessage = ({ data }) => { if (typeof data === 'string' && !this.#closed) this.onMessage(data); };
    return channel;
  }

  #call(): void {
    if (!this.#options.direct || typeof RTCPeerConnection === 'undefined') return;
    const rtc = this.#connection();
    void rtc.setLocalDescription().then(() => this.#say({ rtc: 'offer', sdp: rtc.localDescription!.sdp })).catch((err: unknown) => console.warn('no direct connection:', err));
  }

  async #signal(signal: Signal): Promise<void> {
    if (!this.#options.direct || typeof RTCPeerConnection === 'undefined') return;
    if (signal.rtc === 'offer') {
      const rtc = this.#connection();
      await rtc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
      await this.#takeEarly(rtc);
      await rtc.setLocalDescription();
      this.#say({ rtc: 'answer', sdp: rtc.localDescription!.sdp });
      return;
    }
    const rtc = this.#rtc;
    if (rtc === undefined) return;
    if (signal.rtc === 'ice') {
      if (rtc.remoteDescription === null) this.#early.push(signal.ice);
      else await rtc.addIceCandidate(signal.ice ?? undefined);
    } else if (rtc.signalingState === 'have-local-offer') {
      await rtc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
      await this.#takeEarly(rtc);
    }
  }

  async #takeEarly(rtc: RTCPeerConnection): Promise<void> {
    for (const ice of this.#early.splice(0)) await rtc.addIceCandidate(ice ?? undefined);
  }
}
