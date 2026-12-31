// Choose which figures of an army go.

import { NATIONS, NATION_NAME } from '../engine/regions';
import { who } from '../engine/game/describe';
import { copyStack, type Stack } from '../engine/game/state';
import { FIGURE_NAME, FigureIcon, Icon, type FigureKind } from './icons';

export function ArmyEditor({ all, value, onChange }: { all: Stack; value: Stack; onChange: (s: Stack) => void }) {
  const rows = NATIONS.flatMap((name, n) => (['reg', 'eli', 'ldr'] as const).flatMap((k) => (all[k][n]! > 0
    ? [{ n, k, name, kind: (k === 'reg' ? 'regular' : k === 'eli' ? 'elite' : name === 'sauron' ? 'nazgul' : 'leader') as FigureKind }] : [])));
  const set = (k: 'reg' | 'eli' | 'ldr', n: number, by: number) => { const s = copyStack(value); s[k][n]! += by; onChange(s); };
  return (
    <div className="editor">
      {rows.map(({ n, k, name, kind }) => {
        const have = all[k][n]!, now = value[k][n]!, label = `${NATION_NAME[name]} ${FIGURE_NAME[kind]}`;
        return (
          <div key={`${k}${n}`} className="edit-row">
            <FigureIcon kind={kind} size={22} /><span className="edit-name">{FIGURE_NAME[kind]} <small>{NATION_NAME[name]}</small></span>
            <button type="button" className="step" disabled={now === 0} onClick={() => set(k, n, -1)} aria-label={`One less ${label}`}><Icon name="minus" size={16} /></button>
            <b className="edit-n" aria-label={`${now} of ${have} ${label}`}>{now}<small>/{have}</small></b>
            <button type="button" className="step" disabled={now === have} onClick={() => set(k, n, 1)} aria-label={`One more ${label}`}><Icon name="plus" size={16} /></button>
          </div>
        );
      })}
      {all.chars.length > 0 && (
        <div className="chips">
          {all.chars.map((i) => {
            const on = value.chars.includes(i);
            return <button key={i} type="button" className="chip" aria-pressed={on} onClick={() => onChange({ ...copyStack(value), chars: on ? value.chars.filter((c) => c !== i) : [...value.chars, i] })}>{who(i)}</button>;
          })}
        </div>
      )}
    </div>
  );
}
