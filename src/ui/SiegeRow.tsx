// Every siege going on, always in view; a tap tells how it works and what you can do.

import { useState } from 'react';
import { regionName, type Side } from '../engine/game/board';
import { sieges } from '../engine/game/siege';
import type { Game } from '../engine/game/state';
import { SettlementIcon } from './icons';
import { Sheet } from './Sheet';

export function SiegeRow({ g, me }: { g: Game; me: Side }) {
  const [open, setOpen] = useState<number | null>(null);
  const all = sieges(g, me), now = all.find((x) => x.region === open);
  return (
    <>
      {all.map((x) => (
        <button key={x.region} type="button" className="siege-row" data-testid="siege" onClick={() => setOpen(x.region)}>
          <SettlementIcon kind="stronghold" size={22} /><span><small>{x.shutIn ? 'Under siege' : 'You besiege'}</small><b>{regionName(x.region)}</b></span><span className="siege-short">{x.short}</span>
        </button>
      ))}
      {now && (
        <Sheet title={`Siege of ${regionName(now.region)}`} onClose={() => setOpen(null)}>
          <dl className="fellow-facts siege-facts">{now.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="hint">Rulebook pages 31 and 32.</p>
        </Sheet>
      )}
    </>
  );
}
