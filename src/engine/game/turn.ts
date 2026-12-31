// The six phases of a turn (rulebook pages 18-21) and the end of the game (page 44).

import { pick, type Rules } from './ask';
import { FP, NAT, SH, other, type Side } from './board';
import { choiceProblem, choices, take, type Choice } from './actions';
import { drawCards } from './hand';
import { canEnterMordor, declare, enterMordor, freeHaven, guideOptions, journeys } from './hunt';
import { ARAGORN, GANDALF_WHITE, MOUTH, SARUMAN, WITCH_KING, companions, corrupt, victoryPoints, win, type Face, type Game } from './state';

export const pool = (g: Game, side: Side): number =>
  side === FP ? 4 + (g.chr[ARAGORN]! >= 0 ? 1 : 0) + (g.chr[GANDALF_WHITE]! >= 0 ? 1 : 0)
    : 7 + [SARUMAN, WITCH_KING, MOUTH].filter((i) => g.chr[i]! >= 0).length;

/** How many dice the Shadow may set aside to hunt. */
export function huntRange(g: Game, retrieved: boolean): number[] {
  const min = retrieved ? 1 : 0, max = Math.max(1, companions(g).length);
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

export function* turn(g: Game): Rules {
  g.turn++;
  // 1. Recover the dice and draw cards.
  const retrieved = g.huntFp > 0;
  g.huntFp = 0; g.huntSh = 0; g.dice = [[], []]; g.ringUsed = [false, false]; g.messengerUsed = false; g.strove = false;
  const count: [number, number] = [pool(g, FP), pool(g, SH)];
  for (const side of [FP, SH] as const) yield* drawCards(g, side, 0, 1);

  // 2. The Fellowship: declare, change the Guide, enter Mordor.
  if (g.mordor < 0) {
    // Declaring on the spot matters only in a haven, to heal or to wake its nation.
    const useful = g.progress > 0 || (freeHaven(g, g.region) && (g.corruption > 0 || !g.act[NAT[g.region]!]));
    if (g.hidden && useful) {
      const at = yield* pick(FP, 'declare', [-1, ...journeys(g, true).map((j) => j.to)]);
      if (at >= 0) yield* declare(g, at);
    }
    if (canEnterMordor(g) && (yield* pick(FP, 'enter_mordor', [true, false]))) enterMordor(g);
  }
  if (companions(g).length) g.guide = yield* pick(FP, 'guide', guideOptions(g));

  // 3 and 4. The Hunt, then the dice. Every Eye joins the Hunt.
  g.huntSh = yield* pick(SH, 'hunt_dice', huntRange(g, retrieved));
  g.dice[FP] = [...((yield { type: 'action_dice', side: FP, count: count[FP] }) as Face[])];
  const rolled = (yield { type: 'action_dice', side: SH, count: count[SH] - g.huntSh }) as Face[];
  g.dice[SH] = rolled.filter((f) => f !== 'eye');
  g.huntSh += rolled.length - g.dice[SH].length;

  // 5. Actions, one at a time, the Free Peoples first.
  let side: Side = FP;
  while (g.winner < 0 && g.dice[FP].length + g.dice[SH].length > 0) {
    if (g.dice[side].length > 0) {
      const c: Choice = yield* pick(side, 'action', choices(g, side));
      const wrong = choiceProblem(g, side, c);
      if (wrong) throw new Error(wrong);
      if (!(yield* take(g, side, c))) continue;
    }
    side = other(side);
  }
  if (g.winner < 0 && g.mordor >= 0 && !g.strove) corrupt(g, 1);

  // 6. Has either side conquered enough?
  if (g.winner < 0 && victoryPoints(g, SH) >= 10) win(g, SH, 'shadow_conquest');
  if (g.winner < 0 && victoryPoints(g, FP) >= 4) win(g, FP, 'free_conquest');
}

export function* play(g: Game, maxTurns = 60): Rules { while (g.winner < 0 && g.turn < maxTurns) yield* turn(g); }
