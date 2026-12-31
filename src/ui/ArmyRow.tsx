import type { Nation } from '../engine/regions';
import { sideOf } from '../engine/regions';
import type { Figures } from '../engine/setup';
import { FIGURE_NAME, FigureIcon } from './icons';
import { figureList } from './BoardMap';

/** The figures of an army, one picture per figure, so it can be matched with the pieces in hand. */
export function ArmyRow({ nation, f, words = true }: { nation: Nation; f: Figures; words?: boolean }) {
  return (
    <span className={`figs ${sideOf(nation)}`}>
      {figureList(nation, f).map(([k, c]) => (
        <span key={k} className="fig-group">
          <span className="fig-pics" aria-hidden>{Array.from({ length: c }, (_, i) => <FigureIcon key={i} kind={k} size={k === 'elite' ? 22 : 19} />)}</span>
          {words && <span className="fig-words">{c} {FIGURE_NAME[k]}</span>}
        </span>
      ))}
    </span>
  );
}
