// Everything a player can do with an Action die (rulebook pages 18-28, 34-39 and the character cards).

import { pick, pickAny, type Rules } from './ask';
import { attacks, canFly, march, marchProblem, marches, type Attack, type March } from './army';
import { attackProblem, battle } from './battle';
import {
  ADJ, DWARVES, ELVES, FANGORN, FP, GONDOR, ISENGARD, MINAS_TIRITH, NAT, NATS, ORTHANC, RN, SAURON, SET, SETTLEMENTS, SH, STRONGHOLD, other, type Side,
} from './board';
import { CARDS, DENETHORS_FOLLY, PALANTIR, POWER_TOO_GREAT, THREATS, TOM_BOMBADIL, pileOf } from './cardlist';
import { cardProblem, nazgulPlans, playCard } from './cards';
import { drawCards } from './hand';
import { groupLevel, moveFellowship, newGuide, placeCompanions, reach, separateReach } from './hunt';
import {
  ARAGORN, BOROMIR, CHARACTERS, DIE, GANDALF, GANDALF_WHITE, GIMLI, GONE, IN_FELLOWSHIP, LEGOLAS, MOUTH, SARUMAN, STRIDER, WAITING, WITCH_KING,
  activate, advance, atWar, canAdvance, canCrownAragorn, companions, isFree, isLed, offTable, onTable, tidyTable, unconquered, unitsAt,
  type Face, type Game,
} from './state';

export type Figure = 'regular' | 'elite' | 'leader';
export interface Recruit { figure: Figure; nation: number; region: number }

export type Act =
  | { a: 'skip' }
  | { a: 'walk' } | { a: 'hide' }
  | { a: 'separate'; chars: number[]; to: number }
  | { a: 'companions'; groups: { chars: number[]; to: number }[] }
  | { a: 'minions'; nazgul: { from: number; to: number; count: number }[]; witchKing?: number; mouth?: number }
  | { a: 'march'; moves: March[] }
  | Attack
  | { a: 'diplomacy'; nation: number }
  | { a: 'recruit'; list: Recruit[] }
  | { a: 'minion'; who: number; region: number }
  | { a: 'voice'; elites: boolean }
  | { a: 'draw'; pile: 0 | 1 }
  | { a: 'card'; card: number }
  /** Pay to remove one of the other side's cards from the table. `ring`: with an Elven Ring. */
  | { a: 'dispel'; card: number; ring?: boolean }
  | { a: 'gandalf'; region: number } | { a: 'aragorn' }
  /** Gimli, Legolas or Boromir rouses their people with any die. */
  | { a: 'envoy'; who: number };

/** What to do next: pass, use an Elven Ring to turn a die, or use a die. */
export type Choice = { do: 'pass' } | { do: 'ring'; die: Face; to: Face } | { do: 'die'; die: Face; act: Act };

// ---- which die allows what -------------------------------------------------------------------------
const NEEDS: Record<Exclude<Act['a'], 'card' | 'dispel'>, readonly Face[] | 'any' | 'will'> = {
  skip: 'any', envoy: 'any', gandalf: 'will', aragorn: 'will',
  walk: ['character'], hide: ['character'], separate: ['character'], companions: ['character'], minions: ['character'],
  march: ['army', 'character'], attack: ['army', 'character'],
  diplomacy: ['muster'], recruit: ['muster'], minion: ['muster'], voice: ['muster'],
  draw: ['event'],
};
/** What a die can count as. */
const COUNTS_AS: Record<Face, readonly Face[]> = {
  character: ['character'], army: ['army'], muster: ['muster'], event: ['event'], muster_army: ['muster', 'army'],
  will: ['character', 'army', 'muster', 'event'], eye: [],
};
const kingInMinasTirith = (g: Game) => [GANDALF, GANDALF_WHITE, ARAGORN].some((i) => g.chr[i] === MINAS_TIRITH);
const messengerReady = (g: Game, side: Side) => side === SH && g.chr[MOUTH]! >= 0 && !g.messengerUsed;

