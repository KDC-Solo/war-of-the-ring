// The game in progress: what the Shadow does, what to change on your board, and what you must decide.

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { NATIONS, type Nation } from '../engine/regions';
import type { Figures } from '../engine/setup';
import type { March } from '../engine/game/army';
import type { Pick } from '../engine/game/ask';
import type { Skill } from '../engine/game/bot';
import { advanceProblem, combatFits, combatProblem, type Battle, type Loss } from '../engine/game/battle';
import { ADJ, FP, MINAS_TIRITH, SH, at, regionName, type Side } from '../engine/game/board';
import { BALROG, CARDS, COMBAT, DENETHORS_FOLLY, pileOf } from '../engine/game/cardlist';
import { cardProblem, customProblem, travelReach, type Host, type Travel } from '../engine/game/cards';
import { FACE_NAME, changes, describeChoice, idOf, items, movesOf, nationName, reason, tileText, who, yours, type Army, type Change, type Item } from '../engine/game/describe';
import { CHARACTERS, DIE, IN_FELLOWSHIP, armyAt, copyStack, emptyStack, onTable, stackUnits, victoryPoints, type Face, type Game, type Stack } from '../engine/game/state';
import { outcome, type Deed, type Outcome } from '../engine/game/outcome';
import type { Stop, Table } from '../engine/game/table';
import { boardView } from './boardView';
import { ActionPanel, type PanelProps } from './ActionPanel';
import { ArmyEditor } from './ArmyEditor';
import { ArmyRow } from './ArmyRow';
import { FellowshipRow } from './Fellowship';
import { COUNTER, NationsRow, RingCount, StepPicture } from './pictures';
import type { Marks } from './BoardMap';
import { CardPicker, type Barred } from './CardPicker';
import { AskCards, CardsButton, MyCards, type Page } from './MyCards';
import { SiegeRow } from './SiegeRow';
import { DieFace, Pips } from './dice';
import { Icon } from './icons';
import type { Play } from './usePlay';
import { Reminder } from './Guide';
import { TOPIC } from './guide';
import { Hint } from './Hint';
import { Flight, type Plan } from './Flight';
import type { Sitting } from './settings';

const sideCls = (s: Side) => (s === FP ? 'free' : 'shadow') as 'free' | 'shadow';

