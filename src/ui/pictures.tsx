// Small drawings of the parts of the board that are not on the map.

import { NATIONS, NATION_NAME } from '../engine/regions';
import { START_POLITICS } from '../engine/setup';
import huntTiles from '../../data/hunt-tiles.json';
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

export const DeckPicture = () => (
  <span className="pic decks" role="img" aria-label="Four decks: Character and Strategy for each side">
    {(['free', 'shadow'] as const).flatMap((side) =>
      ['Character', 'Strategy'].map((d) => <span key={side + d} className={`deck ${side}`}><b>{d}</b>{side === 'free' ? 'Free Peoples' : 'Shadow'}</span>),
    )}
  </span>
);

interface Tile { value: number | string; reveal?: boolean }
const tiles = (huntTiles as unknown as { standard: Tile[] }).standard;
export const HuntPicture = () => (
  <span className="pic hunt" role="img" aria-label="The 16 standard Hunt tiles">
    {tiles.map((t, i) => <span key={i}>{t.value === 'eye' ? <NationEye /> : t.value}{t.reveal && <i>r</i>}</span>)}
  </span>
);
const NationEye = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7Z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z" fill="currentColor" /></svg>
);

export const DicePicture = () => (
  <span className="pic dice">
    {([['shadow', 7, 'red Action dice for the Shadow'], ['free', 4, 'blue Action dice for you'], ['combat', 5, 'Combat dice, shared']] as const).map(([c, n, t]) => (
      <span key={c} className="dice-row">
        <span className="dice-pics" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} className={`die ${c}`} />)}</span>
        <span><b>{n}</b> {t}</span>
      </span>
    ))}
  </span>
);