/** The result a die is used as for an action, 'any' if that does not matter, or null if it cannot be used. */
export function usedAs(g: Game, side: Side, die: Face, act: Act): Face | 'any' | 'messenger' | null {
  if (die === 'eye') return null;
  // A card needs an Event die or one of its own type. An Event die is never worse, so it comes first.
  if (act.a === 'card') return (['event', CARDS[side][act.card]!.type] as const).find((f) => COUNTS_AS[die].includes(f)) ?? null;
  if (act.a === 'dispel') return side === SH || act.ring || die === 'will' || act.card !== PALANTIR && kingInMinasTirith(g) ? 'any' : null;
  const need = NEEDS[act.a];
  if (need === 'any' || (act.a === 'hide' && g.guide === STRIDER)) return 'any';
  if (need === 'will') return die === 'will' ? 'will' : null;
  for (const f of need) {
    if (!COUNTS_AS[die].includes(f)) continue;
    // A Character die moves one army, which must have a Leader or character.
    if (f === 'character' && act.a === 'march' && (act.moves.length !== 1 || !isLed(g, act.moves[0]!.army))) continue;
    if (f === 'character' && act.a === 'attack' && !isLed(g, act.army)) continue;
    return f;
  }
  return (act.a === 'march' || act.a === 'attack') && COUNTS_AS[die].includes('muster') && messengerReady(g, side) ? 'messenger' : null;
}
export const diceFor = (g: Game, side: Side, act: Act): Face[] => [...new Set(g.dice[side])].filter((d) => usedAs(g, side, d, act) !== null);

// ---- is it allowed? ---------------------------------------------------------------------------------
function recruitProblem(g: Game, side: Side, list: readonly Recruit[]): string | null {
  if (!list.length || list.length > 2) return 'Bring in one Elite, or up to two others.';
  if (list.some((x) => x.figure === 'elite') && list.length > 1) return 'An Elite comes alone.';
  if (list.length === 2 && list[0]!.region === list[1]!.region) return 'The two figures must go to different places.';
  for (const { figure, nation: n, region: r } of list) {
    if (!NATS[side].includes(n)) return 'That is not your nation.';
    if (!atWar(g, n)) return 'That nation is not At War.';
    if (!SET[r] || NAT[r] !== n || g.ctrl[r] !== side || g.siege[r] || !isFree(g, side, r)) return 'Figures come in at a free settlement of their own nation.';
    const stock = (figure === 'regular' ? g.resR : figure === 'elite' ? g.resE : g.resL)[n]!;
    if (stock < list.filter((x) => x.figure === figure && x.nation === n).length) return 'There are none left to bring in.';
    if (figure === 'leader') {
      if (side === FP && unitsAt(g, side, r) === 0) return 'A Leader needs an army.';
      if (n === SAURON && SET[r] !== STRONGHOLD) return 'Nazgûl come in at a Stronghold of Sauron.';
      if (n === 5 || n === 7) return 'That nation has no Leaders.';
    } else if (unitsAt(g, side, r) >= 10) return 'A region holds ten units at most.';
  }
  return null;
}

export function mouthReach(g: Game): number[] {
  const from = g.chr[MOUTH]!;
  if (g.siege[from] && g.ctrl[from] === SH) return [from];
  const seen = new Set([from]); let edge = [from];
  for (let s = 0; s < 3; s++) {
    const next: number[] = [];
    // A Stronghold of the Free Peoples cannot be entered at all, so it cannot be crossed either.
    for (const x of edge) for (const y of ADJ[x]!) if (!seen.has(y) && !(g.siege[y] && g.ctrl[y] === SH) && canFly(g, y)) { seen.add(y); next.push(y); }
    edge = next;
  }
  return [...seen];
}

