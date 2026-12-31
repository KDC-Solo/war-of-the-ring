// Helpers for the rules tests. The app itself does not use this file.

import { NATIONS } from '../regions';
import { ALL_FIGURES } from '../setup';
import { chance, type Ask, type Pick, type Rules } from './ask';
import { battle } from './battle';
import { FP, HOME, N, NATS, ORTHANC, RN, SET, SH, STRONGHOLD, at, type Side } from './board';
import { HAND } from './hand';
import { SARUMAN, TILES, armyAt, newGame, unitsAt, type Game } from './state';

/** Run rules with fixed dice and answers. Anything not given is rolled, or takes the first option. */
export function go<T>(g: Game, rules: Rules<T>, given: { dice?: number[][]; tiles?: number[]; blind?: number[]; picks?: Partial<Record<Pick['why'], unknown[]>> } = {}): { result: T; asked: Ask[] } {
  const asked: Ask[] = [];
  let s = rules.next();
  while (!s.done) {
    const q = s.value; asked.push(q);
    let a: unknown;
    if (q.type === 'pick') { const l = given.picks?.[q.why]; a = l?.length ? l.shift() : q.options[0]; }
    else if (q.type === 'dice') { a = given.dice?.shift() ?? chance(g, q); if ((a as number[]).length !== q.count) throw new Error(`${q.count} dice asked for ${q.why}, ${(a as number[]).length} given`); }
    else if (q.type === 'blind') a = (q.why === 'tile' ? given.tiles : given.blind)?.shift() ?? chance(g, q);
    else a = chance(g, q);
    s = rules.next(a);
  }
  return { result: s.value, asked };
}
export const i = (n: number, id: string) => n * RN + at(id);
export const tile = (value: number | string, reveal = false, kind = 'standard') => TILES.findIndex((t) => t.value === value && t.reveal === reveal && t.kind === kind);
/** An empty board, so that each test sets out only what it needs. */
export function bare(): Game {
  const g = newGame(1);
  for (let n = 0; n < N; n++) for (let r = 0; r < RN; r++) {
    const k = n * RN + r;
    g.resR[n]! += g.reg[k]!; g.resE[n]! += g.eli[k]!; g.resL[n]! += g.ldr[k]!;
    g.reg[k] = g.eli[k] = g.ldr[k] = 0;
  }
  return g;
}
export function put(g: Game, n: number, id: string, reg: number, eli = 0, ldr = 0) {
  g.reg[i(n, id)]! += reg; g.eli[i(n, id)]! += eli; g.ldr[i(n, id)]! += ldr;
  g.resR[n]! -= reg; g.resE[n]! -= eli; g.resL[n]! -= ldr;
}
export const war = (g: Game, ...ns: number[]) => ns.forEach((n) => { g.pol[n] = 3; g.act[n] = 1; });
export const attack = (g: Game, side: Side, from: string, to: string) => battle(g, side, at(from), at(to), armyAt(g, side, at(from)));

/** Everything that must be true of any position. */
export function check(g: Game) {
  const bad = (what: string) => { throw new Error(`Turn ${g.turn}: ${what}`); };
  NATIONS.forEach((name, n) => {
    let reg = g.resR[n]! + g.deadR[n]!, eli = g.resE[n]! + g.deadE[n]!, ldr = g.resL[n]! + g.deadL[n]!;
    for (let r = 0; r < RN; r++) { reg += g.reg[n * RN + r]!; eli += g.eli[n * RN + r]!; ldr += g.ldr[n * RN + r]!; }
    const all = ALL_FIGURES[name];
    if (reg !== all.regular || eli !== all.elite || ldr !== all.leader) bad(`${name} has ${reg}/${eli}/${ldr} figures`);
    if (g.pol[n] === 3 && !g.act[n]) bad(`${name} is At War but passive`);
  });
  for (let r = 0; r < RN; r++) {
    const f = unitsAt(g, FP, r), s = unitsAt(g, SH, r);
    if (Math.max(f, s) > 10) bad(`too many units in ${r}`);
    if (g.siege[r]) {
      if (SET[r] !== STRONGHOLD || !f || !s) bad(`impossible siege in ${r}`);
      if ((g.ctrl[r] === FP ? f : s) > 5) bad(`too many under siege in ${r}`);
    } else {
      if (f && s) bad(`two armies in ${r}`);
      if ((f && g.ctrl[r] === SH) || (s && g.ctrl[r] === FP)) bad(`settlement ${r} not taken`);
    }
    if (!f) for (const n of NATS[FP]) if (g.ldr[n * RN + r]) bad(`lone Leader in ${r}`);
    if ((g.ctrl[r] === -1) !== (HOME[r] === -1)) bad(`wrong control in ${r}`);
  }
  for (const side of [FP, SH] as const) {
    if (g.hands[side].length > HAND) bad('too many cards');
    const seen = [...g.hands[side], ...g.table[side], ...g.piles[side][0], ...g.piles[side][1]];
    if (new Set(seen).size !== seen.length) bad('the same card twice');
  }
  if (g.chr[SARUMAN]! >= 0 && g.chr[SARUMAN] !== ORTHANC) bad('Saruman left Orthanc');
  if (g.corruption < 0 || g.corruption > 12 || (g.corruption === 12 && g.winner !== SH)) bad(`corruption ${g.corruption}`);
  if (g.rings[FP] + g.rings[SH] > 3 || Math.min(...g.rings) < 0) bad('Elven Rings');
}

