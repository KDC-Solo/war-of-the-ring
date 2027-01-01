// The adviser: what the app's own Free Peoples player would do here. Only when asked.

import { useLayoutEffect, useState, type ReactNode } from 'react';
import { describeChoice, idOf } from '../engine/game/describe';
import type { Choice } from '../engine/game/actions';
import type { Hint as Advice, Table } from '../engine/game/table';
import type { Marks } from './BoardMap';
import { Icon } from './icons';

export function Hint({ t, beat, say, onUse, onMarks }: { t: Table; beat: number; say: (h: Advice) => ReactNode; onUse: (a: unknown, card?: number) => void; onMarks?: (m: Marks | null) => void }) {
  const [hint, setHint] = useState<Advice | null>(null);
  useLayoutEffect(() => setHint(null), [beat]);
  const left = t.unknown[0] + t.unknown[1];
  const ask = () => {
    const h = t.hint();
    setHint(h);
    if (!h || !onMarks) return;
    const d = describeChoice(t.me, h.answer as Choice);
    onMarks({ regions: [...new Set([...d.from, ...d.to])].map(idOf), arrows: d.arrows.map(([a, b]) => [idOf(a), idOf(b)]), side: t.me === 0 ? 'free' : 'shadow', key: `hint-${beat}`, ...(d.from.length + d.to.length ? {} : { focus: [] }) });
  };
  if (!hint) return <button type="button" className="btn with-icon hint-btn" onClick={ask}><Icon name="bulb" />Suggest a move</button>;
  return (
    <section className="advice" data-testid="hint" aria-label="Suggestion">
      <p className="kicker"><Icon name="bulb" size={16} /> The app would</p>
      <div className="advice-what">{say(hint)}</div>
      {hint.why && <p className="why">{hint.why}</p>}
      {left > 0 && <p className="hint">{t.known.length ? `It knows ${t.known.length} of your ${t.known.length + left} cards, so another may be better.` : 'It does not know your cards, so one of those may be better.'}</p>}
      <button type="button" className="btn" onClick={() => onUse(hint.answer, hint.card)}>Do this</button>
    </section>
  );
}