export const minionRegions = (g: Game, who: number): number[] => {
  if (g.chr[who] !== WAITING) return [];
  const regions = [...Array(RN).keys()];
  if (who === SARUMAN) return atWar(g, ISENGARD) && unconquered(g, ORTHANC) ? [ORTHANC] : [];
  if (who === WITCH_KING) return atWar(g, SAURON) && NATS[FP].some((n) => atWar(g, n)) ? regions.filter((r) => g.reg[SAURON * RN + r]! + g.eli[SAURON * RN + r]! > 0) : [];
  if (who === MOUTH) return g.mordor >= 0 || NATS[FP].every((n) => atWar(g, n)) ? SETTLEMENTS[SAURON]!.filter((r) => SET[r] === STRONGHOLD && unconquered(g, r)) : [];
  return [];
};
export function gandalfRegions(g: Game): number[] {
  if (!g.minionEver || g.chr[GANDALF_WHITE] !== WAITING || g.chr[GANDALF] === IN_FELLOWSHIP) return [];
  if (g.chr[GANDALF]! >= 0) return [g.chr[GANDALF]!];
  return [FANGORN, ...SETTLEMENTS[ELVES]!.filter((r) => SET[r] === STRONGHOLD && unconquered(g, r))];
}
const ENVOYS: Record<number, number> = { [GIMLI]: DWARVES, [LEGOLAS]: ELVES, [BOROMIR]: GONDOR };
export function envoyNation(g: Game, who: number): number | null {
  const n = ENVOYS[who], r = g.chr[who]!;
  if (n === undefined || r < 0 || NAT[r] !== n || SET[r]! < 2 || !unconquered(g, r)) return null;
  return canAdvance(g, n) ? n : null;
}
export const voiceReady = (g: Game): boolean => g.chr[SARUMAN]! >= 0 && g.ctrl[ORTHANC] === SH && !g.siege[ORTHANC];
const voiceSettlements = (g: Game) => SETTLEMENTS[ISENGARD]!.filter((r) => isFree(g, SH, r) && unitsAt(g, SH, r) < 10);

