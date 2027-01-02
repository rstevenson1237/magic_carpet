// Two computers in one program, for tests: each has a game of its own, and a link in memory joins them, as bad as a test wants it. Time is made up, so
// that a match takes no longer than its ticks need.

import { loadLevel } from 'display-engine/content';
import { playAsBot } from '../bot.ts';
import { content } from '../content.gen.ts';
import { createGameSim } from '../headless.ts';
import { FriendKind } from '../sim/friend.ts';
import { Rival } from '../sim/mind.ts';
import { Wizard } from '../sim/wizard.ts';
import { troubled, type Link, type Trouble } from './link.ts';
import { Session } from './session.ts';
import { type Mood } from './wire.ts';
import { type Sim } from 'display-engine/core';

/** Milliseconds between two pictures. */
const FRAME = 1000 / 60;

export class Side {
  mood: Mood = 'play';
  /** False while this computer is asleep or cut off: it neither runs nor hears. */
  awake = true;
  /** How the scripted player flies, or '' for nobody at the controls. */
  mind = 'duelist';
  session!: Session;
  #owed = 0;
  #was = -1;
  /** Milliseconds in which this side's game stood still, while both were there to play. */
  stalled = 0;

  readonly sim: Sim;
  readonly seat: number;
  constructor(sim: Sim, seat: number) {
    this.sim = sim;
    this.seat = seat;
  }

  /** One picture of this computer, which runs as many ticks as the time asks and the match allows. */
  frame(ms: number): void {
    const { sim, session } = this, dt = 1000 * sim.world.dt;
    const gate = session.update(this.mood);
    if (sim.world.tick !== this.#was && this.mind !== '') {
      this.#was = sim.world.tick;
      playAsBot(sim, this.seat, this.mind, (type, data) => session.give(type, data));
    }
    this.#owed += ms;
    while (this.#owed >= dt && sim.world.tick < gate) {
      sim.tick();
      this.#owed -= dt;
    }
    if (this.#owed >= dt) {
      this.stalled += ms;
      this.#owed = 0;
    }
  }
}

export class Pair {
  now = 0;
  readonly sides: [Side, Side];
  /** True while nothing gets through. */
  cut = false;
  readonly #later: { at: number; then: () => void }[] = [];
  readonly #links: [Link, Link];
  readonly #trouble: Trouble;
  readonly #dice: () => number;
  readonly #level: string;
  sent = 0;

  private constructor(sims: [Sim, Sim], level: string, trouble: Trouble) {
    let state = 7;
    this.#dice = () => { state = (state * 48271) % 2147483647; return state / 2147483647; };
    this.#trouble = trouble;
    this.#level = level;
    this.sides = [new Side(sims[0], 0), new Side(sims[1], 1)];
    this.#links = this.#join();
    for (const side of this.sides) this.#seat(side);
    this.meet();
  }

  static async open(level: string, trouble: Trouble = { delay: 0, uneven: 0, loss: 0 }): Promise<Pair> {
    return new Pair([await createGameSim(), await createGameSim()], level, trouble);
  }

  /** Says to both that the other is there, as the room does. */
  meet(): void {
    for (const link of this.#links) link.onPeer(true);
  }

  /** Gives one side a message that the other never sent. */
  tell(seat: 0 | 1, message: string): void {
    this.#links[seat].onMessage(message);
  }

  /** Starts a computer's page again: it has forgotten the match. */
  async reload(seat: 0 | 1): Promise<void> {
    const side = new Side(await createGameSim(), seat);
    this.sides[seat] = side;
    this.#seat(side);
    this.meet();
  }

  /** Lets so many seconds go by, a picture at a time, until `done`. */
  async run(seconds: number, done: () => boolean = () => false): Promise<void> {
    for (const until = this.now + seconds * 1000; this.now < until && !done();) {
      this.now += FRAME;
      const due = this.#later.filter((l) => l.at <= this.now).sort((a, b) => a.at - b.at);
      for (const l of due) {
        this.#later.splice(this.#later.indexOf(l), 1);
        l.then();
      }
      for (const side of this.sides) if (side.awake) side.frame(FRAME);
      // States are packed and loaded in promises. Waiting for real now and then lets them come.
      if (this.sides.some((s) => s.session.notice?.kind === 'starting' || !s.session.started)) await new Promise((then) => setTimeout(then, 1));
    }
  }

  #seat(side: Side): void {
    const rules = content.get(FriendKind, 'default'), { sim } = side;
    side.session = new Session(this.#links[side.seat]!, side.seat, {
      sim,
      now: () => this.now,
      start: async () => { loadLevel(sim.world, this.#level); },
      restore: async (snapshot) => { sim.restore(snapshot); },
      isComputer: (player) => sim.world.query(Wizard, Rival).entities().some((e) => sim.world.need(e, Wizard).player === player),
    }, rules, { build: 'test', content: content.hash });
  }

  #join(): [Link, Link] {
    const ends = [0, 1].map((): Link => ({ send: () => {}, sendFast: () => {}, onMessage: () => {}, onPeer: () => {}, close: () => {} }));
    ends.forEach((end, i) => {
      const pass = (message: string): void => {
        this.sent += message.length;
        if (!this.cut && this.sides[1 - i]!.awake) ends[1 - i]!.onMessage(message);
      };
      end.send = end.sendFast = pass;
    });
    return ends.map((end) => troubled(end, this.#trouble, (ms, then) => { this.#later.push({ at: this.now + ms, then }); }, this.#dice)) as [Link, Link];
  }
}
