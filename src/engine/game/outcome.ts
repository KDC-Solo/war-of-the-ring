// What an action came to, in a few plain words: the first thing to read after it.

import type { Choice } from './actions';
import { FP, HOME, NATS, RN, SH, other, regionName, type Side } from './board';
import { movesOf, nationName, standing, who } from './describe';
import { ARAGORN, CN, GANDALF, GANDALF_WHITE, GONE, STRIDER, unitsAt, victoryPoints, type Game } from './state';
import type { News } from './table';

export interface Outcome { title: string; lines: string[] }
export interface Deed { side: Side; choice: Choice; from: Game; to: Game; news: readonly News[]; /** The turn ended with it. */ ended?: boolean }

const list = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const count = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
/** "Gondor is", "the Elves are": some nations are named after their people. */
const be = (nations: readonly number[]) => `${list(nations.map((n) => nationName(n)))} ${nations.length > 1 || [0, 1, 7].includes(nations[0]!) ? 'are' : 'is'}`;
const SMALL = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

/** What a side lost in all, and which Elites became Regulars. */
function losses(a: Game, b: Game, side: Side): { lost: string | null; shrunk: string } {
  const total = (g: Game, k: 'reg' | 'eli' | 'ldr', nations: readonly number[]) => nations.reduce((t, n) => t + g[k].subarray(n * RN, (n + 1) * RN).reduce((x, y) => x + y, 0), 0);
  const fell = (k: 'reg' | 'eli' | 'ldr', nations: readonly number[] = NATS[side]) => total(a, k, nations) - total(b, k, nations);
  const reg = fell('reg'), eli = fell('eli'), smaller = Math.max(0, Math.min(eli, -reg));
  const nazgul = side === SH ? fell('ldr', [6]) : 0, leaders = fell('ldr') - nazgul;
  const gone = Array.from({ length: CN }, (_, i) => i).filter((i) => (i < 9 ? FP : SH) === side && b.chr[i] === GONE && a.chr[i] !== GONE && !(i === STRIDER && b.chr[ARAGORN]! >= 0) && !(i === GANDALF && b.chr[GANDALF_WHITE]! >= 0));
  const parts = [...(reg > 0 ? [count(reg, 'Regular')] : []), ...(eli - smaller > 0 ? [count(eli - smaller, 'Elite')] : []), ...(leaders > 0 ? [count(leaders, 'Leader')] : []), ...(nazgul > 0 ? [count(nazgul, 'Nazgûl', 'Nazgûl')] : []), ...gone.map((i) => who(i).replace(/^The /, 'the '))];
  const shrunk = smaller ? `${count(smaller, 'Elite')} became ${smaller === 1 ? 'a Regular' : 'Regulars'}` : '';
  return { lost: parts.length ? list(parts) : null, shrunk };
}