/** Why an action is against the rules, or null if it is fine. The die is checked apart, by `usedAs`. */
export function problem(g: Game, side: Side, act: Act): string | null {
  const only = (s: Side) => (side === s ? null : 'The other side does that.');
  switch (act.a) {
    case 'skip': return null;
    case 'walk': return only(FP) ?? (g.hidden ? null : 'The Fellowship must be Hidden to move.');
    case 'hide': return only(FP) ?? (g.hidden ? 'The Fellowship is already Hidden.' : null);
    case 'separate':
      if (g.mordor >= 0) return 'No one can leave the Fellowship on the Mordor Track.';
      if (!act.chars.length || act.chars.some((i) => i > 6 || g.chr[i] !== IN_FELLOWSHIP)) return 'Only Companions in the Fellowship can leave it.';
      return only(FP) ?? (separateReach(g, act.chars).includes(act.to) ? null : 'That is too far.');
    case 'companions': {
      const moved = act.groups.flatMap((x) => x.chars);
      if (!moved.length || new Set(moved).size !== moved.length) return 'Move each Companion once.';
      for (const { chars, to } of act.groups) {
        const from = g.chr[chars[0]!]!;
        if (from < 0 || chars.some((i) => CHARACTERS[i]!.side !== FP || g.chr[i] !== from)) return 'A group must start together on the map.';
        if (!reach(g, from, groupLevel(chars)).includes(to)) return 'That is too far.';
      }
      return only(FP);
    }
    case 'minions': {
      const left = new Map<number, number>();
      for (const { from, to, count } of act.nazgul) {
        const l = (left.get(from) ?? g.ldr[SAURON * RN + from]!) - count;
        if (l < 0 || count < 1) return 'Those Nazgûl are not there.';
        if (!canFly(g, to)) return 'Nazgûl cannot enter that Stronghold.';
        left.set(from, l);
      }
      if (act.witchKing !== undefined && (g.chr[WITCH_KING]! < 0 || !canFly(g, act.witchKing))) return 'The Witch-king cannot go there.';
      if (act.mouth !== undefined && (g.chr[MOUTH]! < 0 || !mouthReach(g).includes(act.mouth))) return 'The Mouth of Sauron cannot go there.';
      if (!act.nazgul.length && act.witchKing === undefined && act.mouth === undefined) return 'Move someone.';
      return only(SH);
    }
    case 'march': return marchProblem(g, side, act.moves);
    case 'attack': return attackProblem(g, side, act.from, act.to, act.army);
    case 'diplomacy': return NATS[side].includes(act.nation) && canAdvance(g, act.nation)
      ? (side === FP && !g.act[act.nation] && onTable(g, SH, THREATS) ? 'Threats and Promises holds that nation back.' : null) : 'That nation cannot advance.';
    case 'recruit': return recruitProblem(g, side, act.list);
    case 'minion': return only(SH) ?? (minionRegions(g, act.who).includes(act.region) ? null : 'That character cannot come in there now.');
    case 'voice': {
      if (!voiceReady(g)) return 'Saruman must be in Orthanc, and not under siege.';
      if (!act.elites) return g.resR[ISENGARD]! > 0 && voiceSettlements(g).length ? only(SH) : 'No unit can come in.';
      return g.resE[ISENGARD]! >= 2 && g.reg[ISENGARD * RN + ORTHANC]! >= 2 ? only(SH) : 'That needs two Regulars in Orthanc and two spare Elites.';
    }
    case 'card': return g.hands[side].includes(act.card) ? cardProblem(g, side, act.card) : 'That card is not in your hand.';
    case 'dispel':
      if (!onTable(g, other(side), act.card)) return 'That card is not on the table.';
      if (side === SH) {
        if (act.card !== POWER_TOO_GREAT && act.card !== TOM_BOMBADIL) return 'That card cannot be removed.';
        return (['army', 'character'] as const).every((t) => g.hands[SH].some((c) => CARDS[SH][c]!.type === t)) ? null : 'That costs an Army card and a Character card.';
      }
      if (act.card !== PALANTIR && act.card !== DENETHORS_FOLLY) return 'That card cannot be removed.';
      return act.ring && (act.card !== PALANTIR || g.rings[FP] < 1 || g.ringUsed[FP]) ? 'You cannot use an Elven Ring now.' : null;
    case 'draw': return g.piles[side][act.pile].length ? null : 'That deck is empty.';
    case 'gandalf': return only(FP) ?? (gandalfRegions(g).includes(act.region) ? null : 'Gandalf the White cannot come in there now.');
    case 'aragorn': return only(FP) ?? (g.chr[STRIDER]! >= 0 && canCrownAragorn(g) ? null : 'Strider must be in Minas Tirith, Dol Amroth or Pelargir.');
    case 'envoy': return only(FP) ?? (envoyNation(g, act.who) !== null ? null : 'That Companion cannot rouse their people now.');
  }
}

export function choiceProblem(g: Game, side: Side, c: Choice): string | null {
  const mine = g.dice[side];
  if (c.do === 'pass') return mine.length < g.dice[other(side)].length ? null : 'You can pass only with fewer dice than your opponent.';
  if (!mine.includes(c.die)) return 'You do not have that die.';
  if (c.do === 'die') return problem(g, side, c.act) ?? (usedAs(g, side, c.die, c.act) ? null : 'That die cannot be used for this.');
  if (g.rings[side] < 1 || g.ringUsed[side]) return 'You cannot use an Elven Ring now.';
  if (c.to === c.die || !DIE[side].includes(c.to) || c.to === 'will') return 'The Ring cannot make that result.';
  return null;
}

