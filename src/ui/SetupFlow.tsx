// Guided setup (rulebook p. 14-17), one step at a time beside the map. Army steps show the figures
// to pick up; ticking a line puts that army on the map, so the screen fills up like the board does.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FREE_NATIONS, NATION_NAME, SHADOW_NATIONS, region, type Nation } from '../engine/regions';
import { COMPANIONS, REINFORCEMENTS, START } from '../engine/setup';
import { finishSetup, isPlaced, placeAll, placeStart, unplaced, unplaceStart, type GameState } from '../engine/state';
import type { Marks } from './BoardMap';
import { ArmyRow } from './ArmyRow';
import { DeckPicture, DicePicture, PoliticsPicture, RingsPicture, TrackPicture } from './pictures';
import { Icon, NationIcon } from './icons';
import type { Game } from './useGame';

const STEPS = ['Board and Fellowship', 'Companions and Rings', 'Free Peoples armies', 'Shadow armies', 'Political Track', 'Cards', 'Dice'] as const;
export const SETUP_STEPS = STEPS.length;
const ARMY_STEP: Record<number, readonly Nation[]> = { 2: FREE_NATIONS, 3: SHADOW_NATIONS };

interface Line { id: string; text: ReactNode; picture?: ReactNode }

type SideName = 'free' | 'shadow';
const lines = (side: SideName): Record<number, Line[]> => ({
  0: [
    { id: 'board', text: <>Lay out the <b>board</b>. Leave room beside it for cards, dice and lost figures.</> },
    { id: 'ringbearers', text: <>Put the <b>Ring-bearers</b> figure on <b>Rivendell</b>.</> },
    { id: 'track', text: <>On the Fellowship Track, put the <b>Progress</b> counter (Hidden side up) and the <b>Corruption</b> counter on <b>0</b>.</>, picture: <TrackPicture /> },
  ],
  1: [
    { id: 'companions', text: <>Put the 7 <b>Companion figures</b> and their counters in the Fellowship box: {COMPANIONS.join(', ')}.</> },
    { id: 'guide', text: <>Stack the Companion <b>cards</b> in the Guide box, <b>Gandalf the Grey on top</b>.</> },
    { id: 'aside', text: <>Set aside for later: the cards <b>Aragorn – Heir to Isildur</b>, <b>Gandalf the White</b> and <b>Gollum</b>, and the Gollum figure.</> },
    { id: 'minions', text: <>Set aside the Shadow's <b>Minions</b>, cards and figures: the Witch-king, Saruman and the Mouth of Sauron.</> },
    { id: 'rings', text: <>Put the 3 <b>Elven Rings</b> in the Free Peoples' box, Ring side up.</>, picture: <RingsPicture /> },
  ],
  4: [
    { id: 'politics', text: <>Put each nation's counter in the box shown.</>, picture: <PoliticsPicture /> },
    { id: 'active', text: <>The <b>Elves</b> and all <b>Shadow</b> nations go <b>Active</b> side up. The other Free Peoples go <b>Passive</b> side up.</> },
  ],
  5: [
    { id: 'decks', text: <>Sort your <b>{side === 'free' ? 'blue' : 'red'} Event cards</b> by their backs into <b>2 decks</b>. Shuffle each one and put it on its space on the board.</>, picture: <DeckPicture side={side} /> },
    { id: 'boxed', text: <>Leave the <b>{side === 'free' ? 'red' : 'blue'} Event cards</b> and all <b>Hunt tiles</b> in the box. The app {side === 'free' ? 'holds the Shadow’s cards' : 'holds the Free Peoples’ cards'} and draws the tiles.</> },
  ],
  6: [{ id: 'dice', text: <>Take your {side === 'free' ? '4 blue' : '7 red'} Action dice and the Combat dice. The app rolls for {side === 'free' ? 'the Shadow' : 'the Free Peoples'}.</>, picture: <DicePicture side={side} /> }],
});

const firstOpen = (s: GameState, ns: readonly Nation[]): Nation => ns.find((n) => unplaced(s, [n]).length > 0) ?? ns[0]!;

export function SetupFlow({ game, onMarks, onLearn }: { onLearn: (page: string) => void; game: Game; onMarks: (m: Marks | null) => void }) {
  const { s, commit } = game;
  const side: SideName = s.side ?? 'free';
  const step = Math.min(s.step, STEPS.length - 1);
  const nations = ARMY_STEP[step];
  const [picked, setNation] = useState<Nation>(() => firstOpen(s, nations ?? FREE_NATIONS));
  const nation = nations ? (nations.includes(picked) ? picked : firstOpen(s, nations)) : null;
  const top = useRef<HTMLDivElement>(null);

  const marks = useMemo<Marks | null>(() => {
    if (nation) {
      const ids = Object.keys(START[nation]);
      return { regions: ids, ghosts: Object.fromEntries(ids.map((id) => [id, { [nation]: START[nation][id]! }])), key: nation };
    }
    return step === 0 ? { regions: ['rivendell'], key: 'rivendell' } : { regions: [], key: `step-${step}` };
  }, [step, nation]);
  useEffect(() => { onMarks(marks); }, [marks, onMarks]);
  useEffect(() => () => onMarks(null), [onMarks]);
  useEffect(() => { top.current?.scrollTo({ top: 0 }); }, [step, nation]);

  const go = (to: number, from: GameState = s) => {
    const ns = ARMY_STEP[to];
    if (ns) setNation(to < step ? ns[ns.length - 1]! : firstOpen(from, ns));
    commit({ ...from, step: to });
  };
  const tick = (id: string) => commit({ ...s, ticks: s.ticks.includes(id) ? s.ticks.filter((t) => t !== id) : [...s.ticks, id] });

  const at = nation && nations ? nations.indexOf(nation) : 0;
  const nextNation = nations?.[at + 1];
  const left = nation ? unplaced(s, [nation]).length : 0;
  const missing = step === STEPS.length - 1 ? unplaced(s, [...FREE_NATIONS, ...SHADOW_NATIONS]).length : 0;

  const next = () => {
    if (!nation) return step === STEPS.length - 1 ? commit(finishSetup(s)) : go(step + 1);
    const placed = placeAll(s, [nation]);
    if (!nextNation) return go(step + 1, placed);
    commit(placed);
    setNation(nextNation);
  };
  const back = () => (nations && at > 0 ? setNation(nations[at - 1]!) : go(step - 1));

  const onward = nextNation ? NATION_NAME[nextNation] : STEPS[step + 1];
  const label = step === STEPS.length - 1 ? 'Finish setup' : left > 0 ? `Place ${left === Object.keys(START[nation!]).length ? 'all' : `the other ${left}`}, then ${onward}` : `Next: ${onward}`;

  return (
    <>
      <div key={`${step} ${nation}`} className="panel-body" ref={top} data-testid="setup">
        <p className="kicker">Setup, step {step + 1} of {STEPS.length}{nation && `: ${STEPS[step]}`}</p>
        <h1>{nation ? NATION_NAME[nation] : STEPS[step]}</h1>
        <nav className="dots" aria-label="Setup steps">
          {STEPS.map((t, i) => (
            <button key={t} type="button" className={i === step ? 'now' : i < step ? 'past' : ''} aria-label={`Step ${i + 1}: ${t}`} aria-current={i === step ? 'step' : undefined} onClick={() => i !== step && go(i)} />
          ))}
        </nav>

        {step === 0 && (
          <div className="who" role="group" aria-label="Which side do you play?">
            {([['free', 'Free Peoples', 'Carry the Ring to Mount Doom'], ['shadow', 'The Shadow', 'Find the Ring, or conquer Middle-earth']] as const).map(([k, t, d]) => (
              <button key={k} type="button" className={k} aria-pressed={side === k} onClick={() => commit({ ...s, side: k })}><b>{t}</b><small>{d}</small></button>
            ))}
          </div>
        )}
        {step === 0 && <div className="skip"><button type="button" className="btn" onClick={() => onLearn('')}>Learn the game</button><span className="hint">New to it? Short lessons with pictures.</span></div>}
        <div className="skip">
          <button type="button" className="btn" onClick={() => commit(finishSetup(placeAll(s, [...FREE_NATIONS, ...SHADOW_NATIONS])))}>Skip setup</button>
          <span className="hint">If your board is ready. {step > 0 && <>You play {side === 'free' ? 'the Free Peoples' : 'the Shadow'}.</>}</span>
        </div>
        {nations && nation ? (
          <>
            <div className="tabs" role="tablist" aria-label="Nations">
              {nations.map((n) => {
                const done = unplaced(s, [n]).length === 0;
                return (
                  <button key={n} type="button" role="tab" aria-selected={n === nation} aria-label={`${NATION_NAME[n]}${done ? ', placed' : ''}`} onClick={() => setNation(n)}>
                    <NationIcon nation={n} size={22} />
                    {done && <span className="tab-done"><Icon name="check" size={11} /></span>}
                  </button>
                );
              })}
            </div>
            <p className="hint">Put these on the board. Tick a line or tap its region.</p>
            <ul className="lines">
              {Object.entries(START[nation]).map(([id, f]) => {
                const on = isPlaced(s, id);
                return (
                  <li key={id}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => commit(on ? unplaceStart(s, id) : placeStart(s, id))}>
                      <span className="tick"><Icon name="check" size={16} /></span>
                      <span className="line-main"><b>{region(id).name}</b><ArmyRow nation={nation} f={f} /></span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="reserve">
              <span className="hint">Keep beside the board as reinforcements</span>
              <ArmyRow nation={nation} f={REINFORCEMENTS[nation]} />
            </div>
          </>
        ) : (
          <ul className="lines">
            {(lines(side)[step] ?? []).map((l) => (
              <li key={l.id}>
                <button type="button" role="checkbox" aria-checked={s.ticks.includes(l.id)} onClick={() => tick(l.id)}>
                  <span className="tick"><Icon name="check" size={16} /></span>
                  <span className="line-main"><span>{l.text}</span>{l.picture}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {missing > 0 && <p className="warn" role="status">{missing} starting {missing === 1 ? 'army is' : 'armies are'} not on the map yet. Go back to the army steps to place {missing === 1 ? 'it' : 'them'}.</p>}
      </div>
      <footer className="panel-foot">
        {(step > 0 || at > 0) && <button type="button" className="btn" onClick={back}>Back</button>}
        <button type="button" className="btn primary" disabled={missing > 0} onClick={next}>{label}</button>
      </footer>
    </>
  );
}

/** Tapping an army that still has to be placed puts it down. */
export function placeByTap(s: GameState, marks: Marks | null, id: string): GameState | null {
  return marks?.ghosts?.[id] && !isPlaced(s, id) ? placeStart(s, id) : null;
}
