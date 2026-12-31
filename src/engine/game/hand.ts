// Drawing Event cards, and using the ones on the table.

import { pick, type Rules } from './ask';
import type { Side } from './board';
import { offTable, onTable, type Game } from './state';

export const HAND = 6;
export function* drawCard(g: Game, side: Side, pile: 0 | 1): Rules {
  const card = g.piles[side][pile].pop();
  if (card === undefined) return;
  const hand = g.hands[side];
  hand.push(card);
  while (hand.length > HAND) hand.splice(hand.indexOf(yield* pick(side, 'discard', hand.slice())), 1);
}

/** Offer to use up a card on the table. Answers whether it was used. */
export function* useTable(g: Game, side: Side, card: number): Rules<boolean> {
  if (!onTable(g, side, card) || !(yield* pick(side, 'use_table_card', [true, false], card))) return false;
  offTable(g, side, card);
  return true;
}
