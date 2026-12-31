// What a tapped region is: whose it is, what stands there, and where an army can go from it.

import { NATION_NAME, region } from '../engine/regions';
import type { BoardView } from './BoardMap';
import { ArmyRow } from './ArmyRow';
import { Icon, NationIcon, SettlementIcon } from './icons';
import type { Nation } from '../engine/regions';
import type { Figures } from '../engine/setup';

const KIND = { stronghold: 'Stronghold', city: 'City', town: 'Town' } as const;

export function RegionCard({ id, state, onClose, onGo }: { id: string; state: BoardView; onClose: () => void; onGo: (id: string) => void }) {
  const r = region(id);
  const army = state.armies[id];
  return (
    <section className="region-card" data-testid="region-card" aria-label={r.name}>
      <header>
        {r.nation && <NationIcon nation={r.nation} size={20} />}
        <div>
          <h2>{r.name}</h2>
          <p>
            {r.nation ? NATION_NAME[r.nation] : 'No nation'}
            {r.settlement && <> · <SettlementIcon kind={r.settlement} size={15} /> {KIND[r.settlement]}</>}
            {r.fortification && ' · Fortification'}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </header>
      {[army, state.inside?.[id]].map((a, i) => a && (
        <div key={i} className="stood">
          {i === 1 && <span className="hint">Under siege, inside the Stronghold</span>}
          {(Object.entries(a) as [Nation, Figures][]).map(([n, f]) => <ArmyRow key={n} nation={n} f={f} />)}
        </div>
      ))}
      {state.people?.[id] && <p><b>{state.people[id].map((p) => p.name).join(', ')}</b></p>}
      {state.taken?.[id] && <p className="hint">{state.taken[id] === 'shadow' ? 'Held by the Shadow' : 'Held by the Free Peoples'}</p>}
      <div className="ways">
        <span className="ways-k open">Open borders</span>
        {r.adjacent.map((a) => <button type="button" key={a} onClick={() => onGo(a)}>{region(a).name}</button>)}
      </div>
      {r.blocked.length > 0 && (
        <p className="no-ways"><span className="ways-k shut">Blocked by mountains</span> {r.blocked.map((b) => region(b).name).join(', ')}</p>
      )}
    </section>
  );
}
