// Your turn: pick one of your dice, then what you did with it. The map lights up where you can tap. The lights
// are set in layout effects, so they change together with the question and a quick tap never meets old ones.

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { choiceProblem, minionRegions, problem, usedAs, type Act, type Choice, type Recruit } from '../engine/game/actions';
import { able, attacks, marchProblem, marches, type March } from '../engine/game/army';
import { ADJ, FP, NAT, NATS, RN, SETTLEMENTS, SH, at, regionName, type Side } from '../engine/game/board';
import { CARDS, POWER_TOO_GREAT, TOM_BOMBADIL } from '../engine/game/cardlist';
import { cardProblem } from '../engine/game/cards';
import { FACE_NAME, describeAct, describeChoice, idOf, nationName, stackText, who } from '../engine/game/describe';
import { groupLevel, reach, separateReach } from '../engine/game/hunt';
import { MOUTH, SARUMAN, WITCH_KING, armyAt, atWar, besieged, companions, nazgulAt, onTable, copyStack, isLed, stackUnits, type Face, type Game, type Stack } from '../engine/game/state';
import type { Table } from '../engine/game/table';
import { ArmyEditor } from './ArmyEditor';
import type { Marks } from './BoardMap';
import { sideName } from './boardView';
import { CardPicker, type Barred } from './CardPicker';
import { diceText } from './MyCards';
import { DieFace } from './dice';
import { Flight } from './Flight';
import { Hint } from './Hint';

type Kind = Act['a'];
const KINDS: { k: Kind; label: string; dark?: string; d: string }[] = [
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
  { k: 'minions', label: 'Move Nazgûl and Minions', d: 'M12 3c3 0 4.5 2.4 4.5 5.2 0 3 1.6 4.6 1.6 8.8L15.5 21h-7l-2.6-4c0-4.2 1.6-5.8 1.6-8.8C7.5 5.4 9 3 12 3ZM10 9h.01M14 9h.01' },
  { k: 'minion', label: 'Bring in a Minion', d: 'M4 18V8l4 4 4-7 4 7 4-4v10Z' },
  { k: 'voice', label: 'The Voice of Saruman', d: 'M9 21.5 10 8 8 3l3 2 1-3 1 3 3-2-2 5 1 13.5Z' },
  { k: 'dispel', label: 'Remove a Shadow card', dark: 'Remove a card of the Free Peoples', d: 'M6 3h12v18H6ZM3 21 21 3' },
  { k: 'skip', label: 'Set the die aside', d: 'M6 6l12 12M18 6 6 18' },
];
const label = (x: { label: string; dark?: string }, me: Side): string => (me === SH ? x.dark ?? x.label : x.label);
const KindIcon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>;
/** Kinds with exactly one way to do them need no further choice. */
const PLAIN = new Set<Kind>(['walk', 'hide', 'aragorn', 'skip']);
const LISTED = new Set<Kind>(['draw', 'diplomacy', 'envoy', 'gandalf', 'dispel', 'voice']);

export interface PanelProps { t: Table; beat: number; onAnswer: (a: unknown, card?: number | number[]) => void; onMarks: (m: Marks | null) => void; hand: ReactNode }

