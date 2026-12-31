// Moving armies: what is allowed, and a list of sensible moves and attacks.

import { attackProblem } from './battle';
import { ADJ, FP, N, NAT, RN, SAURON, SH, other, type Side } from './board';
import {
  CHARACTERS, armyAt, arrive, atWar, besieged, canEnter, copyStack, moveStack, settle, stackLeaders, stackUnits, strongholdOf, strongholdUnderSiegeBy,
  trim, unitsAt, type Game, type Stack,
} from './state';

export interface March { from: number; to: number; army: Stack }

/** Why these moves are against the rules, or null. Up to `most` armies move, one region each. */
export function marchProblem(g: Game, side: Side, moves: readonly March[], most = 2): string | null {
  if (moves.length < 1 || moves.length > most) return 'That is not the right number of armies.';
  const change = new Map<number, number>();
  const left = new Map<number, Stack>();
  for (const { from, to, army } of moves) {
    if (besieged(g, side, from)) return 'An army under siege cannot leave.';
    if (!ADJ[from]!.includes(to)) return 'That region is not next to this one.';
    if (!canEnter(g, side, to)) return 'Enemy units are in the way.';
    if (stackUnits(army) === 0) return 'An army needs at least one unit.';
    const l = left.get(from) ?? armyAt(g, side, from);
    left.set(from, l);
    for (let n = 0; n < N; n++) {
      l.reg[n]! -= army.reg[n]!; l.eli[n]! -= army.eli[n]!; l.ldr[n]! -= army.ldr[n]!;
      if (Math.min(l.reg[n]!, l.eli[n]!, l.ldr[n]!, army.reg[n]!, army.eli[n]!, army.ldr[n]!) < 0) return 'Those figures are not there.';
      const peaceful = !atWar(g, n) && army.reg[n]! + army.eli[n]! + (n === SAURON ? 0 : army.ldr[n]!) > 0;
      if (peaceful && NAT[to]! >= 0 && NAT[to] !== n) return 'A nation that is not At War cannot cross another nation’s border.';
    }
    for (const i of army.chars) {
      const k = l.chars.indexOf(i);
      if (k < 0) return 'That character is not there.';
      if (CHARACTERS[i]!.level === 0) return `${CHARACTERS[i]!.name} cannot move.`;
      l.chars.splice(k, 1);
    }
    const u = stackUnits(army);
    change.set(from, (change.get(from) ?? 0) - u); change.set(to, (change.get(to) ?? 0) + u);
  }
  for (const [r, l] of left) if (side === FP && stackUnits(l) === 0 && stackLeaders(l) > 0 && !(moves.some((m) => m.to === r))) return 'Leaders cannot stay behind without units.';
  for (const m of moves) if (unitsAt(g, side, m.to) + change.get(m.to)! > 10) return 'A region holds ten units at most.';
  return null;
}

export function march(g: Game, side: Side, moves: readonly March[]): void {
  for (const m of moves) moveStack(g, m.army, m.from, m.to);
  for (const m of moves) { settle(g, m.from); trim(g, side, m.to, 10); arrive(g, side, m.to); }
}

/** Why this part of an army cannot leave for a place further on, or null. `path`: the regions it passes, the goal last.
 *  `battle`: it does not walk in, it fights its way in. */
export function groupProblem(g: Game, side: Side, from: number, army: Stack, path: readonly number[], battle = false): string | null {
  const all = armyAt(g, side, from), to = path[path.length - 1]!;
  let left = 0, leaders = 0;
  if (stackUnits(army) === 0) return 'An army needs at least one unit.';
  for (let n = 0; n < N; n++) {
    const reg = all.reg[n]! - army.reg[n]!, eli = all.eli[n]! - army.eli[n]!, ldr = all.ldr[n]! - army.ldr[n]!;
    if (Math.min(reg, eli, ldr, army.reg[n]!, army.eli[n]!, army.ldr[n]!) < 0) return 'Those figures are not there.';
    left += reg + eli; if (n !== SAURON) leaders += ldr;
    if (!atWar(g, n) && army.reg[n]! + army.eli[n]! + (n === SAURON ? 0 : army.ldr[n]!) > 0 && path.some((r) => NAT[r]! >= 0 && NAT[r] !== n)) return 'A nation that is not At War cannot cross another nation’s border.';
  }
  for (const i of army.chars) { if (!all.chars.includes(i)) return 'That character is not there.'; if (CHARACTERS[i]!.level === 0) return `${CHARACTERS[i]!.name} cannot move.`; }
  if (side === FP && left === 0 && leaders > 0) return 'Leaders cannot stay behind without units.';
  return !battle && unitsAt(g, side, to) + stackUnits(army) > 10 ? 'A region holds ten units at most.' : null;
}

// Armies can be split in thousands of ways. These lists hold the splits worth a thought: the whole
// army, all but one unit, and half.

/** The part of an army that could go to a region: only nations allowed to. */
export function able(all: Stack, ok: (n: number) => boolean): Stack {
  const s = copyStack(all);
  for (let n = 0; n < N; n++) if (!ok(n)) { s.reg[n] = 0; s.eli[n] = 0; if (n !== SAURON) s.ldr[n] = 0; }
  s.chars = s.chars.filter((i) => CHARACTERS[i]!.level > 0);
  return s;
}
/** Leave `keep` units behind, Regulars first, while the leaders go along. */
function without(s: Stack, keep: number): Stack {
  const t = copyStack(s);
  for (const kind of [t.reg, t.eli]) for (let n = 0; n < N; n++) { const k = Math.min(keep, kind[n]!); kind[n]! -= k; keep -= k; }
  return t;
}
export function splits(s: Stack): Stack[] {
  const u = stackUnits(s);
  return [...new Set([0, 1, u >> 1])].filter((k) => k < u).map((k) => without(s, k));
}

export function marches(g: Game, side: Side): March[] {
  const out: March[] = [];
  for (let from = 0; from < RN; from++) {
    if (unitsAt(g, side, from) === 0 || besieged(g, side, from)) continue;
    const all = armyAt(g, side, from);
    for (const to of ADJ[from]!) {
      if (!canEnter(g, side, to)) continue;
      const s = able(all, (n) => atWar(g, n) || NAT[to]! < 0 || NAT[to] === n);
      const room = 10 - unitsAt(g, side, to);
      for (const army of splits(s)) {
        const m = { from, to, army: stackUnits(army) > room ? without(army, stackUnits(army) - room) : army };
        if (!marchProblem(g, side, [m])) out.push(m);
      }
    }
  }
  return out;
}

export interface Attack { a: 'attack'; from: number; to: number; army: Stack }
export function attacks(g: Game, side: Side): Attack[] {
  const out: Attack[] = [];
  for (let from = 0; from < RN; from++) {
    if (unitsAt(g, side, from) === 0) continue;
    const targets = besieged(g, side, from) ? [from] : [...(g.siege[from] ? [from] : []), ...ADJ[from]!.filter((r) => unitsAt(g, other(side), r) > 0)];
    if (!targets.length) continue;
    const all = armyAt(g, side, from);
    const s = able(all, (n) => atWar(g, n));
    // Characters who cannot move can still fight around their own region.
    s.chars = all.chars.slice();
    for (const to of targets) for (const army of splits(s)) if (!attackProblem(g, side, from, to, army)) out.push({ a: 'attack', from, to, army });
  }
  return out;
}

/** Where Nazgûl may fly: anywhere but a Stronghold of the Free Peoples that is not under siege. */
export const canFly = (g: Game, r: number): boolean => !strongholdOf(g, FP, r) || strongholdUnderSiegeBy(g, SH, r);