// ---- the state of the race, always in view ---------------------------------------------------------------------
export function Score({ g, me }: { g: Game; me: Side }) {
  const bar = (n: number, max: number, cls: string, label: string) => (
    <span className={`bar ${cls}`} role="img" aria-label={`${label}: ${n} of ${max}`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
  );
  const vs = Math.min(10, victoryPoints(g, SH)), vf = Math.min(4, victoryPoints(g, FP));
  return (
    <dl className="score" data-testid="score">
      <div><dt>Corruption <b>{g.corruption}</b>/12</dt><dd>{bar(g.corruption, 12, 'ring', 'Corruption')}</dd></div>
      <div><dt>{me === SH ? 'Your' : 'Shadow'} points <b>{vs}</b>/10</dt><dd>{bar(vs, 10, 'shadow', me === SH ? 'Your points' : 'Shadow points')}</dd></div>
      <div><dt>{me === SH ? 'Their' : 'Your'} points <b>{vf}</b>/4</dt><dd>{bar(vf, 4, 'free', me === SH ? 'Their points' : 'Your points')}</dd></div>
      <div><dt>{me === SH ? 'Your Elven Rings' : 'Elven Rings'} <b>{g.rings[me]}</b>{me === FP && '/3'}</dt><dd><RingCount mine={g.rings[FP]} theirs={g.rings[SH]} me={me} /></dd></div>
    </dl>
  );
}

// ---- news and board changes ----------------------------------------------------------------------------------------
export function NewsList({ list }: { list: Item[] }) {
  return (
    <ul className="news">
      {list.map((x, i) => (
        <li key={i} className={x.side === -1 ? 'plain' : sideCls(x.side)}>
          <span>{x.text}</span>
          {x.dice && <Pips target={x.target ?? 7} dice={x.dice} side={x.side === FP ? 'free' : 'shadow'} />}
          {x.faces && <span className="face-row">{x.faces.map((f, k) => <DieFace key={k} face={f as Face} side={x.side === FP ? 'free' : 'shadow'} size={30} />)}</span>}
        </li>
      ))}
    </ul>
  );
}
const Figs = ({ army, words = false }: { army: Army; words?: boolean }) => <>{(Object.entries(army) as [Nation, Figures][]).map(([n, f]) => <ArmyRow key={n} nation={n} f={f} words={words} named={words} />)}</>;
const Standing = ({ free, shadow, people }: { free: Army; shadow: Army; people: number[] }) => (
  <span className="todo-figs"><Figs army={free} /><Figs army={shadow} />{people.length > 0 && <span className="fig-words">{people.map(who).join(', ')}</span>}
    {!Object.keys(free).length && !Object.keys(shadow).length && !people.length && <span className="hint">empty</span>}</span>
);
/** One thing to do with your hands. */
const Do = ({ what, off, army, people = [] }: { what: string; off?: boolean; army: Army; people?: number[] }) => (
  <span className="by-hand"><em className={off ? 'away' : ''}>{what}</em><Figs army={army} words />{people.length > 0 && <span className="fig-words">{people.map(who).join(', ')}</span>}</span>
);
function Region({ x }: { x: Extract<Change, { c: 'region' }> }) {
  return (
    <><b>{regionName(x.region)}</b>
      {x.was && <span className="todo-was"><small>Before</small><Standing {...x.was} /></span>}
      {x.off && <Do what="Take off" off army={x.off} />}
      {x.on && <Do what="Put on" army={x.on} />}
      {x.notes?.map((n) => <small key={n} className="hint">{n}</small>)}
      {!x.later && <span className="todo-now">{(x.was || x.off || x.on) && <small>Now</small>}<Standing {...x} /></span>}</>
  );
}
const Trip = ({ x }: { x: Extract<Change, { c: 'move' }> }) => (
  <><Do what="Move" army={x.army} people={x.people} />
    <b className="route">{regionName(x.from)}<Icon name="next" size={18} /><span className="sr-only"> to </span>{regionName(x.to)}</b>
    {x.after.length > 0 && <span className="todo-after"><small>Now</small>{x.after.map((r) => <span key={r.region}><span>{regionName(r.region)}</span><Standing {...r} /></span>)}</span>}</>
);
const MARK: Record<Extract<Change, { c: 'say' }>['icon'], string> = {
  war: 'M4 4l13 13M20 4 7 17M15 19l4-4M9 19l-4-4', flag: 'M7 21V3h11l-3 4 3 4H7', ring: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z', person: 'M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6 20c0-5 2-7.5 6-7.5s6 2.5 6 7.5', card: 'M6 3h12v18H6Z',
  eye: 'M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7ZM12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z',
};
/** Tapping a place in a list shows it on the map; tapping it again goes back. */
export interface Spotting { spot: number | null; onSpot: (r: number) => void }
const Place = ({ r, spot, onSpot, children }: Spotting & { r: number; children: ReactNode }) => (
  <button type="button" aria-pressed={spot === r} title={`Show ${regionName(r)} on the map`} onClick={() => onSpot(r)}>
    <span className="todo-text">{children}</span>
    <svg className="pin" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden><path d="M12 21.5C8 16.5 5.5 13 5.5 9.5a6.5 6.5 0 0 1 13 0c0 3.5-2.5 7-6.5 12Z" /><circle cx="12" cy="9.5" r="2.3" /></svg>
  </button>
);
export function Board({ list, title, spot, onSpot }: { list: Change[]; title: string } & Spotting) {
  if (!list.length) return null;
  return (
    <section className="todo" data-testid="todo">
      <h2>{title}</h2>
      <ul>
        {list.map((x, i) => x.c === 'say'
          ? <li key={i}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={MARK[x.icon]} /></svg>{x.track ? <><span className="todo-text">{x.text} <small className="hint">On the counter: {COUNTER[NATIONS[x.track.nation]!]}.</small></span><StepPicture step={x.track} /></> : x.region === undefined ? <span>{x.text}</span> : <Place r={x.region} {...{ spot, onSpot }}>{x.text}</Place>}</li>
          : <li key={i} className="todo-region"><Place r={x.c === 'move' ? x.to : x.region} {...{ spot, onSpot }}>{x.c === 'move' ? <Trip x={x} /> : <Region x={x} />}</Place></li>)}
      </ul>
    </section>
  );
}

const Undone = ({ same }: { same: boolean }) => <p className="undone" role="status">{same ? 'You took back a step. Your board already matches.' : 'You took back a step. Check these places on your board.'}</p>;

// ---- what a move came to ----------------------------------------------------------------------------------------------
/** The first thing to read after a move. */
export const Result = ({ side, result, why }: { side: Side; result: Outcome | null | undefined; why?: string | null | undefined }) =>
  !result ? (why ? <p className="why">{why}</p> : null) : (
    <div className={`result ${sideCls(side)}`} data-testid="result"><strong>{result.title}</strong>{result.lines.map((l) => <span key={l}>{l}</span>)}{why && <i>{why}</i>}</div>
  );
/** Who did what, with which die. */
function Headline({ deed, me, small }: { deed: Deed; me: Side; small?: boolean }) {
  const { side, choice } = deed, mine = side === me, told = describeChoice(side, choice), act = choice.do === 'die' ? choice.act.a : null, they = side === SH ? 'The Shadow' : 'The Free Peoples', s = mine || side === FP ? '' : 's';
  // These are all in the list of changes, figure by figure.
  const listed = act === 'march' || act === 'minions' || act === 'recruit';
  const Title = small ? 'p' : 'h1';
  return (
    <div className={`headline ${sideCls(side)}`}>
      <p className="kicker">{mine ? 'You' : they}{choice.do === 'pass' ? '' : act === 'card' ? ` play${s} an Event card` : choice.do === 'die' ? ` use${s} a die` : ''}</p>
      <Title className="with-die headline-title">{choice.do === 'die' && <DieFace face={choice.die} side={sideCls(side)} size={38} />}<span>{mine ? yours(told.title) : told.title}</span></Title>
      {(!listed || small) && told.lines.map((l) => <p key={l}>{l}</p>)}
    </div>
  );
}
/** The dice and cards behind it. */
export function HowItWent({ list }: { list: Item[] }) {
  if (!list.length) return null;
  const title = list.some((x) => x.about === 'battle') ? 'How the battle went' : list.some((x) => x.about === 'hunt') ? 'How the Hunt went' : null;
  return <section className="how">{title && <h2>{title}</h2>}<NewsList list={list} /></section>;
}
/** First your own move, then the answer to it. */
const Steps = ({ me, at, onGo }: { me: Side; at: 1 | 2; onGo: (n: 1 | 2) => void }) => (
  <div className="two-steps" role="group" aria-label="Whose move">
    <button type="button" className={sideCls(me)} aria-pressed={at === 1} onClick={() => onGo(1)}>{at === 2 ? <Icon name="check" size={16} /> : <b>1</b>}Your move</button>
    <button type="button" className={sideCls(me === FP ? SH : FP)} aria-pressed={at === 2} onClick={() => onGo(2)}><b>2</b>{me === FP ? 'The Shadow’s move' : 'Their move'}</button>
  </div>
);
/** Where the armies of this action went, for the arrows. */
function track(deed: Deed): { lit: number[]; arrows: [string, string][] } {
  const told = describeChoice(deed.side, deed.choice), pairs = [...told.arrows, ...movesOf(deed.choice, deed.news).flatMap((m): [number, number][] => (m.side === deed.side ? [[m.from, m.to]] : []))];
  const arrows = [...new Map(pairs.map(([a, b]) => [`${a}>${b}`, [idOf(a), idOf(b)] as [string, string]])).values()];
  return { lit: [...told.from, ...told.to, ...pairs.flat()], arrows };
}
const placesOf = (list: Change[]) => list.flatMap((x) => (x.c === 'region' ? [x.region] : x.c === 'move' ? [x.from, x.to] : []));

// ---- the panel --------------------------------------------------------------------------------------------------------
export function PlayFlow({ play, onMarks, sitting, onGuide, onLearn, spot, onSpot }: Spotting & { onLearn: (page: string) => void; play: Play; onMarks: (m: Marks | null) => void; sitting: Sitting; onGuide: (chapter: string) => void }) {
  const t = play.table!, { beat } = play, s = t.stop, { back } = t.save, { deed } = t;
  // Your own move comes first, on a page of its own. After an undo there is only the board to put right.
  const own = back || s.type === 'over' ? null : t.own, [read, setRead] = useState<typeof own>(null), first = own !== null && read !== own;
  const { heard, news, board } = useMemo(() => {
    const fresh = t.news.slice(own?.cut ?? 0), k = fresh.findLastIndex((n) => n.n === 'choice' && n.side === t.them);
    return {
      // What happened before the app's action, and in it.
      heard: items(k < 0 ? [] : fresh.slice(0, k), t.me), news: items(fresh.slice(k + 1), t.me),
      board: [...changes(own?.to ?? t.before, t.g, t.me, movesOf(deed?.choice ?? null, deed?.news ?? t.news)), ...(back?.cards ?? []).map((c): Change => ({ c: 'say', icon: 'card', text: `Take ${CARDS[t.me][c]!.name} back into your hand.` }))],
    };
  }, [t, beat, own]);
  const [page, setPage] = useState<Page | null>(null);
  const hand = t.g.hands[t.me].length > 0 && <CardsButton t={t} onOpen={() => setPage('list')} />;
  const props: PanelProps = { t, beat, onAnswer: play.answer, onMarks, hand };
  const ask = sitting.asks && <AskCards t={t} onOpen={setPage} onSkip={play.skipCards} />;
  useEffect(() => () => onMarks(null), [onMarks]);
  // After the Shadow's move the board is matched there, so this is about your own.
  const topic = TOPIC[s.type === 'pick' ? s.q.why : s.type === 'dice' ? (s.q.type === 'action_dice' ? 'action_dice' : s.q.why) : s.type];
  const reminder = topic && <Reminder key={topic} me={t.me} topic={topic} sitting={sitting} onGuide={onGuide} onLearn={onLearn} />;
  const steps = own && deed && <Steps me={t.me} at={first ? 1 : 2} onGo={(n) => setRead(n === 1 ? null : own)} />;
  const recap = <>{steps}{heard.length > 0 && <NewsList list={heard} />}{deed && <Headline deed={deed} me={t.me} small />}{news.length > 0 && <NewsList list={news} />}{back && <Undone same={!board.length} />}<Board list={board} title={back ? 'Put your board back to this' : 'Your board now'} {...{ spot, onSpot }} />{ask}</>;
  // Cards drawn with your own move are asked about there, those of the next turn are not.
  const drew = own && own.to.piles[t.me].every((p, k) => p.length === t.g.piles[t.me][k]!.length);
  const g = first ? own.to : t.g;
  return (
    <>
      {page !== null && <MyCards t={t} page={page} onPage={setPage} onTell={play.tell} onCount={play.recount} onClose={() => setPage(null)} />}
      <Score g={g} me={t.me} />
      <FellowshipRow g={g} me={t.me} />
      <NationsRow g={g} />
      <SiegeRow g={g} me={t.me} />
      {play.trouble && <p className="warn" role="alert">{play.trouble}</p>}
      {first ? <MyMove key={`own-${beat}`} {...{ t, own, steps, onMarks, spot, onSpot }} ask={drew && ask} onNext={() => setRead(own)} />
        : s.type === 'rival' ? <RivalMove key={beat} {...props} deed={deed!} onBack={own ? () => setRead(null) : undefined} {...{ steps, heard, board, ask, spot, onSpot, reminder }} />
        : s.type === 'dice' ? <RollPanel key={beat} {...props} stop={s} onRoll={play.roll} recap={recap} reminder={reminder} />
          : s.type === 'over' ? <Over key={beat} t={t} onMarks={onMarks} recap={recap} onNew={play.end} />
            : s.q.why === 'action' ? <ActionPanel {...props} news={recap} reminder={reminder} />
              : <Question key={beat} {...props} q={s.q} recap={recap} reminder={reminder} />}
    </>
  );
}

function MyMove({ t, own, steps, ask, onNext, onMarks, spot, onSpot }: Spotting & { t: Table; own: NonNullable<Table['own']>; steps: ReactNode; ask: ReactNode; onNext: () => void; onMarks: (m: Marks) => void }) {
  const { me } = t, { board, went } = useMemo(() => ({ board: changes(own.before, own.to, me, movesOf(own.choice, own.news)), went: items(own.news, me) }), [own]);
  useLayoutEffect(() => {
    const { lit, arrows } = track(own);
    onMarks({ regions: [...new Set([...lit, ...(arrows.length ? [] : placesOf(board))])].map(idOf), side: sideCls(me), arrows, key: 'my-move', view: boardView(own.to) });
  }, [own]);
  return (
    <>
      <div className="panel-body" data-testid="my-move">
        {steps}
        <Headline deed={own} me={me} />
        <Result side={me} result={outcome(own, me)} />
        {board.length ? <Board list={board} title="Change your board to match" {...{ spot, onSpot }} /> : <p className="hint">Nothing else changes on your board.</p>}
        {ask}
        <HowItWent list={went} />
      </div>
      <footer className="panel-foot"><button type="button" className="btn primary" onClick={onNext}>{!t.deed ? (board.length ? 'Board matches, go on' : 'Go on') : me === FP ? 'Done. What does the Shadow do?' : 'Done. What do they do?'}</button></footer>
    </>
  );
}

function RivalMove({ t, beat, onAnswer, onMarks, hand, ask, deed, steps, heard, board, reminder, spot, onSpot, onBack }: PanelProps & Spotting & { onBack: (() => void) | undefined; deed: Deed; steps: ReactNode; heard: Item[]; ask: ReactNode; board: Change[]; reminder: ReactNode }) {
  const them = t.them, why = reason(deed.from, t.g, them, t.me);
  useLayoutEffect(() => {
    const { lit, arrows } = track(deed);
    onMarks({ regions: [...new Set([...lit, ...(arrows.length ? [] : placesOf(board))])].map(idOf), side: sideCls(them), arrows, key: `rival-${beat}` });
  }, [beat]);
  return (
    <>
      <div className="panel-body" data-testid="rival-move">
        {steps}
        {heard.length > 0 && <NewsList list={heard} />}
        <Headline deed={deed} me={t.me} />
        <Result side={them} result={outcome(deed, t.me)} why={why} />
        {t.save.back && <Undone same={!board.length} />}
        <Board list={board} title="Change your board to match" {...{ spot, onSpot }} />
        {ask}
        <HowItWent list={items(deed.news, t.me)} />
        {hand}
        {reminder}
      </div>
      <footer className="panel-foot">{onBack && <button type="button" className="btn" onClick={onBack}>Back</button>}<button type="button" className="btn primary" onClick={() => onAnswer(null)}>{board.length ? 'Board matches, go on' : 'Go on'}</button></footer>
    </>
  );
}

function RollPanel({ t, beat, onAnswer, onMarks, stop, onRoll, recap, reminder }: PanelProps & { stop: Extract<Stop, { type: 'dice' }>; onRoll: () => void; recap: ReactNode; reminder: ReactNode }) {
  const { q } = stop, action = q.type === 'action_dice', me = t.me, mine = sideCls(me), g = t.g;
  const [got, setGot] = useState<(Face | number)[]>([]);
  useLayoutEffect(() => { onMarks({ regions: [], key: `roll-${beat}`, focus: undefined }); }, [beat]);
  const why = action ? 'Roll your Action dice' : { battle: 'Roll your attack', reroll: 'Leader re-roll: roll your misses again', combat_card: 'Roll for your Combat card', event: 'Roll for your card', hunt: 'Roll to hunt the Fellowship', hunt_reroll: 'Your servants are near: roll again', tile: '' }[q.why];
  const need = !action && (q.why === 'hunt' || q.why === 'hunt_reroll') ? Math.max(2, 6 - g.huntFp) : null;
  const faces: readonly (Face | number)[] = action ? [...new Set(DIE[me])] : [1, 2, 3, 4, 5, 6];
  return (
    <>
      <div className="panel-body" data-testid="roll">
        {recap}
        <p className="kicker">{q.count} {action ? (me === SH ? 'red Action' : 'blue Action') : 'Combat'} {q.count === 1 ? 'die' : 'dice'}</p>
        <h1>{why}</h1>
        {need !== null && <p>{need === 6 ? 'A 6' : `${need} or more`} finds it.</p>}
        <p className="hint">Tap what your dice show, or let the app roll.</p>
        <div className="face-keys">
          {faces.map((f) => (
            <button key={f} type="button" disabled={got.length >= q.count} aria-label={typeof f === 'number' ? String(f) : FACE_NAME[f]} onClick={() => setGot([...got, f])}>
              {typeof f === 'number' ? <b className={`pip ${mine}`}>{f}</b> : <><DieFace face={f} side={mine} label={false} /><small>{FACE_NAME[f]}</small></>}
            </button>
          ))}
        </div>
        <div className="got" aria-live="polite">
          {Array.from({ length: q.count }, (_, i) => {
            const f = got[i];
            return f === undefined ? <span key={i} className="slot" /> : (
              <button key={i} type="button" aria-label={`Remove ${typeof f === 'number' ? f : FACE_NAME[f]}`} onClick={() => setGot(got.filter((_, k) => k !== i))}>{typeof f === 'number' ? <b className={`pip ${mine}`}>{f}</b> : <DieFace face={f} side={mine} label={false} />}</button>
            );
          })}
        </div>
        {reminder}
      </div>
      <footer className="panel-foot">
        <button type="button" className={`btn${got.length ? '' : ' primary'}`} onClick={onRoll}>Roll for me</button>
        {got.length > 0 && <button type="button" className="btn primary" disabled={got.length < q.count} onClick={() => onAnswer(got)}>{got.length < q.count ? `${q.count - got.length} more` : 'Use these'}</button>}
      </footer>
    </>
  );
}

function Over({ t, onMarks, recap, onNew }: { t: Table; onMarks: (m: Marks | null) => void; recap: ReactNode; onNew: () => void }) {
  const g = t.g, won = g.winner === t.me;
  useLayoutEffect(() => { onMarks({ regions: [], key: 'over' }); }, []);
  const [title, text] = {
    ring: ['The Ring is destroyed', 'The Ring-bearers reached the Crack of Doom. Middle-earth is free.'],
    free_conquest: ['Sauron is driven out', 'The Free Peoples hold enough of the Shadow’s Strongholds and cities.'],
    corruption: ['The Ring has won', 'Twelve Corruption: the Ring-bearers could carry it no further.'],
    shadow_conquest: ['Middle-earth has fallen', 'The Shadow holds ten points of cities and Strongholds.'], '': ['The game is over', ''],
  }[g.won] as [string, string];
  return (
    <>
      <div className="panel-body" data-testid="over"><p className="kicker">{won ? 'You win' : 'You lose'}, after {g.turn} turns</p><h1>{title}</h1><p>{text}</p>
        {t.me === SH && <p>Your opponent was <b>{t.style.name}</b>, who {t.style.does}.</p>}{recap}</div>
      <footer className="panel-foot"><button type="button" className="btn primary" onClick={onNew}>Finish this game</button></footer>
    </>
  );
}

// ---- every other question --------------------------------------------------------------------------------------------------
interface Option { label: ReactNode; value: unknown; region?: number; key: string }
const lossText = (l: Loss): string => `${{ regular: 'A Regular dies', reduce: 'An Elite becomes a Regular', elite: 'An Elite dies (2 hits)' }[l.how]} (${nationName(l.nation)})`;

/** What a question asks, and how each answer reads. */
function wording(q: Pick, g: Game): { title: string; hint?: string; label: (o: unknown) => ReactNode; region?: (o: unknown) => number } {
  const yes = (a: string, b: string) => (o: unknown) => (o ? a : b), region = (o: unknown) => o as number, place = (o: unknown) => regionName(o as number);
  const b = q.about as Battle, about = q.about as Record<string, number>;
  switch (q.why) {
    case 'declare': return { title: 'Declare the Fellowship?', hint: `It can have gone up to ${g.progress} ${g.progress === 1 ? 'region' : 'regions'} from ${regionName(g.region)}. In one of your cities or Strongholds it heals 1 Corruption and wakes the nation.`, label: (o) => (o === -1 ? 'Stay hidden' : place(o)), region };
    case 'guide': return { title: 'Who is the Guide?', label: (o) => (o === g.guide ? `Keep ${who(g.guide)}` : who(o as number)) };
    case 'enter_mordor': return { title: 'Enter Mordor now?', label: yes('Enter Mordor', 'Wait here') };
    case 'guide_ability': return { title: `${who(about.guide!)} can soften the blow`, hint: `${about.damage} Hunt damage. ${about.guide === -1 ? 'Gollum reveals the Fellowship to take 1 less.' : 'Leaves the Fellowship to take 1 less.'}`, label: yes('Yes, 1 less damage', 'No') };
    case 'hunt_casualty': return { title: `${q.about as number} Hunt damage`, hint: 'A Companion takes damage equal to their Level. The rest becomes Corruption.', label: (o) => ({ ring: 'Use the Ring: take it all as Corruption', guide: `Lose the Guide, ${who(g.guide)}`, random: 'Lose a Companion by lot' })[o as 'ring'] };
    case 'revealed_at': return { title: 'Revealed! Where is the Fellowship?', hint: 'Not in one of your own cities or Strongholds. Each Shadow Stronghold on the way means another Hunt tile.', label: (o) => { const j = o as { to: number; strongholds: number }; return `${regionName(j.to)}${j.strongholds ? ` (${j.strongholds} more ${j.strongholds > 1 ? 'tiles' : 'tile'})` : ''}`; }, region: (o) => (o as { to: number }).to };
    case 'separated_to': return { title: `Where does ${who(q.about as number)} go?`, label: place, region };
    case 'into_siege': return { title: `${regionName(b.to)}: fight or fall back?`, hint: 'Inside the Stronghold five units fit, and the enemy hits only on 6.', label: yes('Fall back into the Stronghold', 'Fight in the field') };
    case 'white_rider': return { title: 'The White Rider', hint: 'Gandalf can give up his Leadership to cancel all Nazgûl Leadership in this battle.', label: yes('Yes, silence the Nazgûl', 'No') };
    case 'casualty': return { title: `You take ${about.hits} ${about.hits === 1 ? 'hit' : 'hits'} in ${regionName(about.region!)}`, hint: 'Choose what you lose.', label: (o) => lossText(o as Loss) };
    case 'press_on': return { title: b.kind === 'siege' ? 'Storm on?' : 'Press on?', hint: b.kind === 'siege' ? 'Another round costs you: an Elite becomes a Regular. If you stop, the siege goes on, and you can attack again with another die.' : 'If you go on, the enemy may retreat.', label: (o) => (o === null || o === false ? 'Stop the attack' : o === true ? 'Fight another round' : `Go on: ${lossText(o as Loss)}`) };
    case 'retreat': return { title: `Retreat from ${regionName(b.to)}?`, label: (o) => (o === -1 ? (b.round > 1 || b.army ? 'Stand and fight' : 'Into the Stronghold') : place(o)), region };
    case 'hero': return { title: 'Whose Leadership do you give up?', label: (o) => who(o as number) };
    case 'slay': case 'heroic_death': return { title: q.why === 'slay' ? 'Whom do you slay?' : 'Heroic Death: who falls?', label: (o) => { const x = o as { leader?: number; character?: number } | null; return !x ? 'Nobody' : x.character !== undefined ? who(x.character) : x.leader === 6 ? 'A Nazgûl' : `A ${nationName(x.leader!)} Leader`; } };
    case 'use_table_card': return { title: `Use ${CARDS[q.side][q.about as number]!.name}?`, hint: CARDS[q.side][q.about as number]!.does, label: yes('Use it now', 'Keep it') };
    case 'hunt_card': return { title: `Hunt tile: ${tileText(about.tile!)}`, hint: `${about.damage} damage. You may use one card from the table.`, label: (o) => ((o as number) < 0 ? 'Use none' : CARDS[FP][o as number]!.name) };
    case 'hunt_dice': return { title: 'How many dice do you set aside to hunt?', hint: 'They are not rolled. They stay in the Hunt Box this turn, and every Eye you roll joins them.', label: (o) => ((o as number) === 0 ? 'None' : `${o as number}`) };
    case 'sorcerer': return { title: 'Sorcerer', hint: 'The Witch-king lets you draw a card, because you played one in the first round.', label: yes('Draw a card', 'No') };
    case 'silence': return { title: 'Words of Power: which Companion?', hint: 'Their Leadership and abilities are lost this round.', label: (o) => who(o as number) };
    case 'forfeit': return { title: 'How much Nazgûl Leadership do you give up?', hint: 'The Free Peoples roll one die less for each.', label: (o) => `${o as number}` };
    case 'sacrifice': return { title: 'How many hits do you take yourself?', hint: 'The more you take, the harder you strike.', label: (o) => ((o as number) === 0 ? 'None' : `${o as number}`) };
    case 'strip_card': return { title: 'Take a card from the Free Peoples?', label: (o) => ((o as number) === -2 ? 'No' : (o as number) === -1 ? 'A random Character card from their hand' : `${CARDS[FP][o as number]!.name}, from the table`) };
    case 'draw_from': return { title: 'The Palantír shows you a card', hint: 'From which deck do you draw?', label: (o) => (o === 0 ? 'Character deck' : 'Strategy deck') };
    case 'card_die': return { title: 'Turn a die into an Eye?', hint: 'Up to three.', label: (o) => (o === null ? 'No more' : FACE_NAME[o as Face]) };
    case 'guide_draw': return { title: 'Gandalf is the Guide', hint: `You may draw a ${pileOf(q.about as number) === 0 ? 'Character' : 'Strategy'} card.`, label: yes('Draw a card', 'No') };
    case 'discard': return { title: 'You hold more than six cards', hint: 'Choose a card to discard.', label: (o) => `A ${pileOf(o as number) === 0 ? 'Character' : 'Strategy'} card` };
    case 'card_region': return { title: 'Choose a region', label: place, region };
    case 'card_nation': return { title: 'Choose a nation', label: (o) => nationName(o as number) };
    case 'card_unit': return { title: 'Choose a figure', label: (o) => { if (typeof o === 'string') return `${o === 'elite' ? 'An Elite' : 'A Regular'} in ${regionName(about.region!)}`; const x = o as { region: number; figure: string }; return `${{ reg: 'Regular', eli: 'Elite', ldr: 'Leader' }[x.figure as 'reg']} in ${regionName(x.region)}`; } };
    case 'card_option': return { title: typeof q.options[0] === 'number' ? 'How many units?' : 'Your choice', label: (o) => (typeof o === 'string' ? ({ hunt: 'Roll for the Hunt', strip: 'Take a card from their table', move: 'Move the Nazgûl', recruit: 'Bring two Nazgûl to the Witch-king' })[o as 'hunt'] : typeof o === 'number' ? (o ? `${o} ${o === 1 ? 'unit' : 'units'}` : 'None') : typeof q.about === 'number' && g.chr[q.about]! >= 0 ? (o ? `${who(q.about)} comes along` : `${who(q.about)} stays`) : typeof q.about === 'number' ? (o ? `Lose ${who(q.about)}` : `Take ${[3, 3, 2, 2, 2, 1, 1][q.about]} Corruption`) : o ? 'Yes' : 'No') };
    default: return { title: 'Your choice', label: (o) => (o === null || o === -1 ? 'Nothing' : typeof o === 'number' ? who(o) : String(o)) };
  }
}

function Question({ t, beat, q, onAnswer, onMarks, hand, recap: before, reminder }: PanelProps & { q: Pick; recap: ReactNode; reminder: ReactNode }) {
  const g = t.g, recap = before;
  if (q.why === 'combat_card' || q.why === 'next_card') return <CardQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'card_companions' && q.options.some((o) => typeof o === 'object' && o !== null)) return <GroupQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'card_army' && !q.about) return <SpellQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'card_army') return <ArmyQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'card_nazgul') return <FlightQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'advance') return <AdvanceQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  if (q.why === 'discard') return <DiscardQuestion {...{ t, beat, q, onAnswer, onMarks, hand, recap }} />;
  const w = wording(q, g), seen = new Set<string>();
  const options: Option[] = q.options.flatMap((value) => {
    const label = w.label(value), key = `${label as string}`;
    // Cards the app cannot see look alike: show each kind once.
    if (seen.has(key)) return [];
    seen.add(key);
    const r = w.region?.(value);
    return [{ label, value, key, ...(r !== undefined && r >= 0 ? { region: r } : {}) }];
  });
  const more = <><div className="aid">{options.length > 1 && <Hint t={t} beat={beat} onUse={onAnswer} say={(h) => w.label(h.answer)} />}{hand}</div>{reminder}</>;
  return <Choose key={beat} {...{ beat, onAnswer, onMarks, recap, options, more }} title={w.title} {...(w.hint ? { hint: w.hint } : {})} />;
}