// ---- doing it ------------------------------------------------------------------------------------------
export function* perform(g: Game, side: Side, act: Act): Rules {
  switch (act.a) {
    case 'card': return yield* playCard(g, side, act.card);
    case 'dispel':
      offTable(g, other(side), act.card);
      if (act.ring) { g.rings[FP]--; g.rings[SH]++; g.ringUsed[FP] = true; }
      if (side === SH) for (const t of ['army', 'character'] as const) {
        const c = yield* pick(SH, 'lose_card', g.hands[SH].filter((x) => CARDS[SH][x]!.type === t));
        g.hands[SH].splice(g.hands[SH].indexOf(c), 1);
      }
      return;
    case 'skip': return;
    case 'walk': return yield* moveFellowship(g);
    case 'hide': g.hidden = true; g.strove = true; return;
    case 'separate': placeCompanions(g, act.chars, act.to); return yield* newGuide(g);
    case 'companions': for (const x of act.groups) placeCompanions(g, x.chars, x.to); return;
    case 'minions':
      for (const m of act.nazgul) { g.ldr[SAURON * RN + m.from]! -= m.count; g.ldr[SAURON * RN + m.to]! += m.count; }
      if (act.witchKing !== undefined) g.chr[WITCH_KING] = act.witchKing;
      if (act.mouth !== undefined) g.chr[MOUTH] = act.mouth;
      return;
    case 'march': return march(g, side, act.moves);
    case 'attack': yield* battle(g, side, act.from, act.to, act.army); return;
    case 'diplomacy': return advance(g, act.nation);
    case 'recruit':
      for (const { figure, nation: n, region: r } of act.list) {
        const [stock, board] = figure === 'regular' ? [g.resR, g.reg] : figure === 'elite' ? [g.resE, g.eli] : [g.resL, g.ldr];
        stock[n]!--; board[n * RN + r]!++;
      }
      return;
    case 'minion':
      g.chr[act.who] = act.region; g.minionEver = true;
      if (act.who === WITCH_KING) for (const n of NATS[FP]) activate(g, n);
      return;
    case 'voice':
      if (act.elites) {
        const i = ISENGARD * RN + ORTHANC;
        g.reg[i]! -= 2; g.resR[ISENGARD]! += 2; g.eli[i]! += 2; g.resE[ISENGARD]! -= 2;
      } else for (const r of voiceSettlements(g)) if (g.resR[ISENGARD]! > 0) { g.resR[ISENGARD]!--; g.reg[ISENGARD * RN + r]!++; }
      return;
    case 'draw': return yield* drawCards(g, side, act.pile);
    case 'gandalf': g.chr[GANDALF] = GONE; return placeCompanions(g, [GANDALF_WHITE], act.region);
    case 'aragorn': { const r = g.chr[STRIDER]!; g.chr[STRIDER] = GONE; return placeCompanions(g, [ARAGORN], r); }
    case 'envoy': return advance(g, envoyNation(g, act.who)!, 'companion');
  }
}

// ---- a list of sensible actions ----------------------------------------------------------------------------
function recruits(g: Game, side: Side): Act[] {
  const one: Recruit[] = [], out: Act[] = [];
  for (const nation of NATS[side]) if (atWar(g, nation)) for (const region of SETTLEMENTS[nation]!) for (const figure of ['regular', 'elite', 'leader'] as const) {
    const x: Recruit = { figure, nation, region };
    if (recruitProblem(g, side, [x])) continue;
    if (figure === 'elite') out.push({ a: 'recruit', list: [x] }); else one.push(x);
  }
  for (let i = 0; i < one.length; i++) {
    let paired = false;
    for (let j = i + 1; j < one.length; j++) if (!recruitProblem(g, side, [one[i]!, one[j]!])) { out.push({ a: 'recruit', list: [one[i]!, one[j]!] }); paired = true; }
    if (!paired) out.push({ a: 'recruit', list: [one[i]!] });
  }
  return out;
}

