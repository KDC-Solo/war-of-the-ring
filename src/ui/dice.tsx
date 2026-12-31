// The faces of the Action dice, in our own drawing.

import { FACE_NAME } from '../engine/game/describe';
import type { Face } from '../engine/game/state';

const SWORD = 'M12 2.5v13M8.5 15.5h7M12 15.5v5M10.5 21h3';
const BANNER = 'M7 21.5V3h11l-3 4 3 4H7';
const HELM = 'M5.5 20v-7a6.5 6.5 0 0 1 13 0v7h-4v-6h-5v6ZM12 6.5V2.5';
const STONE = 'M12 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM8 21h8M9 10a3.5 3.5 0 0 1 3-3';
const STAR = 'M12 2.5 14.2 9.8 21.5 12 14.2 14.2 12 21.5 9.8 14.2 2.5 12 9.8 9.8Z';
const EYE = 'M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7ZM12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z';
const small = (d: string, x: number, y: number) => <path d={d} transform={`translate(${x} ${y}) scale(.56)`} strokeWidth={3} />;

export function DieFace({ face, side, size = 40, label = true }: { face: Face; side: 'free' | 'shadow'; size?: number; label?: boolean }) {
  return (
    <span className={`face ${side}`} style={{ width: size, height: size }} {...(label ? { role: 'img', 'aria-label': FACE_NAME[face] } : { 'aria-hidden': true })}>
      <svg viewBox="0 0 24 24" width={size * 0.7} height={size * 0.7} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        {face === 'muster_army' ? <>{small(HELM, -1, -1)}{small(BANNER, 11.5, 10.5)}<path d="M4 21 20 3" strokeWidth={1.2} /></>
          : <path d={{ character: SWORD, army: BANNER, muster: HELM, event: STONE, will: STAR, eye: EYE }[face]} />}
      </svg>
    </span>
  );
}
export const Pips = ({ dice, side }: { dice: readonly number[]; side: 'free' | 'shadow' }) => (
  <span className="pips" role="img" aria-label={dice.join(', ')}>{dice.map((d, i) => <b key={i} className={`pip ${side}${d >= 5 ? ' high' : ''}`}>{d}</b>)}</span>
);