/** A list of answers. Those that are places can be tapped on the map as well. */
function Choose({ beat, title, hint, options, onAnswer, onMarks, recap, more }: { more: ReactNode; beat: number; title: string; hint?: string; options: Option[]; onAnswer: (a: unknown) => void; onMarks: (m: Marks) => void; recap: ReactNode }) {
  const places = options.filter((o) => o.region !== undefined), [chosen, setChosen] = useState<Option | null>(null), others = options.filter((o) => o.region === undefined);
  useLayoutEffect(() => {
    onMarks({ regions: places.map((o) => idOf(o.region!)), chosen: chosen ? [idOf(chosen.region!)] : [], key: `ask-${beat}`, ...(places.length ? {} : { focus: undefined }), pick: (id) => setChosen(places.find((o) => o.region === at(id)) ?? null) });
  }, [chosen]);
  return (
    <>
      <div className="panel-body" data-testid="question">
        {recap}
        <h1>{title}</h1>
        {hint && <p>{hint}</p>}
        <div className="choices">{others.map((o) => <button key={o.key} type="button" className="btn" onClick={() => onAnswer(o.value)}>{o.label}</button>)}</div>
        {places.length > 0 && <p className="say">{chosen ? <b>{chosen.label}</b> : 'Tap a lit region on the map, or choose here:'}</p>}
        {places.length > 0 && <div className="choices small">{places.map((o) => <button key={o.key} type="button" className="btn" aria-pressed={chosen === o} onClick={() => setChosen(o)}>{o.label}</button>)}</div>}
        {more}
      </div>
      {places.length > 0 && <footer className="panel-foot"><button type="button" className="btn primary" disabled={!chosen} onClick={() => onAnswer(chosen!.value)}>{chosen ? <>Choose {chosen.label}</> : 'Choose a region'}</button></footer>}
    </>
  );
}

