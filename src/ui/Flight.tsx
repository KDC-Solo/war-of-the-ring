// Moving the Nazgûl, the Witch-king and the Mouth of Sauron: choose who, then tap where. As many as you like.

import { useLayoutEffect, useState } from 'react';
import { mouthReach } from '../engine/game/actions';
import { canFly } from '../engine/game/army';
import { RN, SH, at, regionName } from '../engine/game/board';
import { idOf, who } from '../engine/game/describe';
import { MOUTH, WITCH_KING, nazgulAt, unitsAt, type Game } from '../engine/game/state';
import type { Marks } from './BoardMap';
import { Icon } from './icons';

export interface Plan { nazgul: { from: number; to: number; count: number }[]; witchKing?: number; mouth?: number }
type Mover = { id: string; from: number; max: number; kind: 'nazgul' | 'witchKing' | 'mouth' };

export function Flight({ g, mouth, onChange, onMarks }: { g: Game; mouth?: boolean; onChange: (p: Plan | null) => void; onMarks: (m: Marks) => void }) {
  const [plan, setPlan] = useState<Plan>({ nazgul: [] }), [who_, setWho] = useState<string | null>(null), [count, setCount] = useState(1), [wrong, setWrong] = useState<string | null>(null);
  const gone = (r: number) => plan.nazgul.filter((m) => m.from === r).reduce((t, m) => t + m.count, 0);
  const movers: Mover[] = [
    ...Array.from({ length: RN }, (_, r) => r).flatMap((r): Mover[] => { const n = nazgulAt(g, r) - gone(r); return n > 0 ? [{ id: `n${r}`, from: r, max: n, kind: 'nazgul' }] : []; }),
    ...(g.chr[WITCH_KING]! >= 0 && plan.witchKing === undefined ? [{ id: 'w', from: g.chr[WITCH_KING]!, max: 1, kind: 'witchKing' as const }] : []),
    ...(mouth && g.chr[MOUTH]! >= 0 && plan.mouth === undefined ? [{ id: 'm', from: g.chr[MOUTH]!, max: 1, kind: 'mouth' as const }] : []),
  ];
  const now = movers.find((m) => m.id === who_) ?? null, near = now?.kind === 'mouth' ? mouthReach(g) : null;
  const some = plan.nazgul.length > 0 || plan.witchKing !== undefined || plan.mouth !== undefined;
  useLayoutEffect(() => { onChange(some ? plan : null); }, [plan]);
  const go = (to: number) => {
    if (!now || to === now.from) return;
    if (near ? !near.includes(to) : !canFly(g, to)) return setWrong(near ? 'The Mouth of Sauron moves up to three regions, and not into their Strongholds.' : 'Nazgûl cannot enter a Stronghold of the Free Peoples unless you besiege it.');
    setWrong(null); setWho(null);
    setPlan(now.kind === 'nazgul' ? { ...plan, nazgul: [...plan.nazgul, { from: now.from, to, count: Math.min(count, now.max) }] } : { ...plan, [now.kind]: to });
  };
  const places = Array.from({ length: RN }, (_, r) => r).filter((r) => (near ? near.includes(r) : canFly(g, r) && (unitsAt(g, SH, r) > 0 || (g.mordor < 0 && r === g.region))) && r !== now?.from);
  useLayoutEffect(() => {
    onMarks({
      regions: now ? places.map(idOf) : movers.map((m) => idOf(m.from)), key: 'flight', focus: [], side: 'shadow', anywhere: !!now && !near,
      arrows: [...plan.nazgul.map((m): [string, string] => [idOf(m.from), idOf(m.to)]), ...(plan.witchKing !== undefined ? [[idOf(g.chr[WITCH_KING]!), idOf(plan.witchKing)] as [string, string]] : []), ...(plan.mouth !== undefined ? [[idOf(g.chr[MOUTH]!), idOf(plan.mouth)] as [string, string]] : [])],
      pick: (id) => { const r = at(id); if (now) return go(r); const m = movers.find((x) => x.from === r); if (m) choose(m); },
    });
  }, [plan, who_, count]);
  const choose = (m: Mover) => { setWho(m.id); setCount(m.max); setWrong(null); };
  const line = (text: string, undo: Plan) => <p key={text} className="done-step">{text}<button type="button" className="link" onClick={() => setPlan(undo)}>Remove</button></p>;
  const { witchKing: _w, ...noKing } = plan, { mouth: _m, ...noMouth } = plan;
  return (
    <div className="steps">
      {plan.nazgul.map((m, i) => line(`${m.count} Nazgûl: ${regionName(m.from)} to ${regionName(m.to)}`, { ...plan, nazgul: plan.nazgul.filter((_, k) => k !== i) }))}
      {plan.witchKing !== undefined && line(`The Witch-king to ${regionName(plan.witchKing)}`, noKing)}
      {plan.mouth !== undefined && line(`The Mouth of Sauron to ${regionName(plan.mouth)}`, noMouth)}
      <p className="say">{!now ? (movers.length ? (some ? 'Who else moves?' : 'Who moves?') : 'All have moved.') : near ? 'Now tap a lit region.' : 'Now tap where they fly: any region, unless it is a free Stronghold of the Free Peoples.'}</p>
      <div className="chips">
        {movers.map((m) => <button key={m.id} type="button" className="chip" aria-pressed={who_ === m.id} onClick={() => choose(m)}>{m.kind === 'nazgul' ? `${m.max} Nazgûl` : who(m.kind === 'witchKing' ? WITCH_KING : MOUTH)}<small>{regionName(m.from)}</small></button>)}
      </div>
      {now && now.max > 1 && (
        <div className="edit-row"><span className="edit-name">How many?</span>
          <button type="button" className="step" disabled={count <= 1} onClick={() => setCount(count - 1)} aria-label="One less Nazgûl"><Icon name="minus" size={16} /></button><b className="edit-n">{Math.min(count, now.max)}<small>/{now.max}</small></b>
          <button type="button" className="step" disabled={count >= now.max} onClick={() => setCount(count + 1)} aria-label="One more Nazgûl"><Icon name="plus" size={16} /></button></div>
      )}
      {wrong && <p className="warn" role="status">{wrong}</p>}
    </div>
  );
}
