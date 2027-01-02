// Keeps one game the same on two computers. Each runs the whole game and sends only its own player's commands, which take effect a few ticks after
// they are given. A tick runs only once both players' commands for it are here (docs/PLAN.md, "Two players"). This knows nothing of networks or
// pages: src/net/session.ts feeds it.

import { type CommandType, type DataOf, type Schema, type Sim } from 'display-engine/core';
import { isFly, keepClicks, MOST_TICKS, sendOrder, toOrder, type Order, type Packet } from './wire.ts';

/** Ticks between two checks that both games are the same, two seconds, and between two looks at how well the delay fits. */
export const CHECK = 60;
const LOOK = 60;
/** Looks in a row with ticks to spare before the delay gets shorter, and how many to spare. */
const CALM = 3, PLENTY = 3;
/** Ticks between two short waits of the computer that is ahead. */
const WAITS = 12;

export interface Delays { delay: number; delayLeast: number; delayMost: number }

/** The ticks that a player's commands are known for: all from `first` to `last`. */
interface Line { first: number; last: number; orders: Map<number, readonly Order[]> }

const empty = (tick: number): Line => ({ first: tick, last: tick - 1, orders: new Map() });

export class Lockstep {
  readonly #sim: Sim;
  readonly #rules: Delays;
  /** This player's number, 0 or 1. */
  readonly #seat: number;
  #lines: [Line, Line] = [empty(0), empty(0)];
  /** Given, and not yet in a tick. */
  #given: Order[] = [];
  /** The sim's own way to run ticks, while this stands before it. */
  readonly #tick: Sim['tick'];
  /** The last of this player's ticks that the other has confirmed. */
  #confirmed = -1;
  #delay: number;
  #calm = 0;
  /** The fewest ticks that the other's commands were early since the last look, the last look's figure, and what the other says of this player's. */
  #least = Infinity;
  #spare = 0;
  #theirSpare = 0;
  #looked = 0;
  #waited = 0;
  #measured = -1;
  /** The hashes of the last checks, by tick, and the other's last that this computer has not reached yet. */
  #checks = new Map<number, string>();
  #last: readonly [number, string] = [-1, ''];
  #theirs = new Map<number, string>();
  #alone = false;

  /** Called with the tick when the two games are found to differ. */
  onDiffer: (tick: number) => void = () => {};

  constructor(sim: Sim, seat: number, rules: Delays) {
    this.#sim = sim;
    this.#tick = sim.tick;
    this.#seat = seat;
    this.#rules = rules;
    this.#delay = rules.delay;
  }

