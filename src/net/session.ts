// A match between two people: who starts it, when it waits and why, what happens when one goes away, and how two games that came apart are made the
// same again. It knows neither the page nor the network: `Table` is the game it is played on, and `Link` the way to the other computer.

import { type CommandType, type DataOf, type Schema, type Sim, type Snapshot } from 'display-engine/core';
import { TakeSeat } from '../sim/seats.ts';
import { type Link } from './link.ts';
import { Lockstep, type Delays } from './lockstep.ts';
import { MOST_PIECES, pack, unpack } from './pack.ts';
import { readPacket, toOrder, WIRE_VERSION, writePacket, type Mood, type Packet } from './wire.ts';

/** The game that a match is played on. */
export interface Table {
  readonly sim: Sim;
  /** The time in milliseconds. Messages also come while no turn is taken, such as in a hidden tab, so the last turn's time would not do. */
  now(): number;
  /** Loads the match's level from its beginning. Only the player who opened the room does this. */
  start(): Promise<void>;
  /** Puts the other computer's game in place of this one. `fresh` is true for the beginning of a match. */
  restore(snapshot: Snapshot, fresh: boolean): Promise<void>;
  /** True while the computer flies this player's wizard. */
  isComputer(player: number): boolean;
}

export interface Rules extends Delays {
  waits: number;
  lost: number;
  takeover: number;
  count: number;
  standIn: string;
  standInName: string;
}

/** What the page tells the player about the other one. `seconds` counts down to what happens next. */
export interface Notice {
  kind: 'meeting' | 'starting' | 'count' | 'waiting' | 'menu' | 'hidden' | 'lost' | 'alone' | 'left' | 'rejoining';
  seconds: number;
}

/** Milliseconds between two packets when there is nothing new to say, and until a state that seems lost is sent again. */
const REPEAT = 50, RESEND = 5000;

interface Hello { k: 'hello'; wire: number; build: string; content: string; has: boolean }
interface Piece { k: 'state'; epoch: number; fresh: boolean; part: number; parts: number; data: string }
type Message = Hello | Piece | { k: 'leave' };

export class Session {
  readonly #link: Link;
  readonly #table: Table;
  readonly #rules: Rules;
  readonly #seat: number;
  readonly #build: string;
  readonly #content: string;
  readonly #steps: Lockstep;

  /** Which state the match goes on from: each one that is sent has a higher number. 0 before the match. */
  #epoch = 0;
  #theirEpoch = 0;
  #mood: Mood = 'play';
  #theirMood: Mood = 'play';
  /** The tick that the other player's game has reached, as last told. */
  #theirTick = -1;
  /** Whether the other goes on without this player, and whether they said that they leave. */
  #theyGoOn = false;
  #theyLeft = false;
  #differ = false;
  /** The state being loaded, and true while one is made or a match is starting. */
  #loading = 0;
  #busy = false;
  #pieces: (string | undefined)[] = [];
  #piecesOf = 0;
  /** The last state sent, in case it must go again. */
  #sent: { pieces: string[]; fresh: boolean; at: number } | undefined;
  #now = 0;
  #heardAt = -Infinity;
  #hiddenAt = -1;
  #told = -Infinity;
  #toldTo = -1;
  /** When play could last go on, when the count started, or -1 for none, and the tick then. */
  #movedAt = 0;
  #countFrom = -1;
  #stood = true;
  /** True while two games that came apart are made the same: play goes on with no count. */
  #mends = false;
  #tickThen = -1;
  #holdUntil = 0;
  #closed = false;

  notice: Notice | undefined = { kind: 'meeting', seconds: 0 };
  /** Set when the two cannot play together: `version` when their games differ, and `broken` when a state could not be used. */
  trouble: 'version' | 'broken' | '' = '';
  /** How often the two games came apart and were made the same again. */
  mended = 0;