/** Null when the action speaks for itself. */
export function outcome({ side, choice, from: a, to: b, news, ended }: Deed, me: Side): Outcome | null {
  if (choice.do !== 'die') return null;
  const { act } = choice, foe = other(side), mine = side === me;
  const call = (s: Side) => (s === me ? 'You' : s === SH ? 'The Shadow' : 'The Free Peoples');
  const own = (s: Side) => (s === me ? 'Your' : s === SH ? 'The Shadow’s' : 'The Free Peoples’');
  const They = call(side), lines: string[] = [];
  let title = '';
  const tell = (t: string) => { if (title) lines.push(`${t}.`); else title = t; };

  const regions = Array.from({ length: RN }, (_, r) => r), taken = regions.filter((r) => a.ctrl[r] !== b.ctrl[r]);
  for (const s of [side, foe]) {
    const won = taken.filter((r) => b.ctrl[r] === s && HOME[r] !== s), back = taken.filter((r) => b.ctrl[r] === s && HOME[r] === s);
    if (won.length) tell(`${call(s)} captured ${list(won.map(regionName))}`);
    if (back.length) tell(`${call(s)} took back ${list(back.map(regionName))}`);
  }

  const fought = news.some((n) => n.n === 'dice' && (n.q.why === 'battle' || n.q.why === 'combat_card'));
  const aim = act.a === 'attack' ? act.to : news.flatMap((n) => { const x = n.n === 'pick' && n.q.why === 'card_army' ? (n.a as { from?: number; to?: number; path?: unknown } | null) : null; return x?.to !== undefined && !x.path ? [x.to] : []; }).at(-1);
  if (act.a === 'attack' || fought) {
    if (!title && aim !== undefined) {
      const name = regionName(aim), sent = act.a === 'attack' ? [...act.army.reg, ...act.army.eli].reduce((x, y) => x + y, 0) : 0;
      const units = (g: Game, s: Side) => NATS[s].reduce((t, n) => t + g.reg.subarray(n * RN, (n + 1) * RN).reduce((x, y) => x + y, 0) + g.eli.subarray(n * RN, (n + 1) * RN).reduce((x, y) => x + y, 0), 0);
      const fell = sent > 0 && units(a, side) - units(b, side) >= sent;
      if (b.siege[aim] && !a.siege[aim]) { tell(`${name} is under siege`); lines.push('The defenders fell back into the Stronghold.'); }
      else if (!unitsAt(b, foe, aim) && fell) tell(`Both armies fell at ${name}`);
      else if (!unitsAt(b, foe, aim)) tell(`${They} won the battle at ${name}`);
      else if (fell) tell(`${own(side)} attack on ${name} failed`);
      else tell(`${name} ${foe === me ? 'holds' : 'still holds out'}`);
    }
    if (!title) tell('There was a battle');
    for (const n of news) if (n.n === 'pick' && n.q.why === 'retreat' && (n.a as number) >= 0) lines.push(`${own(n.q.side)} army retreated to ${regionName(n.a as number)}.`);
    for (const s of [me, other(me)]) { const { lost, shrunk } = losses(a, b, s); lines.push(lost || !shrunk ? `${call(s)} lost ${lost ?? 'nothing'}.${shrunk ? ` ${shrunk}.` : ''}` : `${s === me ? 'Your side' : call(s)}: ${shrunk}.`); }
  }

  const tile = news.some((n) => n.n === 'tile');
  if (a.mordor < 0 && b.mordor >= 0) tell('The Ring-bearers are in Mordor');
  if (a.hidden && !b.hidden) tell('The Fellowship was revealed');
  else if (!a.hidden && b.hidden && act.a !== 'hide') tell('The Fellowship is hidden again');
  else if (act.a === 'walk') tell(tile ? 'The Hunt found the Fellowship' : 'The Fellowship moved unseen');
  else if (tile) tell('The Hunt found the Fellowship');
  const idle = !!ended && b.mordor >= 0 && !b.strove && b.winner < 0, ring = b.corruption - a.corruption;
  if (ring) lines.push(`Corruption went ${ring > 0 ? 'up' : 'down'} by ${Math.abs(ring)}, to ${b.corruption} of 12.`);
  if (idle) lines.push('The Fellowship did not move in Mordor this turn: that costs 1 Corruption.');
  if (!fought && act.a !== 'attack') { for (const s of [FP, SH] as const) { const { lost } = losses(a, b, s); if (lost && act.a !== 'voice') tell(`${call(s)} lost ${lost}`); } }

  const war = Array.from({ length: 8 }, (_, n) => n).filter((n) => b.pol[n] === 3 && a.pol[n] !== 3);
  if (war.length) tell(`${be(war)} now At War`);
  const woke = Array.from({ length: 8 }, (_, n) => n).filter((n) => b.act[n] && !a.act[n]);
  if (woke.length) tell(`${be(woke)} now Active`);

  if (!title && act.a === 'card') {
    const went = movesOf(null, news).filter((m) => m.side === side && m.army && m.army.reg.length).length;
    const inPlay = (g: Game) => regions.reduce((t, r) => t + [FP, SH].reduce((u, s) => u + Object.values(standing(g, s as Side, r)).reduce((v, f) => v + f.regular + f.elite + f.leader, 0), 0), 0), more = inPlay(b) - inPlay(a);
    if (went) tell(`${mine ? 'You' : side === SH ? 'It' : 'They'} moved ${SMALL[went] ?? went} ${went === 1 ? 'army' : 'armies'}`);
    else if (more > 0) tell(`${count(more, 'new figure')} came in`);
  }
  for (const s of [me, other(me)]) {
    const now = victoryPoints(b, s), more = now - victoryPoints(a, s);
    if (more) lines.push(`${more > 0 ? '+' : '−'}${count(Math.abs(more), 'point')}: ${s === me ? 'you have' : s === SH ? 'the Shadow has' : 'the Free Peoples have'} ${now} now, and ${s === SH ? 10 : 4} win the game.`);
  }
  if (!title && !lines.length) return null;
  if (!title) title = lines.shift()!.replace(/\.$/, '');
  return { title, lines };
}