/** Actions open to a side, whatever its dice. Armies come one march at a time; `march` can pair them up. */
export function acts(g: Game, side: Side): Act[] {
  const out: Act[] = [];
  const add = (a: Act) => { if (!problem(g, side, a)) out.push(a); };
  for (const m of marches(g, side)) out.push({ a: 'march', moves: [m] });
  out.push(...attacks(g, side), ...recruits(g, side));
  for (const nation of NATS[side]) add({ a: 'diplomacy', nation });
  add({ a: 'draw', pile: 0 }); add({ a: 'draw', pile: 1 });
  for (const card of g.hands[side]) add({ a: 'card', card });
  for (const card of g.table[other(side)]) { add({ a: 'dispel', card }); if (side === FP) add({ a: 'dispel', card, ring: true }); }
  if (side === FP) {
    add({ a: 'walk' }); add({ a: 'hide' }); add({ a: 'aragorn' });
    for (const region of gandalfRegions(g)) add({ a: 'gandalf', region });
    for (const who of [GIMLI, LEGOLAS, BOROMIR]) add({ a: 'envoy', who });
    if (g.mordor < 0) for (const i of companions(g)) for (const to of separateReach(g, [i])) out.push({ a: 'separate', chars: [i], to });
    for (let i = 0; i < CHARACTERS.length; i++) if (g.chr[i]! >= 0 && CHARACTERS[i]!.side === FP) {
      for (const to of reach(g, g.chr[i]!, groupLevel([i]))) if (to !== g.chr[i]) out.push({ a: 'companions', groups: [{ chars: [i], to }] });
    }
  } else {
    for (const who of [SARUMAN, WITCH_KING, MOUTH]) for (const region of minionRegions(g, who)) out.push({ a: 'minion', who, region });
    add({ a: 'voice', elites: false }); add({ a: 'voice', elites: true });
    for (const p of nazgulPlans(g)) add({ a: 'minions', ...p, ...(g.chr[MOUTH]! >= 0 && p.goal !== g.chr[MOUTH] && mouthReach(g).includes(p.goal) ? { mouth: p.goal } : {}) });
  }
  return out;
}

/** Every choice open to a side now: passing, the Elven Rings, and each action with each die that fits. */
export function choices(g: Game, side: Side): Choice[] {
  const out: Choice[] = [], mine = [...new Set(g.dice[side])];
  if (!choiceProblem(g, side, { do: 'pass' })) out.push({ do: 'pass' });
  if (g.rings[side] > 0 && !g.ringUsed[side]) for (const die of mine) for (const to of new Set(DIE[side])) {
    const c: Choice = { do: 'ring', die, to };
    if (!choiceProblem(g, side, c)) out.push(c);
  }
  for (const act of [...acts(g, side), { a: 'skip' } as const]) for (const die of mine) if (usedAs(g, side, die, act)) out.push({ do: 'die', die, act });
  return out;
}

/** Take a choice. Answers false if it did not use up the player's turn to act (an Elven Ring). */
export function* take(g: Game, side: Side, c: Choice): Rules<boolean> {
  if (c.do === 'pass') return true;
  const mine = g.dice[side];
  mine.splice(mine.indexOf(c.die), 1);
  if (c.do === 'ring') {
    g.rings[side]--; g.ringUsed[side] = true;
    if (side === FP) g.rings[SH]++;
    if (c.to === 'eye') g.huntSh++; else mine.push(c.to);
    return false;
  }
  const as = usedAs(g, side, c.die, c.act);
  if (as === 'messenger') g.messengerUsed = true;
  const palantir = side === SH && onTable(g, SH, PALANTIR);
  yield* perform(g, side, c.act);
  if (c.act.a === 'card' && as === 'event' && g.winner < 0) {
    if (side === FP && g.guide === GANDALF && (yield* pick(FP, 'guide_draw', [true, false], c.act.card))) yield* drawCards(g, FP, pileOf(c.act.card));
    if (palantir) { const pile = yield* pickAny(SH, 'draw_from', ([0, 1] as const).filter((x) => g.piles[SH][x].length)); if (pile !== undefined) yield* drawCards(g, SH, pile); }
  }
  tidyTable(g);
  return true;
}