  constructor(link: Link, seat: number, table: Table, rules: Rules, about: { build: string; content: string }) {
    this.#link = link;
    this.#seat = seat;
    this.#table = table;
    this.#rules = rules;
    this.#build = about.build;
    this.#content = about.content;
    this.#steps = new Lockstep(table.sim, seat, rules);
    this.#steps.onDiffer = (tick) => {
      if (this.#differ) return;
      this.#differ = true;
      console.warn(`the two games differ at tick ${tick}`);
    };
    link.onMessage = (message) => this.#hear(message);
    link.onPeer = (here) => { if (here) this.#tell({ k: 'hello', wire: WIRE_VERSION, build: this.#build, content: this.#content, has: this.#epoch > 0 }); };
  }

  get seat(): number { return this.#seat; }
  get delay(): number { return this.#steps.delay; }
  get alone(): boolean { return this.#steps.alone; }
  get agreed(): number { return this.#steps.agreed; }
  /** True once there is a match, whoever is there. */
  get started(): boolean { return this.#epoch > 0; }
  /** True when the other player is ready to play again. */
  get theyAreReady(): boolean { return this.#theirMood === 'again'; }

  /** Gives a command of this player's. It takes effect a few ticks later. */
  give<S extends Schema>(type: CommandType<S>, data: Partial<DataOf<S>>): void {
    if (this.started && this.#loading === 0) this.#steps.give(type, data);
  }

  /** Call often, between ticks. Returns the first tick that may not run yet. */
  update(mood: Mood): number {
    this.#now = this.#table.now();
    this.#mood = mood;
    const { tick } = this.#table.sim.world;
    if (this.#closed || this.trouble !== '') return tick;
    if (this.started && !this.#busy && this.#loading === 0) {
      this.#mind();
      const open = this.#steps.ready();
      const gate = this.#mayRun(open) ? open : tick;
      this.#say();
      return gate;
    }
    if (this.#loading > 0 || this.#busy) this.notice = { kind: 'starting', seconds: 0 };
    else this.notice = { kind: 'meeting', seconds: 0 };
    if (this.started || this.#loading > 0) this.#say();
    return tick;
  }

  /** Leaves the match, so that the other can go on at once. */
  leave(): void {
    if (this.#closed) return;
    this.#tell({ k: 'leave' });
    this.#closed = true;
    this.#steps.end();
    this.#link.close();
  }

  /** Decides what this player's computer must do about the other one. */
  #mind(): void {
    const now = this.#now, silent = now - this.#heardAt;
    if (this.#theirMood !== 'hidden') this.#hiddenAt = -1;
    else if (this.#hiddenAt < 0) this.#hiddenAt = now;
    if (this.#seat === 0 && this.#differ) {
      this.mended += 1;
      this.#send(false);
      this.#mends = true;
      return;
    }
    if (this.#seat === 0 && this.#mood === 'again' && this.#theirMood === 'again') {
      void this.#begin();
      return;
    }
    if (!this.#steps.alone && this.#mood !== 'hidden' && !this.#theyGoOn
      && (this.#theyLeft || silent > this.#rules.takeover * 1000 || (this.#hiddenAt >= 0 && now - this.#hiddenAt > this.#rules.takeover * 1000))) {
      this.#steps.goOn([toOrder(TakeSeat, { mind: this.#rules.standIn, name: this.#rules.standInName })]);
      this.#theirMood = 'play';
    }
    if (this.#sent !== undefined && !this.#steps.alone) {
      if (this.#theirEpoch === this.#epoch) this.#sent = undefined;
      else if (silent < 1000 && now - this.#sent.at > RESEND) this.#post();
    }
  }

  /** Says whether play goes on, and if not, why. */
  #mayRun(open: number): boolean {
    const now = this.#now, silent = now - this.#heardAt, { waits, lost, takeover, count } = this.#rules, { tick } = this.#table.sim.world;
    const left = (since: number): number => Math.max(0, Math.ceil(takeover - since / 1000));
    const stand = (kind: Notice['kind'], seconds = 0): false => {
      this.notice = { kind, seconds };
      this.#stood = !this.#mends || kind !== 'starting';
      this.#countFrom = -1;
      return false;
    };
    if (this.#theyGoOn) return stand('rejoining');
    // Whoever stops may be a few ticks ahead. This computer still plays those, so that both stop at the same moment, and both see the end of a match.
    const behind = open > tick && tick < this.#theirTick;
    if (!this.#steps.alone) {
      if (this.#theirEpoch !== this.#epoch && this.#sent !== undefined && silent < lost * 1000) return stand('starting');
      if (silent > lost * 1000) return stand('lost', left(silent));
      if (this.#theirMood === 'hidden') return stand('hidden', left(now - Math.max(0, this.#hiddenAt))) || (behind && this.#mood === 'play');
      if (this.#theirMood !== 'play') return stand('menu') || (behind && this.#mood === 'play');
    }
    if (this.#mood !== 'play') return stand('menu');
    if (this.#stood && !this.#steps.alone) {
      if (this.#countFrom < 0) this.#countFrom = now;
      const more = count - (now - this.#countFrom) / 1000;
      if (more > 0) {
        this.notice = { kind: 'count', seconds: Math.ceil(more) };
        return false;
      }
    }
    if (this.#stood) this.#movedAt = now;
    this.#stood = this.#mends = false;
    if (tick !== this.#tickThen) { this.#tickThen = tick; this.#movedAt = now; }
    if (now - this.#movedAt > waits * 1000) this.notice = { kind: 'waiting', seconds: 0 };
    else this.notice = this.#steps.alone ? { kind: this.#theyLeft ? 'left' : 'alone', seconds: 0 } : undefined;
    // The computer that runs ahead lets one tick's time go by now and then, so that neither always waits for the other.
    if (this.#steps.shouldWait()) this.#holdUntil = now + this.#table.sim.world.dt * 1000;
    return open > tick && now >= this.#holdUntil;
  }

  #tell(message: Message): void {
    this.#link.send(JSON.stringify(message));
  }

  /** Sends a packet when there are new commands in it, and now and then without. */
  #say(): void {
    const told = this.#steps.tell(), last = told.from + told.orders.length;
    if (last === this.#toldTo && this.#now - this.#told < REPEAT) return;
    this.#toldTo = last;
    this.#told = this.#now;
    this.#link.sendFast(writePacket({ epoch: this.#epoch, mood: this.#mood, alone: this.#steps.alone, loading: this.#loading, at: this.#table.sim.world.tick, ...told }));
  }

  #hear(text: string): void {
    if (this.#closed) return;
    this.#now = this.#table.now();
    let given: unknown;
    try { given = JSON.parse(text); } catch { return; }
    if (Array.isArray(given)) {
      const packet = readPacket(given);
      if (packet !== undefined) this.#hearPacket(packet);
      return;
    }
    if (given === null || typeof given !== 'object') return;
    const message = given as Message;
    if (message.k === 'hello') this.#hearHello(message);
    else if (message.k === 'state') this.#hearPiece(message);
    else if (message.k === 'leave') this.#theyLeft = this.started;
  }

  #hearPacket(packet: Packet): void {
    this.#heardAt = this.#now;
    this.#theirEpoch = packet.epoch;
    if (packet.loading > 0 && this.#sent !== undefined && packet.loading === this.#epoch) this.#sent.at = this.#now;
    if (!this.started || this.#loading > 0 || this.#busy) return;
    if (this.#steps.alone) {
      // They are back. When both went on alone, the game of the one who opened the room counts.
      if (packet.mood === 'play' && !this.#theyLeft && (this.#seat === 0 || !packet.alone)) this.#send(false);
      return;
    }
    this.#theyGoOn = packet.alone;
    if (packet.epoch !== this.#epoch || packet.alone) return;
    this.#theirMood = packet.mood;
    this.#theirTick = Math.max(this.#theirTick, packet.at);
    this.#steps.hear(packet);
  }

  #hearHello({ wire, build, content, has }: Hello): void {
    this.#heardAt = this.#now;
    this.#theyLeft = false;
    if (wire !== WIRE_VERSION || build !== this.#build || content !== this.#content) {
      this.trouble = 'version';
      return;
    }
    if (has || this.#busy || this.#loading > 0) return;
    // They have no game: either this is the beginning, or they come back with an empty hand.
    if (this.started) this.#send(false);
    else if (this.#seat === 0) void this.#begin();
  }

  /** Starts a match, as the player who opened the room. */
  async #begin(): Promise<void> {
    this.#busy = true;
    this.#steps.end();
    try {
      await this.#table.start();
      if (this.#closed) return;
      this.#steps.forget();
      this.#theyGoOn = false;
      this.#send(true);
    } catch (err) {
      console.error(err);
      this.trouble = 'broken';
    } finally {
      this.#busy = false;
    }
  }

  /** Sends this computer's game to the other, and goes on from it once they have it. */
  #send(fresh: boolean): void {
    this.#epoch = Math.max(this.#epoch, this.#theirEpoch) + 1;
    this.#differ = false;
    this.#theirMood = 'play';
    this.#theirTick = -1;
    this.#theyLeft = false;
    this.#hiddenAt = -1;
    this.#steps.begin();
    const epoch = this.#epoch, snapshot = this.#table.sim.snapshot();
    this.#sent = { pieces: [], fresh, at: this.#now };
    void pack(snapshot).then((pieces) => {
      if (this.#closed || epoch !== this.#epoch) return;
      this.#sent = { pieces, fresh, at: this.#now };
      this.#post();
    });
  }

  #post(): void {
    const { pieces, fresh } = this.#sent!;
    this.#sent!.at = this.#now;
    pieces.forEach((data, part) => this.#tell({ k: 'state', epoch: this.#epoch, fresh, part, parts: pieces.length, data }));
  }

  #hearPiece({ epoch, fresh, part, parts, data }: Piece): void {
    this.#heardAt = this.#now;
    if (![epoch, part, parts].every(Number.isInteger) || typeof data !== 'string' || parts < 1 || parts > MOST_PIECES || part < 0 || part >= parts) return;
    if (epoch <= this.#epoch || epoch === this.#loading || epoch < this.#piecesOf || this.#busy) return;
    if (epoch !== this.#piecesOf || this.#pieces.length !== parts) {
      this.#piecesOf = epoch;
      this.#pieces = Array.from({ length: parts });
    }
    this.#pieces[part] = data;
    if (this.#pieces.every((p) => p !== undefined)) void this.#load(epoch, fresh === true, this.#pieces as string[]);
  }

  async #load(epoch: number, fresh: boolean, pieces: readonly string[]): Promise<void> {
    // What this player gave lately is still worth something only when play was not broken off.
    const goesOn = this.started && !fresh && !this.#steps.alone && !this.#theyGoOn;
    this.#loading = epoch;
    try {
      const snapshot = await unpack(pieces) as Snapshot;
      if (this.#closed || this.#loading !== epoch) return;
      await this.#table.restore(snapshot, fresh || !this.started);
      if (this.#closed) return;
      this.#epoch = this.#theirEpoch = epoch;
      this.#theyGoOn = this.#theyLeft = this.#differ = false;
      this.#theirMood = 'play';
      this.#theirTick = -1;
      this.#sent = undefined;
      this.#stood = !goesOn;
      if (!goesOn) this.#steps.forget();
      this.#steps.begin();
      if (this.#table.isComputer(this.#seat)) this.#steps.give(TakeSeat, {});
      this.#pieces = [];
    } catch (err) {
      console.error(err);
      this.trouble = 'broken';
    } finally {
      this.#loading = 0;
    }
  }
}

