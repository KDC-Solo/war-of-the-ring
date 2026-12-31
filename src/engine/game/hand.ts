// Drawing Event cards, and using the ones on the table.

import { pick, type Rules } from './ask';
import type { Side } from './board';
import { offTable, onTable, type Game } from './state';

export const HAND = 6;
/** Draw one card from each pile named. Every card is drawn before any is discarded. */
export function* drawCards(g: Game, side: Side, ...piles: (0 | 1)[]): Rules {
  const hand = g.hands[side];
  for (const p of piles) { const card = g.piles[side][p].pop(); if (card !== undefined) hand.push(card); }
  while (hand.length > HAND) hand.splice(hand.indexOf(yield* pick(side, 'discard', hand.slice())), 1);
}

/** Offer to use up a card on the table. Answers whether it was used. */
export function* useTable(g: Game, side: Side, card: number): Rules<boolean> {
  if (!onTable(g, side, card) || !(yield* pick(side, 'use_table_card', [true, false], card))) return false;
  offTable(g, side, card);
  return true;
}
