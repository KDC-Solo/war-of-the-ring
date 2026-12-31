// Battles, sieges and sorties (rulebook pages 28-32).

import { pick, rollDice, type Rules } from './ask';
import { ADJ, CITY, FORT, FP, N, NATS, RN, SAURON, SET, STRONGHOLD, other, type Side } from './board';
import {
  CHARACTERS, GANDALF_WHITE, GONE, WITCH_KING, advance, armyAt, arrive, atWar, besieged, copyStack, emptyStack, isFree, leadership, moveStack,
  settle, stackLeaders, stackUnits, strength, trim, unitsAt, type Game, type Stack,
} from './state';

export interface Battle {
  attacker: Side; from: number; to: number;
  /** The attackers still standing. The defenders are always everyone in the region. */
  army: Stack;
  kind: 'field' | 'siege' | 'sortie';
  round: number;
}
export const defenders = (g: Game, b: Battle): Stack => armyAt(g, other(b.attacker), b.to);

/** One way to take a loss: a Regular dies, an Elite becomes a Regular, or an Elite dies (two hits). */
export interface Loss { nation: number; how: 'regular' | 'reduce' | 'elite' }

export function lossOptions(s: Stack, hits: number): Loss[] {
  const l: Loss[] = [];
  for (let n = 0; n < N; n++) {
    if (s.reg[n]! > 0) l.push({ nation: n, how: 'regular' });
    if (s.eli[n]! > 0) { l.push({ nation: n, how: 'reduce' }); if (hits >= 2) l.push({ nation: n, how: 'elite' }); }
  }
  return l;
}

/** Take one loss from the board (and from `army`, if given). Shadow figures return to the reinforcements. */
export function takeLoss(g: Game, r: number, loss: Loss, army?: Stack): void {
  const n = loss.nation, i = n * RN + r, free = n < 5;
  if (loss.how === 'regular') {
    g.reg[i]!--; (free ? g.deadR : g.resR)[n]!++; if (army) army.reg[n]!--;
    return;
  }
  g.eli[i]!--; if (army) army.eli[n]!--;
  if (loss.how === 'reduce') {
    // The Regular comes from earlier casualties if there are any, otherwise from the reinforcements.
    const from = free && g.deadR[n]! > 0 ? g.deadR : g.resR;
    if (from[n]! > 0) { from[n]!--; g.reg[i]!++; if (army) army.reg[n]!++; }
  }
  (free ? g.deadE : g.resE)[n]!++;
}

/** Leaders and characters die with the last unit of their army. */
export function loseLeaders(g: Game, side: Side, r: number, s: Stack): void {
  for (const n of NATS[side]) { g.ldr[n * RN + r]! -= s.ldr[n]!; (n === SAURON ? g.resL : g.deadL)[n]! += s.ldr[n]!; s.ldr[n] = 0; }
  for (const i of s.chars) g.chr[i] = GONE;
  s.chars = [];
}

function* casualties(g: Game, side: Side, r: number, hits: number, army?: Stack): Rules {
  let left = hits;
  while (left > 0) {
    const options = lossOptions(army ?? armyAt(g, side, r), left);
    if (!options.length) break;
    const loss = yield* pick(side, 'casualty', options, { region: r, hits: left });
    takeLoss(g, r, loss, army);
    left -= loss.how === 'elite' ? 2 : 1;
  }
}

function* fight(side: Side, dice: number, lead: number, target: number): Rules<number> {
  const count = Math.min(5, dice);
  let hits = (yield* rollDice(side, count, 'battle')).filter((d) => d >= target).length;
  hits += (yield* rollDice(side, Math.min(5, lead, count - hits), 'reroll')).filter((d) => d >= target).length;
  return hits;
}

/** Why this attack is against the rules, or null if it is fine. */
export function attackProblem(g: Game, side: Side, from: number, to: number, army: Stack): string | null {
  const all = armyAt(g, side, from);
  const rest = emptyStack();
  for (let n = 0; n < N; n++) {
    rest.reg[n] = all.reg[n]! - army.reg[n]!; rest.eli[n] = all.eli[n]! - army.eli[n]!; rest.ldr[n] = all.ldr[n]! - army.ldr[n]!;
    if (Math.min(rest.reg[n]!, rest.eli[n]!, rest.ldr[n]!, army.reg[n]!, army.eli[n]!, army.ldr[n]!) < 0) return 'Those figures are not there.';
    if (!atWar(g, n) && (army.reg[n]! + army.eli[n]! > 0 || (n !== SAURON && army.ldr[n]! > 0))) return 'A nation that is not At War cannot attack.';
  }
  if (army.chars.some((i) => !all.chars.includes(i))) return 'That character is not there.';
  if (stackUnits(army) === 0) return 'An attack needs at least one unit.';
  if (stackUnits(rest) === 0 && (stackLeaders(rest) > 0 || army.chars.length < all.chars.length)) return 'A rearguard needs at least one unit.';
  if (from === to) return g.siege[from] ? null : 'There is no siege here.';
  if (besieged(g, side, from)) return 'An army under siege can only attack the army around it.';
  if (!ADJ[from]!.includes(to)) return 'That region is not next to this one.';
  if (besieged(g, other(side), to)) return 'Only the army around the Stronghold can attack it.';
  return unitsAt(g, other(side), to) > 0 ? null : 'There is no enemy army there.';
}