export function ActionPanel({ t, beat, onAnswer, onMarks, hand, news, reminder }: PanelProps & { news: ReactNode; reminder: ReactNode }) {
  const g = t.g, me = t.me, them = t.them, mine = sideName(me), dice = g.dice[me];
  const options = t.stop.type === 'pick' ? (t.stop.q.options as Choice[]) : [];
  const faces = [...new Set(dice)];
  const [die, setDie] = useState<Face | null>(faces.length === 1 ? faces[0]! : null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [ring, setRing] = useState(false);
  /** Your own cards that pay for an action. */
  const [paid, setPaid] = useState<number[]>([]);
  const reset = (d: Face | null = null) => { setDie(d); setKind(null); setAct(null); setRing(false); setPaid([]); };
  useEffect(() => { reset(faces.length === 1 ? faces[0]! : null); }, [beat]);
  useLayoutEffect(() => { if (!kind || PLAIN.has(kind) || LISTED.has(kind) || kind === 'card') onMarks({ regions: [], key: `turn-${beat}`, focus: kind ? [] : undefined }); }, [kind, beat, onMarks]);

  const legal = options.filter((c): c is Choice & { do: 'die' } => c.do === 'die' && c.die === die).map((c) => c.act);
  const { cards, barred } = useMemo(() => {
    const cards: number[] = [], barred: Barred[] = [];
    for (const card of die ? t.possible() : []) {
      const why = [cardProblem(g, me, card), usedAs(g, me, die!, { a: 'card', card }) ? null : `It needs an ${diceText(me, card)} die.`].filter(Boolean).join(' ');
      if (why) barred.push({ card, why }); else cards.push(card);
    }
    return { cards, barred };
  }, [die, beat]);
  const kinds = KINDS.filter(({ k }) => (k === 'card' ? cards.length + barred.length > 0 : k === 'dispel' && me === SH ? canPay(t) : k === 'minions' ? canMove(g, me, die) : legal.some((a) => a.a === k)));
  const canPass = options.some((c) => c.do === 'pass'), rings = options.filter((c): c is Choice & { do: 'ring' } => c.do === 'ring' && c.die === die);

  const open = (k: Kind) => { setKind(k); setAct(PLAIN.has(k) ? legal.find((a) => a.a === k)! : null); };
  const choice: Choice | null = die && act ? { do: 'die', die, act } : null;
  const card = act?.a === 'card' ? act.card : undefined;
  // A card from the person's real hand is checked when it is shown.
  const wrong = choice && card === undefined && !paid.length ? choiceProblem(g, me, choice) : null;
  const editor = kind === 'march' || kind === 'attack' ? <ArmyMoves key={`${kind}${beat}`} g={g} me={me} kind={kind} die={die!} onAct={setAct} onMarks={onMarks} />
    : kind === 'separate' || kind === 'companions' ? <Travellers key={`${kind}${beat}`} g={g} kind={kind} onAct={setAct} onMarks={onMarks} />
      : kind === 'minions' ? <Flight key={`f${beat}`} g={g} mouth onMarks={onMarks} onChange={(p) => setAct(p ? { a: 'minions', ...p } : null)} />
      : kind === 'minion' ? <Arrival key={`a${beat}`} g={g} onAct={setAct} onMarks={onMarks} />
      : kind === 'dispel' && me === SH ? <Price key={`p${beat}`} t={t} onAct={(a, cards) => { setAct(a); setPaid(cards); }} />
      : kind === 'recruit' ? <Recruiting key={beat} g={g} me={me} onAct={setAct} onMarks={onMarks} />
        : kind === 'card' ? <CardPicker side={me} cards={cards} barred={barred} mine={t.known} chosen={card ?? null} onPick={(c) => setAct({ a: 'card', card: c })} />
          : kind && LISTED.has(kind) ? (
            <div className="choices">
              {legal.filter((a) => a.a === kind).map((a, i) => <button key={i} type="button" className="btn" aria-pressed={act === a} onClick={() => setAct(a)}>{listLabel(a)}</button>)}
            </div>
          ) : null;
  const told = act && describeAct(me, act);

  return (
    <>
      {/* A new box for each step: when a long list gives way to a short one, Safari may stay scrolled past its end and show nothing. */}
      <div key={`${beat} ${kind} ${ring}`} className="panel-body" data-testid="your-turn">
        {!kind && news}
        <p className="kicker">Your turn{g.dice[them].length > 0 && `. ${them === SH ? 'The Shadow has' : 'The Free Peoples have'} ${g.dice[them].length} ${g.dice[them].length === 1 ? 'die' : 'dice'} left`}</p>
        <h1>{kind ? label(KINDS.find((x) => x.k === kind)!, me) : die ? `Use your ${FACE_NAME[die]} die` : 'Which die do you use?'}</h1>
        <div className="dice-row-pick" role="group" aria-label="Your dice">
          {faces.map((f) => (
            <button key={f} type="button" aria-pressed={die === f} aria-label={`${FACE_NAME[f]}${dice.filter((d) => d === f).length > 1 ? `, ${dice.filter((d) => d === f).length} dice` : ''}`} onClick={() => reset(f)}>
              {dice.filter((d) => d === f).map((_, i) => <DieFace key={i} face={f} side={mine} label={false} />)}
            </button>
          ))}
        </div>
        {die && !kind && !ring && (
          <ul className="kinds">
            {kinds.map((x) => <li key={x.k}><button type="button" onClick={() => open(x.k)}><KindIcon d={x.d} />{label(x, me)}</button></li>)}
            {rings.length > 0 && <li><button type="button" onClick={() => setRing(true)}><KindIcon d="M12 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM12 2l3 3.5L12 9 9 5.5Z" />Change this die with an Elven Ring</button></li>}
          </ul>
        )}
        {ring && <div className="choices">{rings.map((c) => <button key={c.to} type="button" className="btn with-die" onClick={() => onAnswer(c)}><DieFace face={c.to} side={mine} size={30} label={false} />{FACE_NAME[c.to]}</button>)}</div>}
        {editor}
        {told && (PLAIN.has(kind!) || kind === 'card') && kind !== 'skip' && <div className="told">{told.lines.map((l) => <p key={l}>{l}</p>)}</div>}
        {wrong && <p className="warn" role="status">{wrong}</p>}
        {!kind && !ring && <div className="aid"><Hint t={t} beat={beat} onUse={onAnswer} onMarks={onMarks} say={(h) => {
          const c = h.answer as Choice, d = describeChoice(me, c);
          return <>{c.do === 'die' && <DieFace face={c.die} side={mine} size={30} />}<span><b>{d.title}</b>{d.lines.map((l) => <small key={l}>{l}</small>)}</span></>;
        }} />{hand}</div>}
        {!kind && reminder}
      </div>
      <footer className="panel-foot">
        {(kind || ring) && <button type="button" className="btn" onClick={() => reset(die)}>Back</button>}
        {!kind && !ring && canPass && <button type="button" className="btn" onClick={() => onAnswer({ do: 'pass' })}>Pass</button>}
        {kind && <button type="button" className="btn primary" disabled={!choice || !!wrong} onClick={() => onAnswer(choice, paid.length ? paid : card)}>{act ? sayDone(act) : 'Choose first'}</button>}
      </footer>
    </>
  );
}
const listLabel = (a: Act): string => a.a === 'draw' ? (a.pile === 0 ? 'Character deck' : 'Strategy deck') : a.a === 'diplomacy' ? nationName(a.nation) : a.a === 'envoy' ? who(a.who)
  : a.a === 'gandalf' ? regionName(a.region) : a.a === 'voice' ? (a.elites ? 'Two Regulars in Orthanc become Elites' : 'One Regular in every Isengard settlement') : a.a === 'dispel' ? `${CARDS[SH][a.card]!.name}${a.ring ? ', with an Elven Ring' : ''}` : a.a;
const sayDone = (a: Act): string => {
  switch (a.a) {
    case 'march': return a.moves.length > 1 ? 'Move both armies' : `Move to ${regionName(a.moves[0]!.to)}`;
    case 'attack': return a.from === a.to ? 'Fight' : `Attack ${regionName(a.to)}`;
    case 'card': return 'Play this card';
    case 'recruit': return 'Bring them in';
    case 'skip': return 'Set it aside';
    case 'minion': return `Place in ${regionName(a.region)}`;
    case 'dispel': return 'Remove it';
    case 'separate': return `Go to ${regionName(a.to)}`;
    default: return 'Done';
  }
};

// ---- armies ------------------------------------------------------------------------------------------------
function ArmyMoves({ g, me, kind, die, onAct, onMarks }: { g: Game; me: Side; kind: 'march' | 'attack'; die: Face; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const [done, setDone] = useState<March[]>([]);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [army, setArmy] = useState<Stack | null>(null);
  const alone = die === 'character', two = kind === 'march' && !alone && done.length === 0;

  const starts = useMemo(() => [...new Set((kind === 'march' ? marches(g, me) : attacks(g, me)).filter((x) => !alone || isLed(g, x.army)).map((x) => x.from))].filter((r) => !done.some((m) => m.from === r)), [g, kind, done]);
  const all = from === null ? null : (() => { const s = armyAt(g, me, from); return kind === 'attack' ? { ...able(s, (n) => atWar(g, n)), chars: s.chars } : able(s, () => true); })();
  const ends = useMemo(() => {
    if (from === null) return [];
    if (kind === 'attack') return [...new Set(attacks(g, me).filter((x) => x.from === from).map((x) => x.to))];
    return [...new Set(marches(g, me).filter((x) => x.from === from).map((x) => x.to))];
  }, [g, kind, from]);

  /** A siege is fought within one region: a button says so, as tapping the same place twice is hard to guess. */
  const walls = kind === 'attack' && from !== null && ends.includes(from), shutIn = walls && besieged(g, me, from);

  const choose = (r: number) => { setFrom(r); setTo(null); const s = armyAt(g, me, r); setArmy(kind === 'attack' ? { ...able(s, (n) => atWar(g, n)), chars: s.chars.slice() } : able(s, () => true)); };
  const aim = (r: number) => {
    setTo(r);
    // Troops of a nation at peace stay behind when the way leads over a border.
    if (kind === 'march' && army && from !== null && marchProblem(g, me, [{ from, to: r, army }])) {
      const fit = able(army, (n) => atWar(g, n) || NAT[r]! < 0 || NAT[r] === n);
      if (!marchProblem(g, me, [{ from, to: r, army: fit }])) setArmy(fit);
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
      side: sideName(me), arrows: [...done, ...(now ? [now] : [])].map((m) => [idOf(m.from), idOf(m.to)]),
      focus: from === null ? undefined : [idOf(from), ...ADJ[from]!.map(idOf)], key: `army-${kind}-${from}-${done.length}`,
      pick: (id) => { const r = at(id); if (from === null) choose(r); else aim(r); },
    });
  }, [from, to, army, done, starts, ends]);

  return (
    <div className="steps">
      {done.map((m, i) => <p key={i} className="done-step">{stackText(m.army)}: {regionName(m.from)} to {regionName(m.to)}</p>)}
      <p className="say">{from === null ? <>Tap the army {kind === 'attack' ? 'that attacks' : done.length ? 'that moves second' : 'that moves'}.</> : <><b>{regionName(from)}</b>{to === null ? (walls && ends.length === 1 ? '' : `. Now tap ${kind === 'attack' ? 'whom it attacks' : 'where it goes'}.`) : to === from ? (shutIn ? ': attacking the army outside the walls.' : ': storming the Stronghold.') : <> to <b>{regionName(to)}</b></>}</>}
        {from !== null && <button type="button" className="link" onClick={() => { setFrom(null); setTo(null); setArmy(null); }}>Other army</button>}</p>
      {walls && to === null && <button type="button" className="btn primary" onClick={() => aim(from!)}>{shutIn ? 'Attack the army outside the walls' : 'Storm the Stronghold'}</button>}
      {kind === 'attack' && from === null && starts.some((r) => g.siege[r] && !besieged(g, me, r)) && <p className="hint">To storm a Stronghold you besiege, tap your army around it.</p>}
      {from !== null && to === from && !shutIn && <p className="hint">You hit on a 6, for one round. Each Elite you turn into a Regular buys another round. To go on after that, attack again with another die.</p>}
      {from === null && alone && <p className="hint">With a Character die: one army with {me === SH ? 'a Nazgûl or Minion' : 'a Leader or Companion'}.</p>}
      {from === null && starts.length === 0 && <p className="hint">No army can do that now.</p>}
      {all && army && <ArmyEditor all={all} value={army} onChange={(s) => setArmy(copyStack(s))} />}
      {two && now && stackUnits(now.army) > 0 && !marchProblem(g, me, [now]) && <button type="button" className="btn" onClick={() => { setDone([now]); setFrom(null); setTo(null); setArmy(null); }}>Move a second army too</button>}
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
function Recruiting({ g, me, onAct, onMarks }: { g: Game; me: Side; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const [list, setList] = useState<Recruit[]>([]);
  const [at_, setAt] = useState<number | null>(null);
  const fits = (l: Recruit[]) => !problem(g, me, { a: 'recruit', list: l });
  const options = NATS[me].filter((n) => atWar(g, n)).flatMap((nation) => SETTLEMENTS[nation]!.flatMap((region) => (['regular', 'elite', 'leader'] as const).map((figure) => ({ figure, nation, region }))));
  const next = options.filter((o) => fits([...list, o]));
  const regions = [...new Set(next.map((o) => o.region))];
  useLayoutEffect(() => { onAct(list.length ? { a: 'recruit', list } : null); }, [list]);
  useLayoutEffect(() => {
    onMarks({ regions: regions.map(idOf), chosen: [...list.map((x) => idOf(x.region)), ...(at_ === null ? [] : [idOf(at_)])], key: 'recruit', pick: (id) => setAt(at(id)) });
  }, [list, at_]);
  const NAME = { regular: 'Regular', elite: 'Elite', leader: me === SH ? 'Nazgûl' : 'Leader' };
  return (
    <div className="steps">
      <p className="hint">One Elite, or two other figures in different places.</p>
      {list.map((x, i) => <p key={i} className="done-step">{NAME[x.figure]} ({nationName(x.nation)}) in {regionName(x.region)}<button type="button" className="link" onClick={() => { setList(list.filter((_, k) => k !== i)); setAt(null); }}>Remove</button></p>)}
      {regions.length > 0 && <p className="say">{at_ === null ? 'Tap a settlement.' : <>In <b>{regionName(at_)}</b>:</>}</p>}
      {at_ !== null && <div className="choices">{next.filter((o) => o.region === at_).map((o) => <button key={o.figure} type="button" className="btn" onClick={() => { setList([...list, o]); setAt(null); }}>{NAME[o.figure]}</button>)}</div>}
    </div>
  );
}

// ---- the Shadow's own actions --------------------------------------------------------------------------------------
/** Saruman, the Witch-king or the Mouth of Sauron enters the game. */
function Arrival({ g, onAct, onMarks }: { g: Game; onAct: (a: Act | null) => void; onMarks: (m: Marks) => void }) {
  const ready = [SARUMAN, WITCH_KING, MOUTH].filter((i) => minionRegions(g, i).length > 0);
  const [who_, setWho] = useState<number | null>(ready.length === 1 ? ready[0]! : null), regions = who_ === null ? [] : minionRegions(g, who_);
  const [to, setTo] = useState<number | null>(null), goal = regions.length === 1 ? regions[0]! : to;
  useLayoutEffect(() => { onAct(who_ !== null && goal !== null ? { a: 'minion', who: who_, region: goal } : null); }, [who_, goal]);
  useLayoutEffect(() => { onMarks({ regions: regions.map(idOf), chosen: goal === null ? [] : [idOf(goal)], key: `arrive-${who_}`, pick: (id) => setTo(at(id)) }); }, [who_, goal]);
  return (
    <div className="steps">
      <div className="chips">{ready.map((i) => <button key={i} type="button" className="chip" aria-pressed={who_ === i} onClick={() => { setWho(i); setTo(null); }}>{who(i)}</button>)}</div>
      {who_ !== null && <p className="say">{goal === null ? 'Tap where to place them.' : <>In <b>{regionName(goal)}</b></>}</p>}
      <p className="hint">You get one more Action die from next turn.</p>
    </div>
  );
}

// Asked of the rules, not of the list of suggestions: that is empty when the app sees no good place to go.
const canMove = (g: Game, me: Side, die: Face | null): boolean => me === SH && die !== null && usedAs(g, SH, die, { a: 'minions', nazgul: [] }) !== null
  && (g.chr[WITCH_KING]! >= 0 || g.chr[MOUTH]! >= 0 || Array.from({ length: RN }, (_, r) => r).some((r) => nazgulAt(g, r) > 0));
/** Two cards of the Free Peoples can be removed for one of your Army cards and one Character card. */
const removable = (t: Table): number[] => [POWER_TOO_GREAT, TOM_BOMBADIL].filter((c) => onTable(t.g, FP, c));
const ofType = (t: Table, type: 'army' | 'character'): number[] => t.possible().filter((c) => CARDS[SH][c]!.type === type);
const canPay = (t: Table): boolean => removable(t).length > 0 && ofType(t, 'army').length > 0 && ofType(t, 'character').length > 0;
function Price({ t, onAct }: { t: Table; onAct: (a: Act | null, cards: number[]) => void }) {
  const list = removable(t), [card, setCard] = useState<number | null>(list.length === 1 ? list[0]! : null), [army, setArmy] = useState<number | null>(null), [person, setPerson] = useState<number | null>(null);
  useLayoutEffect(() => { onAct(card !== null && army !== null && person !== null ? { a: 'dispel', card } : null, army !== null && person !== null ? [army, person] : []); }, [card, army, person]);
  return (
    <div className="steps">
      <div className="chips">{list.map((c) => <button key={c} type="button" className="chip" aria-pressed={card === c} onClick={() => setCard(c)}>{CARDS[FP][c]!.name}</button>)}</div>
      <p className="say">{army === null ? 'Which Army card do you discard?' : <>Discard <b>{CARDS[SH][army]!.name}</b><button type="button" className="link" onClick={() => setArmy(null)}>Change</button></>}</p>
      {army === null && <CardPicker key="army" side={SH} cards={ofType(t, 'army')} mine={t.known} chosen={null} onPick={setArmy} />}
      {army !== null && <p className="say">{person === null ? 'And which Character card?' : <>and <b>{CARDS[SH][person]!.name}</b><button type="button" className="link" onClick={() => setPerson(null)}>Change</button></>}</p>}
      {army !== null && person === null && <CardPicker key="person" side={SH} cards={ofType(t, 'character')} mine={t.known} chosen={null} onPick={setPerson} />}
    </div>
  );
}
