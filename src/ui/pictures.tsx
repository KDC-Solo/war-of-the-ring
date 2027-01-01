// Small drawings of the parts of the board that are not on the map.

import { NATIONS, NATION_NAME } from '../engine/regions';
import type { TrackStep } from '../engine/game/describe';
import { START_POLITICS } from '../engine/setup';
import { NationIcon } from './icons';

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

const BOXES = ['Top box', 'Second box', 'Third box', 'At War'];
export const PoliticsPicture = () => (
  <span className="pic politics">
    {BOXES.map((b, i) => (
      <span key={b} className={`pol-box${i === 3 ? ' war' : ''}`}>
        <span className="pol-name">{b}</span>
        <span className="pol-in">
          {NATIONS.filter((n) => START_POLITICS[n].box === i).map((n) => (
            <span key={n} className="pol-n">
              <NationIcon nation={n} size={18} />
              <span>{NATION_NAME[n]}<small>{START_POLITICS[n].active ? 'Active' : 'Passive'}</small></span>
            </span>
          ))}
          {i === 3 && <span className="hint">Empty at the start</span>}
        </span>
      </span>
    ))}
  </span>
);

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
