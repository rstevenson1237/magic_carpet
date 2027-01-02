// What two computers send each other, as short text. Whatever arrives is checked here before the game sees it: a message that is not what it
// should be is dropped.

import { type CommandType, type DataOf, type Schema, type Sim } from 'display-engine/core';
import { Fly } from '../sim/flight.ts';
import { TakeSeat } from '../sim/seats.ts';
import { Choose } from '../sim/spells.ts';

/** Raised by 1 when computers with and without a change could not play together. */
export const WIRE_VERSION = 1;

/** A player's command: its place in `SENT`, then its fields in the order of its schema. */
export type Order = readonly [number, ...(string | number | boolean)[]];

/** The commands that a player can send. Nothing else is taken from the other computer. */
const SENT: readonly CommandType[] = [Fly as CommandType, Choose as CommandType, TakeSeat as CommandType];
const FIELDS = SENT.map((type) => Object.entries(type.schema));
const FLY = SENT.indexOf(Fly as CommandType);

/** A command as it goes to the other computer. Both computers give the game what this says, so that no rounding can differ. */
export function toOrder<S extends Schema>(type: CommandType<S>, data: Partial<DataOf<S>>): Order {
  const at = SENT.indexOf(type as unknown as CommandType);
  if (at < 0) throw new Error(`command ${type.name} is not one that a player can send`);
  const given = data as Record<string, string | number | boolean | undefined>;
  return [at, ...FIELDS[at]!.map(([name, field]) => {
    const value = given[name] ?? field.create() as string | number | boolean;
    return typeof value === 'boolean' ? Number(value) : typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value;
  })];
}

/** Gives a command to the game, for the next tick. */
export function sendOrder(sim: Sim, order: Order, player: number): void {
  const data = Object.fromEntries(FIELDS[order[0]]!.map(([name, field], i) => [name, field.kind === 'bool' ? order[i + 1] === 1 : order[i + 1]!]));
  sim.send(SENT[order[0]]!, data as Partial<DataOf<Schema>>, { player });
}

const isWhole = (v: unknown): v is number => Number.isInteger(v);

export function isOrder(given: unknown): given is Order {
  if (!Array.isArray(given) || !isWhole(given[0])) return false;
  const fields = FIELDS[given[0]];
  return fields !== undefined && given.length === fields.length + 1 && fields.every(([, field], i) => {
    const value: unknown = given[i + 1];
    if (field.kind === 'bool') return value === 0 || value === 1;
    if (field.kind === 'num') return typeof value === 'number' && Number.isFinite(value);
    return typeof value === 'string' && value.length < 64 && (field.info.values === undefined || field.info.values.includes(value));
  });
}

/** A click that the next command would have overwritten in the same tick. Gives the command that keeps it, or nothing when none was lost. */
export function keepClicks(older: Order, newer: Order): Order | undefined {
  if (older[0] !== FLY || newer[0] !== FLY) return undefined;
  const merged = newer.map((v, i) => (i > 0 && FIELDS[FLY]![i - 1]![1].kind === 'bool' ? Math.max(Number(v), Number(older[i])) : v)) as unknown as Order;
  return merged.some((v, i) => v !== newer[i]) ? merged : undefined;
}
export const isFly = (order: Order): boolean => order[0] === FLY;

/** What a player is doing: playing, in a menu, in another tab, or ready to play again after the end. */
export const MOODS = ['play', 'menu', 'hidden', 'again'] as const;
export type Mood = (typeof MOODS)[number];

/** What goes over many times a second. Each repeats all that the other has not confirmed, so that one that is lost needs no asking for. */
export interface Packet {
  /** The number of the state that the match last started from. Packets from before it mean nothing any more. */
  epoch: number;
  mood: Mood;
  /** True while this player goes on without the other, whose seat the computer has. */
  alone: boolean;
  /** The state being loaded now, or 0. */
  loading: number;
  /** The first tick that `orders` is for, and the commands of each tick from there. */
  from: number;
  orders: (readonly Order[])[];
  /** The last tick of the other player for which all has arrived. */
  have: number;
  /** The fewest ticks by which the other player's commands came early of late. Below 1, play had to wait, or nearly. */
  spare: number;
  /** The last check: its tick and the hash of the game there. */
  check: readonly [number, string];
  /** The tick that this player's game has reached. */
  at: number;
}

export const writePacket = (p: Packet): string =>
  JSON.stringify([p.epoch, MOODS.indexOf(p.mood), Number(p.alone), p.loading, p.from, p.orders, p.have, p.spare, p.check, p.at]);

/** The most ticks that one packet may hold. */
export const MOST_TICKS = 240;

export function readPacket(given: unknown): Packet | undefined {
  if (!Array.isArray(given) || given.length !== 10) return undefined;
  const [epoch, mood, alone, loading, from, orders, have, spare, check, at] = given as unknown[];
  if (![epoch, mood, loading, from, have, spare, at].every(isWhole) || MOODS[mood as number] === undefined) return undefined;
  if (!Array.isArray(orders) || orders.length > MOST_TICKS || !orders.every((o) => Array.isArray(o) && o.length < 32 && o.every(isOrder))) return undefined;
  if (!Array.isArray(check) || !isWhole(check[0]) || typeof check[1] !== 'string') return undefined;
  return {
    epoch: epoch as number, mood: MOODS[mood as number]!, alone: alone === 1, loading: loading as number, from: from as number,
    orders: orders as Order[][], have: have as number, spare: spare as number, check: [check[0], check[1]], at: at as number,
  };
}