  get delay(): number { return this.#delay; }
  get alone(): boolean { return this.#alone; }
  /** The checks that both computers made and that were the same. */
  agreed = 0;

  /** Starts, or starts again, from the state that the sim is in now. Commands of this player that had not taken effect are given again. */
  begin(): void {
    const { tick } = this.#sim.world, mine = this.#lines[this.#seat]!;
    const undone: Order[] = [];
    for (let t = Math.max(tick, mine.first); t <= mine.last; t++) undone.push(...mine.orders.get(t) ?? []);
    this.#given = [...undone, ...this.#given];
    this.#lines = [empty(tick), empty(tick)];
    this.#sim.tick = (n = 1) => { for (let i = 0; i < n; i++) this.#run(); };
    this.#confirmed = tick - 1;
    this.#checks.clear();
    this.#theirs.clear();
    this.#last = [-1, ''];
    this.#alone = false;
    this.#look(tick);
    this.#spare = this.#theirSpare = 1;
  }

  /** Lets the sim run by itself again. */
  end(): void {
    this.#sim.tick = this.#tick;
  }

  /** Runs one tick, with the commands of both players, always in the same order. */
  #run(): void {
    const { tick } = this.#sim.world;
    for (const [player, line] of this.#lines.entries()) {
      if (line.last < tick) throw new Error(`tick ${tick} cannot run: the commands of player ${player} are not here yet`);
      for (const order of line.orders.get(tick) ?? []) sendOrder(this.#sim, order, player);
    }
    this.#tick.call(this.#sim, 1);
  }

  /** Forgets what was given and has not taken effect, for a new match. */
  forget(): void {
    this.#given = [];
    this.#lines = [empty(0), empty(0)];
  }

  /** Gives a command of this player's. */
  give<S extends Schema>(type: CommandType<S>, data: Partial<DataOf<S>>): void {
    this.#given.push(toOrder(type, data));
  }

  /** From here on, the game goes on without the other player. `orders` are given for them at once: the computer takes their seat. */
  goOn(orders: readonly Order[]): void {
    const theirs = this.#lines[1 - this.#seat]!;
    theirs.orders.set(++theirs.last, orders);
    this.#alone = true;
  }

  /** Call between ticks, before running any. Puts what was given into ticks, and returns the first tick that may not run yet. */
  ready(): number {
    const { world } = this.#sim, { tick } = world, mine = this.#lines[this.#seat]!, theirs = this.#lines[1 - this.#seat]!;
    this.#check(tick);
    while (mine.last < tick + this.#delay) mine.orders.set(++mine.last, this.#next());
    if (this.#alone) while (theirs.last < mine.last) theirs.orders.set(++theirs.last, []);
    this.#measure(tick, theirs.last - tick);

    const open = Math.min(mine.last, theirs.last) + 1;
    this.#prune(tick);
    // Never past the next check, which needs the state of its very tick.
    return Math.min(open, (Math.floor(tick / CHECK) + 1) * CHECK);
  }

  /** True when this computer runs ahead of the other and should let a tick's time pass. */
  shouldWait(): boolean {
    const { tick } = this.#sim.world;
    if (this.#alone || this.#spare >= this.#theirSpare - 1 || tick - this.#waited < WAITS) return false;
    this.#waited = tick;
    return true;
  }

  /** What to tell the other computer now. */
  tell(): Pick<Packet, 'from' | 'orders' | 'have' | 'spare' | 'check'> {
    const mine = this.#lines[this.#seat]!, from = Math.max(mine.first, this.#confirmed + 1), orders: (readonly Order[])[] = [];
    for (let t = from; t <= mine.last && orders.length < MOST_TICKS; t++) orders.push(mine.orders.get(t) ?? []);
    return { from, orders, have: this.#lines[1 - this.#seat]!.last, spare: this.#spare, check: this.#last };
  }

  /** Takes what the other computer told. */
  hear({ from, orders, have, spare, check }: Pick<Packet, 'from' | 'orders' | 'have' | 'spare' | 'check'>): void {
    const mine = this.#lines[this.#seat]!, theirs = this.#lines[1 - this.#seat]!;
    if (from <= theirs.last + 1) {
      for (let t = theirs.last + 1; t < from + orders.length; t++) theirs.orders.set(++theirs.last, orders[t - from]!);
    }
    // Packets may come out of order, so an older one must not take back what a newer one confirmed.
    if (have > this.#confirmed && have <= mine.last) this.#confirmed = have;
    this.#theirSpare = spare;
    if (check[0] >= 0 && check[0] % CHECK === 0) this.#compare(check[0], check[1]);
  }

  /** The commands for one tick: everything given, with no more than one way to fly, and no click lost. */
  #next(): readonly Order[] {
    const given = this.#given;
    this.#given = [];
    let fly: Order | undefined, kept: Order | undefined;
    const out: Order[] = [];
    for (const order of given) {
      if (!isFly(order)) { out.push(order); continue; }
      kept = keepClicks(kept ?? fly ?? order, order);
      fly = order;
    }
    if (fly !== undefined) out.push(kept ?? fly);
    // The button goes up again in the next tick.
    if (kept !== undefined) this.#given.push(fly!);
    return out;
  }

  #check(tick: number): void {
    if (tick % CHECK !== 0 || this.#checks.has(tick) || this.#alone) return;
    const hash = this.#sim.hash();
    this.#checks.set(tick, hash);
    this.#last = [tick, hash];
    const theirs = this.#theirs.get(tick);
    if (theirs !== undefined) this.#judge(tick, hash, theirs);
  }

  #compare(tick: number, hash: string): void {
    if (this.#theirs.has(tick)) return;
    const mine = this.#checks.get(tick);
    if (mine === undefined && tick < this.#sim.world.tick) return;
    this.#theirs.set(tick, hash);
    if (mine !== undefined) this.#judge(tick, mine, hash);
  }

  #judge(tick: number, mine: string, theirs: string): void {
    for (const kept of [this.#checks, this.#theirs]) for (const t of kept.keys()) if (t < tick) kept.delete(t);
    if (mine === theirs) this.agreed += 1;
    else this.onDiffer(tick);
  }

  /** Looks how early the other's commands come, and fits this player's delay to what the other says of theirs. */
  #measure(tick: number, early: number): void {
    if (tick === this.#measured && early >= 0) return;
    this.#measured = tick;
    this.#least = Math.min(this.#least, early);
    if (tick - this.#looked < LOOK) return;
    this.#look(tick);
    const { delayLeast, delayMost } = this.#rules;
    this.#calm = this.#theirSpare >= PLENTY ? this.#calm + 1 : 0;
    if (this.#theirSpare < 1 && this.#delay < delayMost) this.#delay += 1;
    else if (this.#calm >= CALM && this.#delay > delayLeast) {
      this.#delay -= 1;
      this.#calm = 0;
    }
  }

  #look(tick: number): void {
    this.#looked = tick;
    this.#spare = Number.isFinite(this.#least) ? this.#least : 0;
    this.#least = Infinity;
  }

  #prune(tick: number): void {
    for (const line of this.#lines) {
      const done = line === this.#lines[this.#seat] ? Math.min(tick, this.#alone ? tick : this.#confirmed + 1) : tick;
      for (; line.first < done; line.first++) line.orders.delete(line.first);
    }
  }
}
