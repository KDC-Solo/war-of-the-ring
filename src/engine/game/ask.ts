// The rules run as generators. Whenever a player must decide, or dice must be rolled, they stop and
// ask. A computer player, a person at the table or a test can then give the answer.

import type { Side } from './board';
import { DIE, type Face, type Game, random, roll } from './state';

export type Why =
  | 'declare' | 'guide' | 'enter_mordor' | 'hunt_dice' | 'action' | 'discard'
  | 'guide_ability' | 'hunt_casualty' | 'revealed_at' | 'separated_to'
  | 'into_siege' | 'white_rider' | 'casualty' | 'press_on' | 'retreat' | 'advance'
  // Combat cards
  | 'combat_card' | 'sorcerer' | 'silence' | 'forfeit' | 'sacrifice' | 'hero' | 'slay' | 'heroic_death'
  // Event cards
  | 'use_table_card' | 'hunt_card' | 'strip_card' | 'table_card' | 'draw_from' | 'guide_draw'
  | 'card_region' | 'card_unit' | 'card_army' | 'card_nation' | 'card_companions' | 'card_nazgul' | 'card_die' | 'card_option' | 'next_card' | 'lose_card';

export type BlindWhy = 'tile' | 'companion' | 'card';
export type DiceWhy = 'battle' | 'reroll' | 'combat_card' | 'hunt' | 'hunt_reroll' | 'tile' | 'event';
export type Ask =
  /** One of the options, or (for armies and actions) anything else the rules allow. */
  | { type: 'pick'; side: Side; why: Why; options: readonly unknown[]; about?: unknown }
  /** Combat or Hunt dice: the answer is the numbers rolled. */
  | { type: 'dice'; side: Side; count: number; why: DiceWhy }
  | { type: 'action_dice'; side: Side; count: number }
  /** Something drawn at random: the answer is one of these. */
  | { type: 'blind'; why: BlindWhy; from: readonly number[] };

// The answer's type depends on the question, which TypeScript cannot follow through a yield.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rules<T = void> = Generator<Ask, T, any>;

export function* pick<T>(side: Side, why: Why, options: readonly T[], about?: unknown): Rules<T> {
  return options.length === 1 ? options[0]! : yield { type: 'pick', side, why, options, about };
}
/** Like `pick`, for a list that may be empty. */
export function* pickAny<T>(side: Side, why: Why, options: readonly T[], about?: unknown): Rules<T | undefined> {
  return options.length ? yield* pick(side, why, options, about) : undefined;
}
export function* rollDice(side: Side, count: number, why: DiceWhy): Rules<number[]> {
  return count > 0 ? yield { type: 'dice', side, count, why } : [];
}
export function* blind(why: BlindWhy, from: readonly number[]): Rules<number> {
  return yield { type: 'blind', why, from };
}

/** Rolls and draws, answered with the game's own random numbers. */
export function chance(g: Game, q: Exclude<Ask, { type: 'pick' }>): number[] | Face[] | number {
  if (q.type === 'dice') return Array.from({ length: q.count }, () => roll(g));
  if (q.type === 'action_dice') return Array.from({ length: q.count }, () => DIE[q.side][roll(g) - 1]!);
  return q.from[Math.floor(random(g) * q.from.length)]!;
}

export type Pick = Extract<Ask, { type: 'pick' }>;
/** Run rules to the end, with `decide` answering for both players. */
export function run<T>(g: Game, rules: Rules<T>, decide: (q: Pick, g: Game) => unknown): T {
  let s = rules.next();
  while (!s.done) s = rules.next(s.value.type === 'pick' ? decide(s.value, g) : chance(g, s.value));
  return s.value;
}
