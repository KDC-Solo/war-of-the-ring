// The faces of the Action dice.

import { FACE_NAME } from '../engine/game/describe';
import type { Face } from '../engine/game/state';

// Drawn by us, but each one shows the same thing as the face of the real die, so the two are easy to match.
type Art = { line: string; solid?: string };
const GLOBE = 'M12 2.5a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM6 17.5 3.5 21.5h17L18 17.5';
const ART: Record<'free' | 'shadow', Partial<Record<Face, Art>>> = {
  free: {
    character: { line: 'M10.5 2h3M12 2v5M7 7.5h10M9.3 7.5v9L12 22.5l2.7-6v-9' },
    army: { line: 'M5 2.5v19M5 4.5c5-2 8 2 14.5 0-2.5 3-2.5 5.5 0 8.5-6.5 2-9.5-2-14.5 0' },
    muster: { line: 'M7.5 20.5 4.5 21.5 2.5 18 3.5 15.5 2.5 13 4.3 10.5 4.5 7.5 7 5.5 10 2c.5 4-2.5 6-2.5 11.5ZM16.5 20.5l3 1 2-3.5-1-2.5 1-2.5-1.8-2.5-.2-3L17 5.5 14 2c-.5 4 2.5 6 2.5 11.5Z', solid: 'M8.5 20.5v-5.5c0-2.5 1.5-4 3.5-6.5 2 2.5 3.5 4 3.5 6.5v5.5Z' },
    event: { line: GLOBE + 'M12.5 6a4.5 4.5 0 0 1 4 4' },
    will: { line: 'M7 3v18M7 16.5C13.5 14.5 17.5 10 18.5 3M7 10.5C10.5 9 12.5 6.5 13 3' },
  },
  shadow: {
    character: { line: 'M12.5 2v5M7 8.5 17 7M9.5 8.5C7.5 13 8.5 17.5 14.5 22c-.3-3 .2-4.5 2-7l-2.3-1.5L15.5 7.5' },
    army: { line: 'M12 1.5V5M4.5 7.5C7 4.5 17 4.5 19.5 7.5M7 6.5v10l2 4 1.7-4L13 22l1.7-6 1.8 2.5.5-3v-9' },
    muster: { line: 'M6 22 4.5 14.5 7.5 4.5 9.8 11 12 1.5l2.2 9.5L16.5 4.5l3 10L18 22l-3.5-3h-5ZM10 14v2M14 14v2' },
    event: { line: GLOBE + 'M7.5 9.3c2.5-1.3 6.5-1.3 9 0-1 3.5-3 4.7-4.5 4.7s-3.5-1.2-4.5-4.7Z', solid: 'M12 8.3 13.1 11 12 13.8 10.9 11Z' },
    eye: { line: 'M1.5 8.5C6 5 18 5 22.5 8.5M4 8c1 7 4.5 10 8 10s7-3 8-10', solid: 'M12 6.5 14.2 11.5 12 17.5 9.8 11.5Z' },
  },
};
const draw = (a: Art, width = 2) => <><path d={a.line} strokeWidth={width} />{a.solid && <path d={a.solid} fill="currentColor" strokeWidth={width / 4} />}</>;

export function DieFace({ face, side, size = 40, label = true }: { face: Face; side: 'free' | 'shadow'; size?: number; label?: boolean }) {
  const art = ART[side];
  return (
    <span className={`face ${side}`} style={{ width: size, height: size }} {...(label ? { role: 'img', 'aria-label': FACE_NAME[face] } : { 'aria-hidden': true })}>
      <svg viewBox="0 0 24 24" width={size * 0.76} height={size * 0.76} fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" overflow="visible" aria-hidden>
        {face === 'muster_army'
          ? <><g transform="translate(-2.2 4.5) scale(.62)">{draw(art.muster!, 2.5)}</g><g transform="translate(11.3 4.5) scale(.62)">{draw(art.army!, 2.5)}</g></>
          : draw(art[face] ?? ART.shadow[face] ?? ART.free[face]!)}
      </svg>
    </span>
  );
}
/** `target`: dice this high are marked as hits. */
export const Pips = ({ dice, side, target = 5 }: { dice: readonly number[]; side: 'free' | 'shadow'; target?: number }) => (
  <span className="pips" role="img" aria-label={dice.join(', ')}>{dice.map((d, i) => <b key={i} className={`pip ${side}${d >= target ? ' high' : ''}`}>{d}</b>)}</span>
);