/** Too many cards. Those the app was told about have a name; the others it can only tell by their deck. */
function DiscardQuestion({ t, beat, q, onAnswer, onMarks, hand, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  const w = wording(q, t.g), held = t.g.hands[t.me];
  // The hand may have been told since the question was asked, so look at the hand and not at the question.
  const options: Option[] = [
    ...t.known.map((c) => ({ label: CARDS[t.me][c]!.name, value: c, key: `known-${c}` })),
    ...[0, 1].flatMap((p) => { const c = held.find((x) => pileOf(x) === p && !t.known.includes(x)); return c === undefined ? [] : [{ label: t.known.length ? `${w.label(c) as string} the app does not know` : w.label(c), value: c, key: `deck-${p}` }]; }),
  ];
  const send = (a: unknown) => (t.known.includes(a as number) ? onAnswer(a, a as number) : onAnswer(a));
  const more = <div className="aid">{t.unknown[0] + t.unknown[1] === 0 && <Hint t={t} beat={beat} onUse={send} say={(h) => <span>Discard <b>{CARDS[t.me][h.answer as number]!.name}</b></span>} />}{hand}</div>;
  return <Choose {...{ beat, onMarks, recap, options, more }} title={w.title} {...(w.hint ? { hint: w.hint } : {})} onAnswer={send} />;
}

function CardQuestion({ t, beat, q, onAnswer, onMarks, hand, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  const me = t.me, combat = q.why === 'combat_card', b = combat ? (q.about as { battle: Battle; facing: number }) : null;
  const [card, setCard] = useState<number | null>(null);
  const { cards, barred: not } = useMemo(() => {
    const real = t.possible(), cards: number[] = [], barred: Barred[] = [];
    // The Balrog can also be played from the table.
    if (combat && me === SH && onTable(t.g, SH, BALROG)) real.push(BALROG);
    for (const card of real) {
      const why = combat ? combatProblem(t.g, b!.battle, me, CARDS[me][card]!.combat) : pileOf(card) === 0 ? cardProblem(t.g, FP, card) : 'Only a Character card can follow here.';
      if (why) barred.push({ card, why }); else cards.push(card);
    }
    return { cards, barred };
  }, [beat]);
  // The rules may forbid any card at all here.
  const barred = combat && me === FP && barredHere(t.g, b!.battle);
  useLayoutEffect(() => { onMarks({ regions: b ? [idOf(b.battle.to)] : [], ...(b && { side: sideCls(b.battle.attacker) }), ...(b && b.battle.from !== b.battle.to ? { arrows: [[idOf(b.battle.from), idOf(b.battle.to)]] } : {}), key: `cards-${beat}` }); }, [beat]);
  return (
    <>
      <div className="panel-body" data-testid="combat">
        {recap}
        {b && <p className="kicker">Battle at {regionName(b.battle.to)}, round {b.battle.round}</p>}
        <h1>{combat ? 'Play a Combat card?' : 'Play another Character card?'}</h1>
        {b && b.facing >= 0 && <p>{me === FP ? 'The Shadow has' : 'The Free Peoples have'} put down a <b>{b.facing === 0 ? 'Character' : 'Strategy'}</b> card, face down.</p>}
        {barred ? <p className="hint">You cannot play Combat cards here now.</p> : <CardPicker side={me} cards={cards} barred={not} mine={t.known} combat={combat} chosen={card} onPick={setCard} />}
        <div className="aid">{!barred && t.known.length > 0 && <Hint t={t} beat={beat} onUse={(a, c) => onAnswer(a, c)} say={(h) => { const c = h.answer as number; return c < 0 ? 'Play no card' : <span><b>{combat ? CARDS[me][c]!.combat : CARDS[me][c]!.name}</b>{combat && <small>{COMBAT[CARDS[me][c]!.combat].does}</small>}</span>; }} />}{hand}</div>
      </div>
      <footer className="panel-foot">
        <button type="button" className={`btn${card === null ? ' primary' : ''}`} onClick={() => onAnswer(-1)}>No card</button>
        {card !== null && <button type="button" className="btn primary" onClick={() => (t.g.table[me].includes(card) ? onAnswer(card) : onAnswer(card, card))}>Play {combat ? CARDS[me][card]!.combat : CARDS[me][card]!.name}</button>}
      </footer>
    </>
  );
}

/** Companions who go with a card: any number who start together. Then where. */
function GroupQuestion({ t, q, beat, onAnswer, onMarks, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  const how = q.about as Travel, g = t.g;
  const people = CHARACTERS.flatMap((_, i) => (travelReach(g, how, [i]).length ? [i] : [])), [chars, setChars] = useState<number[]>([]), [to, setTo] = useState<number | null>(null);
  // On the Mordor Track there is nowhere to go: they leave the game.
  const ends = chars.length ? travelReach(g, how, chars) : [], gone = ends.length === 1 && ends[0]! < 0, goal = gone ? ends[0]! : to !== null && ends.includes(to) ? to : null;
  const from = chars.length ? g.chr[chars[0]!]! : null, start = from === IN_FELLOWSHIP ? g.region : from;
  useLayoutEffect(() => {
    onMarks({ regions: ends.filter((r) => r >= 0).map(idOf), chosen: goal === null || goal < 0 ? [] : [idOf(goal)], arrows: goal !== null && goal >= 0 && start !== null && start !== goal ? [[idOf(start), idOf(goal)]] : [], key: `group-${beat}-${chars.join()}`, pick: (id) => setTo(at(id)) });
  }, [chars, to]);
  const toggle = (i: number) => { setTo(null); setChars(chars.includes(i) ? chars.filter((c) => c !== i) : chars.length && g.chr[chars[0]!] !== g.chr[i] ? [i] : [...chars, i]); };
  return (
    <>
      <div className="panel-body" data-testid="question">
        {recap}
        <h1>Which Companions go?</h1>
        <p className="say">{chars.length === 0 ? 'Choose one or more who start together.' : gone ? 'In Mordor they can only leave the game.' : goal === null ? 'Now tap where they go.' : <>To <b>{regionName(goal)}</b></>}</p>
        <div className="chips">{people.map((i) => <button key={i} type="button" className="chip" aria-pressed={chars.includes(i)} onClick={() => toggle(i)}>{who(i)}<small>{g.chr[i] === IN_FELLOWSHIP ? 'In the Fellowship' : regionName(g.chr[i]!)}</small></button>)}</div>
      </div>
      <footer className="panel-foot">
        {q.options.includes(null) && <button type="button" className="btn" onClick={() => onAnswer(null)}>Nobody else</button>}
        <button type="button" className="btn primary" disabled={goal === null} onClick={() => onAnswer({ chars, to: goal })}>{goal !== null && goal >= 0 ? `Go to ${regionName(goal)}` : 'Go'}</button>
      </footer>
    </>
  );
}

/** Armies a card can move or send to battle: tap one, then its goal, then choose exactly who goes. */
function ArmyQuestion({ t, q, beat, onAnswer, onMarks, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  type Move = (March & { path?: undefined }) | { from: number; army: Stack; path: number[]; to?: undefined };
  const g = t.g, me = t.me, moves = q.options.filter((o) => typeof o === 'object' && o !== null) as Move[], goal = (m: Move) => m.path ? m.path[m.path.length - 1]! : m.to!;
  const [from, setFrom] = useState<number | null>(null), [to, setTo] = useState<number | null>(null), [army, setArmy] = useState<Stack | null>(null);
  const starts = [...new Set(moves.map((m) => m.from))], ends = [...new Set(moves.filter((m) => m.from === from).map(goal))];
  const like = moves.find((m) => m.from === from && goal(m) === to) ?? null;
  const chosen = like && army ? { ...like, army } : null, wrong = chosen ? customProblem(g, q.about, chosen) : null;
  const aim = (r: number) => { setTo(r); setArmy(copyStack(moves.find((m) => m.from === from && goal(m) === r)!.army)); };
  useLayoutEffect(() => {
    onMarks({ regions: (from === null ? starts : ends).map(idOf), chosen: [from, to].flatMap((r) => (r === null ? [] : [idOf(r)])), side: sideCls(me), arrows: from !== null && to !== null && from !== to ? [[idOf(from), idOf(to)]] : [],
      focus: from === null ? undefined : [idOf(from), ...ADJ[from]!.map(idOf), ...ends.map(idOf)], key: `army-${beat}-${from}`, pick: (id) => { if (from === null) setFrom(at(id)); else aim(at(id)); } });
  }, [from, to]);
  return (
    <>
      <div className="panel-body" data-testid="question">
        {recap}
        <h1>{(q.about as Host).how === 'attack' ? 'Which army attacks?' : (q.about as Host).how === 'fleet' ? 'Who sails from Umbar?' : 'Which army?'}</h1>
        {q.options.length <= 2 && q.options.includes('move') && <p>No army with that figure can attack now, but one can move.</p>}
        <p className="say">{from === null ? 'Tap an army.' : <><b>{regionName(from)}</b>{to === null ? '. Now tap where it goes.' : <> to <b>{regionName(to)}</b></>}<button type="button" className="link" onClick={() => { setFrom(null); setTo(null); setArmy(null); }}>Other army</button></>}</p>
        {from !== null && army && <ArmyEditor all={armyAt(g, me, from)} value={army} onChange={setArmy} />}
        {wrong && <p className="warn" role="status">{wrong}</p>}
      </div>
      <footer className="panel-foot">
        {q.options.includes(null) && <button type="button" className="btn" onClick={() => onAnswer(null)}>No army</button>}
        {q.options.includes('move') && <button type="button" className="btn" onClick={() => onAnswer('move')}>Move instead</button>}
        <button type="button" className="btn primary" disabled={!chosen || !!wrong} onClick={() => onAnswer(chosen)}>{to !== null ? `${from === to ? 'Storm' : 'Go to'} ${regionName(to)}` : 'Choose an army'}</button>
      </footer>
    </>
  );
}

/** Nazgûl with one army cast spells at another nearby. */
function SpellQuestion({ q, beat, onAnswer, onMarks, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  const list = q.options as { from: number; to: number }[], [pick, setPick] = useState(list[0]!);
  useLayoutEffect(() => { onMarks({ regions: [...new Set(list.map((x) => idOf(x.to)))], chosen: [idOf(pick.to)], side: 'shadow', arrows: pick.from === pick.to ? [] : [[idOf(pick.from), idOf(pick.to)]], key: `spell-${beat}`, pick: (id) => setPick(list.find((x) => x.to === at(id)) ?? pick) }); }, [pick]);
  return (
    <>
      <div className="panel-body" data-testid="question">
        {recap}
        <h1>Which army do your Nazgûl strike?</h1>
        <div className="choices">{list.map((x) => <button key={`${x.from}-${x.to}`} type="button" className="btn" aria-pressed={pick === x} onClick={() => setPick(x)}>{x.from === x.to ? regionName(x.to) : `${regionName(x.to)}, from ${regionName(x.from)}`}</button>)}</div>
      </div>
      <footer className="panel-foot"><button type="button" className="btn primary" onClick={() => onAnswer(pick)}>Strike {regionName(pick.to)}</button></footer>
    </>
  );
}

function FlightQuestion({ t, beat, onAnswer, onMarks, recap }: PanelProps & { recap: ReactNode; q: Pick }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  return (
    <>
      <div className="panel-body" data-testid="question">{recap}<h1>Move your Nazgûl</h1><Flight key={beat} g={t.g} onChange={setPlan} onMarks={onMarks} /></div>
      <footer className="panel-foot">
        <button type="button" className={`btn${plan ? '' : ' primary'}`} onClick={() => onAnswer(null)}>None move</button>
        {plan && <button type="button" className="btn primary" onClick={() => onAnswer(plan)}>Fly</button>}
      </footer>
    </>
  );
}

/** You won the field: who moves in? */
function AdvanceQuestion({ q, beat, onAnswer, onMarks, recap }: PanelProps & { q: Pick; recap: ReactNode }) {
  const b = q.about as Battle, [going, setGoing] = useState<Stack>(() => copyStack(q.options[0] as Stack)), wrong = advanceProblem(b.army, going);
  useLayoutEffect(() => { onMarks({ regions: [idOf(b.to)], side: sideCls(b.attacker), arrows: [[idOf(b.from), idOf(b.to)]], focus: [idOf(b.from), idOf(b.to)], key: `advance-${beat}` }); }, [beat]);
  return (
    <>
      <div className="panel-body" data-testid="question">
        {recap}
        <h1>{regionName(b.to)} is open: move in?</h1>
        <p>Choose who moves in. The others stay in {regionName(b.from)}.</p>
        <ArmyEditor all={b.army} value={going} onChange={setGoing} />
        {wrong && <p className="warn" role="status">{wrong}</p>}
      </div>
      <footer className="panel-foot">
        <button type="button" className="btn" onClick={() => onAnswer(emptyStack())}>Stay</button>
        <button type="button" className="btn primary" disabled={!!wrong || stackUnits(going) === 0} onClick={() => onAnswer(going)}>Move in</button>
      </footer>
    </>
  );
}

/** Before the first turn: how it works, and off you go. */
const SKILL_TEXT: [Skill, string, string][] = [
  ['easy', 'Easy', 'It often misjudges its moves. Good for learning the game.'],
  ['normal', 'Normal', 'It makes some mistakes.'],
  ['hard', 'Hard', 'It plays as well as it can.'],
];
export function Begin({ side, onLearn, onStart }: { side: 'free' | 'shadow'; onLearn: (page: string) => void; onStart: (skill: Skill, me: Side) => void }) {
  const [skill, setSkill] = useState<Skill>('normal'), dark = side === 'shadow', theirs = dark ? 'free' : 'shadow';
  return (
    <>
      <div className="panel-body" data-testid="ready">
        <p className="kicker">Setup finished</p>
        <h1>The board is set</h1>
        <p>You play {dark ? 'the Shadow' : 'the Free Peoples'} on your board. The app plays {dark ? 'the Free Peoples: it moves the Fellowship, rolls its own dice and holds its own cards' : 'the Shadow: it rolls its own dice, holds its own cards and runs the Hunt'}.</p>
        <ul className="how">
          <li><DieFace face="character" side={side} size={34} label={false} /><span><b>You</b> roll your dice, keep your own cards, and tell the app what you do.</span></li>
          <li><DieFace face={dark ? 'will' : 'eye'} side={theirs} size={34} label={false} /><span><b>{dark ? 'The Free Peoples' : 'The Shadow'}</b> {dark ? 'show their moves' : 'shows its move'} on the map. Copy {dark ? 'them' : 'it'} to your board.</span></li>
          <li><Icon name="undo" size={26} /><span><b>Undo</b> takes back your last step, as far as you like within the last turns.</span></li>
        </ul>
        {dark && <p>You meet one of three opponents: one walks steadily, one runs for Mount Doom, one takes the war to you. The app tells you which one when the game ends.</p>}
        <p className="hint">The app cannot see your cards. Tell it which ones you hold, if you like, and its suggestions get better.</p>
        <button type="button" className="btn" onClick={() => onLearn('first')}>See a sample first turn</button>
        <h2 id="skill">How strong {dark ? 'are the Free Peoples' : 'is the Shadow'}?</h2>
        <div className="choices" role="group" aria-labelledby="skill">{SKILL_TEXT.map(([k, name]) => <button key={k} type="button" className="btn" aria-pressed={skill === k} onClick={() => setSkill(k)}>{name}</button>)}</div>
        <p className="hint">{SKILL_TEXT.find(([k]) => k === skill)![2]} The dice and rules are the same at every level.</p>
      </div>
      <footer className="panel-foot"><button type="button" className="btn primary" onClick={() => onStart(skill, dark ? SH : FP)}>Start turn 1</button></footer>
    </>
  );
}
const barredHere = (g: Game, b: Battle): boolean =>
  (b.to === MINAS_TIRITH && onTable(g, SH, DENETHORS_FOLLY)) || (!!b.terms.muzzled && b.round === 1 && !combatFits(g, b, FP, 'Daring Defiance', false));