/** Where a beaten army may go. */
export const retreats = (g: Game, side: Side, r: number): number[] => ADJ[r]!.filter((x) => isFree(g, side, x));

function retreat(g: Game, side: Side, from: number, to: number): void {
  const s = armyAt(g, side, from);
  s.chars = s.chars.filter((i) => CHARACTERS[i]!.level > 0);
  moveStack(g, s, from, to);
  trim(g, side, to, 10);
  arrive(g, side, to);
  settle(g, from);
}

/** Ways to move into a region just won: everyone, nobody, or leave part behind. */
export function advanceOptions(army: Stack, leaveOne: boolean): Stack[] {
  const all = copyStack(army);
  const none = emptyStack();
  if (!leaveOne || stackUnits(army) < 2) return [all, none];
  const most = copyStack(army);
  const n = most.reg.findIndex((x) => x > 0);
  if (n >= 0) most.reg[n]!--; else most.eli[most.eli.findIndex((x) => x > 0)]!--;
  return [all, most, none];
}

/** Fight a whole battle. The attack must already be legal. */
export function* battle(g: Game, attacker: Side, from: number, to: number, attacking: Stack): Rules<Battle> {
  const defender = other(attacker);
  const b: Battle = {
    attacker, from, to, army: copyStack(attacking), round: 0,
    kind: from !== to ? 'field' : g.ctrl[from] === attacker ? 'sortie' : 'siege',
  };
  const inStronghold = b.kind === 'field' && SET[to] === STRONGHOLD && g.ctrl[to] === defender;

  const start = defenders(g, b);
  for (const n of NATS[defender]) if (start.reg[n]! + start.eli[n]! > 0) { g.act[n] = 1; advance(g, n); }

  // Gandalf the White can give up his Leadership to cancel that of the Nazgûl.
  let noNazgul = false;
  const free = attacker === FP ? b.army : start, dark = attacker === FP ? start : b.army;
  if (free.chars.includes(GANDALF_WHITE) && (dark.ldr[SAURON]! > 0 || dark.chars.includes(WITCH_KING))) noNazgul = yield* pick(FP, 'white_rider', [true, false], b);

  let open = false; // the region has been left to the attacker
  for (;;) {
    b.round++;
    if (inStronghold && (yield* pick(defender, 'into_siege', [true, false], b))) { open = true; break; }

    const facing = defenders(g, b);
    const need = b.kind === 'siege' || (b.round === 1 && b.kind === 'field' && (SET[to] === CITY || FORT[to])) ? 6 : 5;
    const scored = yield* fight(attacker, strength(b.army), leadership(g, b.army, noNazgul, noNazgul), need);
    const suffered = yield* fight(defender, strength(facing), leadership(g, facing, noNazgul, noNazgul), 5);
    yield* casualties(g, attacker, from, suffered, b.army);
    yield* casualties(g, defender, to, scored);

    const beaten = stackUnits(b.army) === 0;
    const left = defenders(g, b);
    if (beaten) loseLeaders(g, attacker, from, b.army);
    if (stackUnits(left) === 0) { loseLeaders(g, defender, to, left); open = !beaten; break; }
    if (beaten) break;

    if (b.kind === 'siege') {
      const elites: (Loss | null)[] = [null];
      for (const n of NATS[attacker]) if (b.army.eli[n]! > 0) elites.push({ nation: n, how: 'reduce' });
      const price = yield* pick(attacker, 'press_on', elites, b);
      if (!price) break;
      takeLoss(g, from, price, b.army);
      if (stackUnits(b.army) === 0) { loseLeaders(g, attacker, from, b.army); break; }
      continue;
    }
    if (!(yield* pick(attacker, 'press_on', [true, false], b))) break;
    const away = yield* pick(defender, 'retreat', [-1, ...retreats(g, defender, to)], b);
    if (away >= 0) { retreat(g, defender, to, away); open = true; break; }
  }

  // Free Peoples Leaders or an empty siege line may be left over at either end.
  settle(g, to);
  if (from !== to) settle(g, from);
  if (open && b.kind === 'field' && stackUnits(b.army) > 0) {
    const going = yield* pick(attacker, 'advance', advanceOptions(b.army, true), b);
    if (stackUnits(going) > 0) {
      moveStack(g, going, from, to);
      trim(g, attacker, to, 10);
      settle(g, from);
      arrive(g, attacker, to);
    }
  }
  return b;
}
