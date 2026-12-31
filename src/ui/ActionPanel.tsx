// Your turn: pick one of your dice, then what you did with it. The map lights up where you can tap. The lights
// are set in layout effects, so they change together with the question and a quick tap never meets old ones.

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { choiceProblem, problem, usedAs, type Act, type Choice, type Recruit } from '../engine/game/actions';
import { able, attacks, marchProblem, marches, type March } from '../engine/game/army';
import { ADJ, FP, NAT, NATS, SETTLEMENTS, SH, at, regionName } from '../engine/game/board';
import { CARDS } from '../engine/game/cardlist';
import { cardProblem } from '../engine/game/cards';
import { FACE_NAME, describeAct, describeChoice, idOf, nationName, stackText, who } from '../engine/game/describe';
import { groupLevel, reach, separateReach } from '../engine/game/hunt';
import { armyAt, atWar, companions, copyStack, isLed, stackUnits, type Face, type Game, type Stack } from '../engine/game/state';
import { possibleCards, type Table } from '../engine/game/table';
import { ArmyEditor } from './ArmyEditor';
import type { Marks } from './BoardMap';
import { CardPicker } from './CardPicker';
import { DieFace } from './dice';
import { Hint } from './Hint';

type Kind = Act['a'];
const KINDS: { k: Kind; label: string; d: string }[] = [
  { k: 'walk', label: 'Move the Fellowship', d: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z' },
  { k: 'hide', label: 'Hide the Fellowship', d: 'M3 12c3 4.5 6 6.5 9 6.5s6-2 9-6.5M6 16l-1.5 2.5M12 18.5V21M18 16l1.5 2.5' },
  { k: 'march', label: 'Move armies', d: 'M3 12h15M12.5 6.5 18.5 12l-6 5.5' },
  { k: 'attack', label: 'Attack', d: 'M4 4l13 13M20 4 7 17M15 19l4-4M9 19l-4-4' },
  { k: 'card', label: 'Play an Event card', d: 'M6 3h12v18H6ZM9 7h6M9 11h6' },
  { k: 'draw', label: 'Draw an Event card', d: 'M4 6h10v15H4ZM17 4v8M13 8h8' },
  { k: 'diplomacy', label: 'Move a nation towards war', d: 'M6 21V3M6 4h12l-3 4 3 4H6' },
  { k: 'recruit', label: 'Bring in figures', d: 'M5.5 20v-7a6.5 6.5 0 0 1 13 0v7h-4v-6h-5v6ZM12 6.5V3' },
  { k: 'separate', label: 'Companions leave the Fellowship', d: 'M9 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM3.5 20c0-5 2-7.5 5.5-7.5s5.5 2.5 5.5 7.5M16 9h6M19.5 6.5 22 9l-2.5 2.5' },
  { k: 'companions', label: 'Move Companions', d: 'M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6 20c0-5 2-7.5 6-7.5s6 2.5 6 7.5' },
  { k: 'envoy', label: 'A Companion rouses their people', d: 'M4 10v4h4l7 5V5l-7 5ZM18 9a5 5 0 0 1 0 6' },
  { k: 'gandalf', label: 'Bring Gandalf the White', d: 'M12 2.5 14.2 9.8 21.5 12 14.2 14.2 12 21.5 9.8 14.2 2.5 12 9.8 9.8Z' },
  { k: 'aragorn', label: 'Crown Aragorn', d: 'M4 18V7l4.5 4L12 5l3.5 6L20 7v11Z' },
  { k: 'dispel', label: 'Remove a Shadow card', d: 'M6 3h12v18H6ZM3 21 21 3' },
  { k: 'skip', label: 'Set the die aside', d: 'M6 6l12 12M18 6 6 18' },
];
const KindIcon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>;
/** Kinds with exactly one way to do them need no further choice. */
const PLAIN = new Set<Kind>(['walk', 'hide', 'aragorn', 'skip']);
const LISTED = new Set<Kind>(['draw', 'diplomacy', 'envoy', 'gandalf', 'dispel']);

export interface PanelProps { t: Table; beat: number; onAnswer: (a: unknown, card?: number) => void; onMarks: (m: Marks | null) => void }

export function ActionPanel({ t, beat, onAnswer, onMarks, news, reminder }: PanelProps & { news: ReactNode; reminder: ReactNode }) {
  const g = t.g, dice = g.dice[FP];
  const options = t.stop.type === 'pick' ? (t.stop.q.options as Choice[]) : [];
  const faces = [...new Set(dice)];
  const [die, setDie] = useState<Face | null>(faces.length === 1 ? faces[0]! : null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [ring, setRing] = useState(false);
  const reset = (d: Face | null = null) => { setDie(d); setKind(null); setAct(null); setRing(false); };
  useEffect(() => { reset(faces.length === 1 ? faces[0]! : null); }, [beat]);
  useLayoutEffect(() => { if (!kind || PLAIN.has(kind) || LISTED.has(kind) || kind === 'card') onMarks({ regions: [], key: `turn-${beat}`, focus: kind ? [] : undefined }); }, [kind, beat, onMarks]);

  const legal = options.filter((c): c is Choice & { do: 'die' } => c.do === 'die' && c.die === die).map((c) => c.act);
  const cards = useMemo(() => (die ? possibleCards(g, t.shown).filter((card) => !cardProblem(g, FP, card) && usedAs(g, FP, die, { a: 'card', card })) : []), [die, beat]);
  const kinds = KINDS.filter(({ k }) => (k === 'card' ? cards.length > 0 : legal.some((a) => a.a === k)));
  const canPass = options.some((c) => c.do === 'pass'), rings = options.filter((c): c is Choice & { do: 'ring' } => c.do === 'ring' && c.die === die);

  const open = (k: Kind) => { setKind(k); setAct(PLAIN.has(k) ? legal.find((a) => a.a === k)! : null); };
  const choice: Choice | null = die && act ? { do: 'die', die, act } : null;
  const card = act?.a === 'card' ? act.card : undefined;
  // A card from the person's real hand is checked when it is shown.
  const wrong = choice && card === undefined ? choiceProblem(g, FP, choice) : null;
  const editor = kind === 'march' || kind === 'attack' ? <ArmyMoves key={`${kind}${beat}`} g={g} kind={kind} die={die!} onAct={setAct} onMarks={onMarks} />
    : kind === 'separate' || kind === 'companions' ? <Travellers key={`${kind}${beat}`} g={g} kind={kind} onAct={setAct} onMarks={onMarks} />
      : kind === 'recruit' ? <Recruiting key={beat} g={g} onAct={setAct} onMarks={onMarks} />
        : kind === 'card' ? <CardPicker cards={cards} chosen={card ?? null} onPick={(c) => setAct({ a: 'card', card: c })} />
          : kind && LISTED.has(kind) ? (
            <div className="choices">
              {legal.filter((a) => a.a === kind).map((a, i) => <button key={i} type="button" className="btn" aria-pressed={act === a} onClick={() => setAct(a)}>{listLabel(a)}</button>)}
            </div>
          ) : null;
  const told = act && describeAct(FP, act);

  return (
    <>
      <div className="panel-body" data-testid="your-turn">
        {!kind && news}
        <p className="kicker">Your turn{g.dice[SH].length > 0 && `. The Shadow has ${g.dice[SH].length} ${g.dice[SH].length === 1 ? 'die' : 'dice'} left`}</p>
        <h1>{kind ? KINDS.find((x) => x.k === kind)!.label : die ? `Use your ${FACE_NAME[die]} die` : 'Which die do you use?'}</h1>
        <div className="dice-row-pick" role="group" aria-label="Your dice">
          {faces.map((f) => (
            <button key={f} type="button" aria-pressed={die === f} aria-label={`${FACE_NAME[f]}${dice.filter((d) => d === f).length > 1 ? `, ${dice.filter((d) => d === f).length} dice` : ''}`} onClick={() => reset(f)}>
              {dice.filter((d) => d === f).map((_, i) => <DieFace key={i} face={f} side="free" label={false} />)}
            </button>
          ))}
        </div>
        {die && !kind && !ring && (
          <ul className="kinds">
            {kinds.map(({ k, label, d }) => <li key={k}><button type="button" onClick={() => open(k)}><KindIcon d={d} />{label}</button></li>)}
            {rings.length > 0 && <li><button type="button" onClick={() => setRing(true)}><KindIcon d="M12 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM12 2l3 3.5L12 9 9 5.5Z" />Change this die with an Elven Ring</button></li>}
          </ul>
        )}
        {ring && <div className="choices">{rings.map((c) => <button key={c.to} type="button" className="btn with-die" onClick={() => onAnswer(c)}><DieFace face={c.to} side="free" size={30} label={false} />{FACE_NAME[c.to]}</button>)}</div>}
        {editor}
        {told && (PLAIN.has(kind!) || kind === 'card') && kind !== 'skip' && <div className="told">{told.lines.map((l) => <p key={l}>{l}</p>)}</div>}
        {wrong && <p className="warn" role="status">{wrong}</p>}
        {!kind && !ring && <Hint t={t} beat={beat} onUse={onAnswer} onMarks={onMarks} say={(h) => {
          const c = h.answer as Choice, d = describeChoice(FP, c);
          return <>{c.do === 'die' && <DieFace face={c.die} side="free" size={30} />}<span><b>{d.title}</b>{d.lines.map((l) => <small key={l}>{l}</small>)}</span></>;
        }} />}
        {!kind && reminder}
      </div>
      <footer className="panel-foot">
        {(kind || ring) && <button type="button" className="btn" onClick={() => reset(die)}>Back</button>}
        {!kind && !ring && canPass && <button type="button" className="btn" onClick={() => onAnswer({ do: 'pass' })}>Pass</button>}
        {kind && <button type="button" className="btn primary" disabled={!choice || !!wrong} onClick={() => onAnswer(choice, card)}>{act ? sayDone(act) : 'Choose first'}</button>}
      </footer>
    </>
  );
}
const listLabel = (a: Act): string => a.a === 'draw' ? (a.pile === 0 ? 'Character deck' : 'Strategy deck') : a.a === 'diplomacy' ? nationName(a.nation) : a.a === 'envoy' ? who(a.who)
  : a.a === 'gandalf' ? regionName(a.region) : a.a === 'dispel' ? `${CARDS[SH][a.card]!.name}${a.ring ? ', with an Elven Ring' : ''}` : a.a;
const sayDone = (a: Act): string => {
  switch (a.a) {
    case 'march': return a.moves.length > 1 ? 'Move both armies' : `Move to ${regionName(a.moves[0]!.to)}`;
    case 'attack': return a.from === a.to ? 'Fight' : `Attack ${regionName(a.to)}`;
    case 'card': return 'Play this card';
    case 'recruit': return 'Bring them in';
    case 'skip': return 'Set it aside';
    case 'separate': return `Go to ${regionName(a.to)}`;
    default: return 'Done';
  }
};

// ---- armies ------------------------------------------------------------------------------------------------
function ArmyMoves({ g, kind, die, onAct, onMarks }: { g: Game; kind: 'march' | 'attack'; die: Face; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const [done, setDone] = useState<March[]>([]);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [army, setArmy] = useState<Stack | null>(null);
  const alone = die === 'character', two = kind === 'march' && !alone && done.length === 0;

  const starts = useMemo(() => [...new Set((kind === 'march' ? marches(g, FP) : attacks(g, FP)).filter((x) => !alone || isLed(g, x.army)).map((x) => x.from))].filter((r) => !done.some((m) => m.from === r)), [g, kind, done]);
  const all = from === null ? null : (() => { const s = armyAt(g, FP, from); return kind === 'attack' ? { ...able(s, (n) => atWar(g, n)), chars: s.chars } : able(s, () => true); })();
  const ends = useMemo(() => {
    if (from === null) return [];
    if (kind === 'attack') return [...new Set(attacks(g, FP).filter((x) => x.from === from).map((x) => x.to))];
    return [...new Set(marches(g, FP).filter((x) => x.from === from).map((x) => x.to))];
  }, [g, kind, from]);

  const choose = (r: number) => { setFrom(r); setTo(null); const s = armyAt(g, FP, r); setArmy(kind === 'attack' ? { ...able(s, (n) => atWar(g, n)), chars: s.chars.slice() } : able(s, () => true)); };
  const aim = (r: number) => {
    setTo(r);
    // Troops of a nation at peace stay behind when the way leads over a border.
    if (kind === 'march' && army && from !== null && marchProblem(g, FP, [{ from, to: r, army }])) {
      const fit = able(army, (n) => atWar(g, n) || NAT[r]! < 0 || NAT[r] === n);
      if (!marchProblem(g, FP, [{ from, to: r, army: fit }])) setArmy(fit);
    }
  };
  const now: March | null = from !== null && to !== null && army ? { from, to, army } : null;
  useLayoutEffect(() => {
    onAct(kind === 'attack' ? (now ? { a: 'attack', ...now } : null) : now || done.length ? { a: 'march', moves: [...done, ...(now ? [now] : [])] } : null);
  }, [from, to, army, done]);
  useLayoutEffect(() => {
    const lit = from === null ? starts : to === null ? ends : [to];
    onMarks({
      regions: lit.map(idOf), chosen: [...(from === null ? [] : [idOf(from)]), ...(to === null ? [] : [idOf(to)])],
      arrows: [...done, ...(now ? [now] : [])].map((m) => [idOf(m.from), idOf(m.to)]),
      focus: from === null ? undefined : [idOf(from), ...ADJ[from]!.map(idOf)], key: `army-${kind}-${from}-${done.length}`,
      pick: (id) => { const r = at(id); if (from === null) choose(r); else aim(r); },
    });
  }, [from, to, army, done, starts, ends]);

  return (
    <div className="steps">
      {done.map((m, i) => <p key={i} className="done-step">{stackText(m.army)}: {regionName(m.from)} to {regionName(m.to)}</p>)}
      <p className="say">{from === null ? <>Tap the army {kind === 'attack' ? 'that attacks' : done.length ? 'that moves second' : 'that moves'}.</> : <><b>{regionName(from)}</b>{to === null ? `. Now tap ${kind === 'attack' ? 'whom it attacks' : 'where it goes'}.` : <> to <b>{regionName(to)}</b></>}</>}
        {from !== null && <button type="button" className="link" onClick={() => { setFrom(null); setTo(null); setArmy(null); }}>Other army</button>}</p>
      {from === null && alone && <p className="hint">With a Character die: one army with a Leader or Companion.</p>}
      {from === null && starts.length === 0 && <p className="hint">No army can do that now.</p>}
      {all && army && <ArmyEditor all={all} value={army} onChange={(s) => setArmy(copyStack(s))} />}
      {two && now && stackUnits(now.army) > 0 && !marchProblem(g, FP, [now]) && <button type="button" className="btn" onClick={() => { setDone([now]); setFrom(null); setTo(null); setArmy(null); }}>Move a second army too</button>}
    </div>
  );
}

// ---- companions -----------------------------------------------------------------------------------------------
function Travellers({ g, kind, onAct, onMarks }: { g: Game; kind: 'separate' | 'companions'; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const [done, setDone] = useState<{ chars: number[]; to: number }[]>([]);
  const [chars, setChars] = useState<number[]>([]);
  const [to, setTo] = useState<number | null>(null);
  const moved = done.flatMap((x) => x.chars);
  const here = (kind === 'separate' ? companions(g) : g.chr.reduce<number[]>((l, r, i) => (i < 9 && r >= 0 ? [...l, i] : l), [])).filter((i) => !moved.includes(i));
  const from = chars.length ? (kind === 'separate' ? g.region : g.chr[chars[0]!]!) : null;
  const ends = useMemo(() => (from === null ? [] : kind === 'separate' ? separateReach(g, chars) : reach(g, from, groupLevel(chars))), [chars]);
  const now = chars.length && to !== null && ends.includes(to) ? { chars, to } : null;
  useLayoutEffect(() => {
    onAct(kind === 'separate' ? (now ? { a: 'separate', ...now } : null) : now || done.length ? { a: 'companions', groups: [...done, ...(now ? [now] : [])] } : null);
  }, [chars, to, done]);
  useLayoutEffect(() => {
    onMarks({ regions: ends.map(idOf), chosen: to === null ? [] : [idOf(to)], arrows: now && from !== null && from !== now.to ? [[idOf(from), idOf(now.to)]] : [], key: `people-${from}-${ends.length}`, pick: (id) => setTo(at(id)) });
  }, [chars, to, done]);
  const toggle = (i: number) => { setChars(chars.includes(i) ? chars.filter((c) => c !== i) : kind === 'companions' && chars.length && g.chr[chars[0]!] !== g.chr[i] ? [i] : [...chars, i]); setTo(null); };
  return (
    <div className="steps">
      {done.map((x, i) => <p key={i} className="done-step">{x.chars.map(who).join(', ')} to {regionName(x.to)}</p>)}
      <p className="say">{chars.length === 0 ? 'Who goes?' : to === null ? 'Now tap where they go.' : <>To <b>{regionName(to)}</b></>}</p>
      <div className="chips">
        {here.map((i) => <button key={i} type="button" className="chip" aria-pressed={chars.includes(i)} onClick={() => toggle(i)}>{who(i)}{kind === 'companions' && <small>{regionName(g.chr[i]!)}</small>}</button>)}
      </div>
      {kind === 'companions' && now && here.length > chars.length && <button type="button" className="btn" onClick={() => { setDone([...done, now]); setChars([]); setTo(null); }}>Move someone else too</button>}
    </div>
  );
}

// ---- reinforcements ----------------------------------------------------------------------------------------------
function Recruiting({ g, onAct, onMarks }: { g: Game; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const [list, setList] = useState<Recruit[]>([]);
  const [at_, setAt] = useState<number | null>(null);
  const fits = (l: Recruit[]) => !problem(g, FP, { a: 'recruit', list: l });
  const options = NATS[FP].filter((n) => atWar(g, n)).flatMap((nation) => SETTLEMENTS[nation]!.flatMap((region) => (['regular', 'elite', 'leader'] as const).map((figure) => ({ figure, nation, region }))));
  const next = options.filter((o) => fits([...list, o]));
  const regions = [...new Set(next.map((o) => o.region))];
  useLayoutEffect(() => { onAct(list.length ? { a: 'recruit', list } : null); }, [list]);
  useLayoutEffect(() => {
    onMarks({ regions: regions.map(idOf), chosen: [...list.map((x) => idOf(x.region)), ...(at_ === null ? [] : [idOf(at_)])], key: 'recruit', pick: (id) => setAt(at(id)) });
  }, [list, at_]);
  const NAME = { regular: 'Regular', elite: 'Elite', leader: 'Leader' };
  return (
    <div className="steps">
      <p className="hint">One Elite, or two other figures in different places.</p>
      {list.map((x, i) => <p key={i} className="done-step">{NAME[x.figure]} ({nationName(x.nation)}) in {regionName(x.region)}<button type="button" className="link" onClick={() => { setList(list.filter((_, k) => k !== i)); setAt(null); }}>Remove</button></p>)}
      {regions.length > 0 && <p className="say">{at_ === null ? 'Tap a settlement.' : <>In <b>{regionName(at_)}</b>:</>}</p>}
      {at_ !== null && <div className="choices">{next.filter((o) => o.region === at_).map((o) => <button key={o.figure} type="button" className="btn" onClick={() => { setList([...list, o]); setAt(null); }}>{NAME[o.figure]}</button>)}</div>}
    </div>
  );
}
