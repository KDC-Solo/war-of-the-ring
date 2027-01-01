// Small drawings of the parts of the board that are not on the map.

import { useState } from 'react';
import { NATIONS, NATION_NAME, type Nation } from '../engine/regions';
import type { Game } from '../engine/game/state';
import type { TrackStep } from '../engine/game/describe';
import { START_POLITICS } from '../engine/setup';
import { NationIcon } from './icons';
import { Sheet } from './Sheet';

export const TrackPicture = () => (
  <span className="pic track" role="img" aria-label="Fellowship Track with both counters on 0">
    {[0, 1, 2, 3, 4, 5, 6].map((n) => (
      <span key={n} className={n === 0 ? 'on' : ''}>
        {n}
        {n === 0 && <><i className="c-progress">Hidden</i><i className="c-corrupt">Corruption</i></>}
      </span>
    ))}
  </span>
);

export const RingsPicture = () => (
  <span className="pic rings" role="img" aria-label="Three Elven Rings">
    {['#4f7fb5', '#dfe6ea', '#b8413a'].map((c) => (
      <svg key={c} viewBox="0 0 30 30" width="30" height="30" aria-hidden>
        <circle cx="15" cy="17" r="9" fill="none" stroke="#c39a3a" strokeWidth="3" />
        <path d="M15 2l5 5-5 5-5-5Z" fill={c} stroke="#7a5c1c" />
      </svg>
    ))}
  </span>
);

/** The three Elven Rings: gold with the Free Peoples, a red eye once the Shadow has it, faint when used by both. */
export const RingCount = ({ mine, theirs, me }: { mine: number; theirs: number; me: 0 | 1 }) => (
  <span className="ring-count" role="img" aria-label={`Elven Rings: ${mine} with ${me ? 'the Free Peoples' : 'you'}, ${theirs} with ${me ? 'you' : 'the Shadow'}, ${3 - mine - theirs} used up`}>
    {[0, 1, 2].map((i) => (
      <svg key={i} viewBox="0 0 24 24" width="17" height="17" fill="none" strokeWidth={3} strokeLinejoin="round" aria-hidden className={i < mine ? 'gold' : i < mine + theirs ? 'eye' : 'gone'}>
        {i < mine || i >= mine + theirs ? <circle cx="12" cy="12" r="8" /> : <><path d="M12 2 20 12 12 22 4 12Z" /><circle cx="12" cy="12" r="2" /></>}
      </svg>
    ))}
  </span>
);

const BOXES = ['Top box', 'Second box', 'Third box', 'At War'];
/** What is printed on each nation's counter, which can be hard to make out. */
export const COUNTER: Record<Nation, string> = {
  dwarves: 'orange-brown, square lines', elves: 'flower with green and blue petals', gondor: 'white tree', north: 'dark purple, stars round the edge', rohan: 'white horse on green',
  isengard: 'white hand on black', sauron: 'red and black, fiery eye', southrons: 'black snake on red',
};
/** The Political Track: at the start, or as it stands in a game. */
export const PoliticsPicture = ({ g }: { g?: Game }) => (
  <span className="pic politics">
    {BOXES.map((b, i) => {
      const here = NATIONS.filter((n, k) => (g ? g.pol[k] : START_POLITICS[n].box) === i);
      return (
        <span key={b} className={`pol-box${i === 3 ? ' war' : ''}`}>
          <span className="pol-name">{b}</span>
          <span className="pol-in">
            {here.map((n) => {
              const active = g ? !!g.act[NATIONS.indexOf(n)] : START_POLITICS[n].active;
              return (
                <span key={n} className={`pol-n${active ? '' : ' asleep'}`}>
                  <NationIcon nation={n} size={18} />
                  <span>{NATION_NAME[n]} <b className={`pol-side${active ? ' on' : ''}`}>{active ? 'Active' : 'Passive'}</b><small>Counter: {COUNTER[n]}</small></span>
                </span>
              );
            })}
            {here.length === 0 && <span className="hint">{g ? 'Empty' : 'Empty at the start'}</span>}
          </span>
        </span>
      );
    })}
  </span>
);

/** All eight nations in one row: dashed while Passive, one bar for each step, red when At War. Opens the whole track. */
export function NationsRow({ g }: { g: Game }) {
  const [open, setOpen] = useState(false);
  const say = (n: Nation, k: number) => `${NATION_NAME[n]}: ${g.pol[k] === 3 ? 'At War' : `${BOXES[g.pol[k]!]!.toLowerCase()}, ${g.act[k] ? 'Active' : 'Passive'}`}`;
  return (
    <>
      <button type="button" className="nations" data-testid="nations" aria-label={`Political Track. ${NATIONS.map(say).join('. ')}`} onClick={() => setOpen(true)}>
        {NATIONS.map((n, k) => (
          <span key={n} className={`nat-one${g.act[k] ? '' : ' asleep'}${g.pol[k] === 3 ? ' war' : ''}`}>
            <NationIcon nation={n} size={15} />
            <span className="nat-steps">{[1, 2, 3].map((x) => <i key={x} className={g.pol[k]! >= x ? 'on' : ''} />)}</span>
          </span>
        ))}
      </button>
      {open && (
        <Sheet title="Political Track" onClose={() => setOpen(false)}>
          <p>Your board should look like this. The track is on the right edge, beside Mordor.</p>
          <PoliticsPicture g={g} />
          <p className="hint"><b>Active</b> means the blue side is up (red for the Shadow’s nations). <b>Passive</b> means the grey side is up: that nation cannot reach At War until something wakes it.</p>
          <p className="hint">Only a nation <b>At War</b> can attack, bring in troops with dice or enter other nations’ lands.</p>
        </Sheet>
      )}
    </>
  );
}

/** One counter's step on the Political Track, top box first as on the board. */
export const StepPicture = ({ step }: { step: TrackStep }) => {
  const nation = NATIONS[step.nation]!;
  return (
    <span className="pol-step" role="img" aria-label={`${NATION_NAME[nation]}: ${BOXES[step.from]!.toLowerCase()}${step.to === step.from ? '' : ` to ${step.to === 3 ? 'At War' : BOXES[step.to]!.toLowerCase()}`}`}>
      {BOXES.map((b, i) => (
        <span key={b} className={`pol-slot${i === 3 ? ' war' : ''}`}>
          {i === step.to ? <NationIcon nation={nation} size={16} /> : i === step.from ? <span className="was"><NationIcon nation={nation} size={16} /></span> : null}
          {i === 3 && step.to !== 3 && <small>At War</small>}
        </span>
      ))}
    </span>
  );
};

export const DeckPicture = ({ side }: { side: 'free' | 'shadow' }) => (
  <span className="pic decks" role="img" aria-label="Your two decks: Character and Strategy">
    {['Character', 'Strategy'].map((d) => <span key={d} className={`deck ${side}`}><b>{d}</b>{side === 'free' ? 'Free Peoples' : 'Shadow'}</span>)}
  </span>
);

export const DicePicture = ({ side }: { side: 'free' | 'shadow' }) => (
  <span className="pic dice">
    {([side === 'free' ? ['free', 4, 'blue Action dice for you'] : ['shadow', 7, 'red Action dice for you'], ['combat', 5, 'Combat dice']] as [string, number, string][]).map(([c, n, t]) => (
      <span key={c} className="dice-row">
        <span className="dice-pics" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} className={`die ${c}`} />)}</span>
        <span><b>{n}</b> {t}</span>
      </span>
    ))}
  </span>
);
