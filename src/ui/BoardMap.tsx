// The map: our own drawing of the board from the traced borders. The ground never changes, so it is
// drawn once; pieces, names and highlights sit on top and adapt to how far you are zoomed in.

import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { NATION_NAME, region, sideOf, type Nation } from '../engine/regions';
import { units, type Figures } from '../engine/setup';
import { FIGURE_PATH, Icon, SETTLEMENT_PATH, type FigureKind } from './icons';
import { AREA, AREAS, BORDERS, MAP_H, MAP_W, PEAKS, TREES, area, frontier, linesRound, outlinePath, pathOf } from './mapGeometry';
import { usePanZoom, type Box } from './usePanZoom';

/** What the current instruction points at. */
export interface Marks {
  /** Regions to light up. */
  regions: string[];
  /** Armies still to be put on the board, drawn as outlines. */
  ghosts?: Record<string, Partial<Record<Nation, Figures>>>;
  /** Regions to bring into view, if not the lit ones; [] shows the whole map. */
  focus?: string[];
  /** The view moves only when this changes, not when a line is ticked. */
  key: string;
  /** Regions already chosen, and moves drawn as arrows. */
  chosen?: string[];
  arrows?: [string, string][];
  /** The lit regions are answers: tapping one gives it. With `anywhere`, so does any other region. */
  pick?: (id: string) => void;
  anywhere?: boolean;
  /** Whose move is shown. While the lit regions are answers, it colours only the arrows. */
  side?: 'free' | 'shadow';
  /** The board as it stood then, if not as it stands now. */
  view?: BoardView;
}

export type Army = Partial<Record<Nation, Figures>>;
export interface Person { short: string; name: string; side: 'free' | 'shadow' }
/** What the map shows. The setup has only armies and the Fellowship. */
export interface BoardView {
  armies: Record<string, Army>;
  /** Defenders shut in by a siege. */
  inside?: Record<string, Army>;
  people?: Record<string, Person[]>;
  /** Settlements in enemy hands. */
  taken?: Record<string, 'free' | 'shadow'>;
  fellowship: { region: string; mordor?: number };
}

/** A box round some regions, with room for the pieces near the edge. */
export function boxAround(ids: string[], pad = 26): Box {
  const bs = ids.map((id) => area(id).box);
  return {
    x0: Math.min(...bs.map((b) => b.x0)) - pad,
    y0: Math.min(...bs.map((b) => b.y0)) - pad,
    x1: Math.max(...bs.map((b) => b.x1)) + pad,
    y1: Math.max(...bs.map((b) => b.y1)) + pad,
  };
}

const glyphs = (list: { x: number; y: number; s: number }[], draw: (s: number) => string) =>
  list.map((p) => `M${p.x.toFixed(1)} ${p.y.toFixed(1)}${draw(p.s)}`).join('');
const n1 = (v: number) => v.toFixed(1);

const Ground = memo(function Ground() {
  const land = AREAS.map((a) => a.d).join('');
  const coast = BORDERS.filter((b) => b.kind === 'coast').map((b) => pathOf(b.pts)).join('');
  const line = (k: string) => BORDERS.filter((b) => b.kind === k).map((b) => pathOf(b.pts)).join('');
  const river = line('river');
  const nations = AREAS.filter((a) => region(a.id).nation);
  return (
    <g className="ground">
      <rect className="sea" width={MAP_W} height={MAP_H} />
      <path className="coast c3" d={coast} />
      <path className="coast c2" d={coast} />
      <path className="coast c1" d={coast} />
      <path className="land" d={land} />
      <path className="isle" d={outlinePath('island')} />
      {nations.map((a) => (
        <g key={a.id} className={`realm n-${region(a.id).nation}`}>
          <clipPath id={`clip-${a.id}`}><path d={a.d} /></clipPath>
          <path className="realm-fill" d={a.d} />
          <path className="realm-band" d={frontier(a.id)} clipPath={`url(#clip-${a.id})`} />
        </g>
      ))}
      <path className="lake" d={outlinePath('rhun') + outlinePath('nurnen')} />
      <path className="border" d={line('open')} />
      <path className="river-bank" d={river} />
      <path className="river" d={river} />
      <path className="shore" d={coast} />
      <path className="ridge" d={line('blocked')} />
      <path className="tree-top" d={glyphs(TREES, (s) => `m${n1(-2.9 * s)} ${n1(-1.6 * s)}a${n1(2.9 * s)} ${n1(3.3 * s)} 0 1 1 ${n1(5.8 * s)} 0q${n1(-2.9 * s)} ${n1(1.6 * s)} ${n1(-5.8 * s)} 0Z`)} />
      <path className="tree-trunk" d={glyphs(TREES, (s) => `m0 ${n1(-0.8 * s)}v${n1(2 * s)}`)} />
      {/* Peaks are drawn far to near, each covering the one behind it. */}
      {PEAKS.map((p, i) => (
        <g key={i} transform={`translate(${n1(p.x)} ${n1(p.y)}) scale(${p.s.toFixed(2)})`}>
          <path className="peak" d="M-6 0-1.2-9.5 0-11 1.6-8.5 6 0Z" />
          <path className="peak-shade" d="M0-11 1.6-8.5 6 0H1.5L2.2-3.5.6-6Z" />
        </g>
      ))}
      <g className="compass" transform="translate(84 580)">
        <circle r="34" /><circle r="29" />
        <path d="M0-44 6-6 0 0-6-6ZM0 44-6 6 0 0 6 6ZM-44 0-6-6 0 0-6 6ZM44 0 6 6 0 0 6-6Z" />
        <text y="-49">N</text>
      </g>
    </g>
  );
});

const figureList = (n: Nation, f: Figures): [FigureKind, number][] =>
  ([['regular', f.regular], ['elite', f.elite], [n === 'sauron' ? 'nazgul' : 'leader', f.leader]] as [FigureKind, number][]).filter(([, c]) => c > 0);

const entries = (a: Army) => Object.entries(a) as [Nation, Figures][];

/** An army: a shield with its number of units from afar, every figure listed close up. */
function ArmyToken({ army, ghost, close }: { army: Army; ghost: boolean; close: boolean }) {
  const list = entries(army);
  const side = sideOf(list[0]![0]);
  const total = list.reduce((t, [, f]) => t + units(f), 0);
  const cls = `army ${side}${ghost ? ' ghost' : ''}`;
  if (!close) {
    const led = list.some(([, f]) => f.leader > 0);
    return (
      <g className={cls}>
        <path className="plate" d="M-9.5-10.5H9.5V1C9.5 7 5 10.5 0 12.5-5 10.5-9.5 7-9.5 1Z" />
        <text className="army-n" y="4.5">{total}</text>
        {led && <circle className="army-led" cx="9.5" cy="-10.5" r="4" />}
      </g>
    );
  }
  const figs = list.flatMap(([n, f]) => figureList(n, f));
  const w = figs.length * 21 + 5;
  return (
    <g className={cls}>
      <rect className="plate" x={-w / 2} y={-9} width={w} height={18} rx={4} />
      {figs.map(([k, c], i) => (
        <g key={i} transform={`translate(${-w / 2 + 3 + i * 21} 0)`}>
          <text className="fig-n" x="5.5" y="4.8">{c}</text>
          <path className="fig" transform="translate(9.5 -5.8) scale(.48)" d={FIGURE_PATH[k]} fillRule="evenodd" />
        </g>
      ))}
    </g>
  );
}

/** A curved arrow from one region to another. */
function Arrow({ from: [x0, y0], to: [x1, y1], scale }: { from: readonly number[]; to: readonly number[]; scale: number }) {
  const dx = x1! - x0!, dy = y1! - y0!, len = Math.hypot(dx, dy) || 1, bend = Math.min(26, len * 0.18);
  const cx = (x0! + x1!) / 2 - (dy / len) * bend, cy = (y0! + y1!) / 2 + (dx / len) * bend;
  // Leave room at both ends, so the arrow runs between the armies and does not cover them.
  const ax = x1! - cx, ay = y1! - cy, al = Math.hypot(ax, ay) || 1, ux = ax / al, uy = ay / al, tip = Math.min(13 * scale, len * 0.24);
  // A long head with a notch behind: an even triangle seems to point three ways at once.
  const h = Math.min(17 * scale, len * 0.42), w = h * 0.43, notch = h * 0.74;
  const ex = x1! - ux * tip, ey = y1! - uy * tip;
  const head = `M${n1(ex)} ${n1(ey)}L${n1(ex - ux * h - uy * w)} ${n1(ey - uy * h + ux * w)}L${n1(ex - ux * notch)} ${n1(ey - uy * notch)}L${n1(ex - ux * h + uy * w)} ${n1(ey - uy * h - ux * w)}Z`;
  const bx = cx - x0!, by = cy - y0!, bl = Math.hypot(bx, by) || 1, off = Math.min(15 * scale, len * 0.3);
  const line = `M${n1(x0! + (bx / bl) * off)} ${n1(y0! + (by / bl) * off)}Q${n1(cx)} ${n1(cy)} ${n1(ex - ux * notch * 0.9)} ${n1(ey - uy * notch * 0.9)}`;
  return <g><path className="arrow-back" d={line} strokeWidth={7 * scale} /><path className="arrow-line" d={line} strokeWidth={4 * scale} /><path className="arrow-head" d={head} strokeWidth={1.4 * scale} /></g>;
}

/** Break a long name over two lines, as evenly as the words allow. */
function twoLines(name: string): string[] {
  const cuts = [...name.matchAll(/ /g)].map((m) => m.index);
  if (cuts.length === 0) return [name];
  const best = cuts.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, best), name.slice(best + 1)];
}

export function BoardMap({
  state,
  marks,
  selected,
  onSelect,
  textScale = 1,
  children, spot: spotted }: {
  textScale?: number;
  state: BoardView;
  marks: Marks | null;
  selected: string | null;
  /** One region pointed out, whatever else is lit. */
  spot?: string | null;
  onSelect: (id: string | null) => void;
  children?: ReactNode;
}) {
  const { frame, stage, size, view, pad, flyTo, zoomBy, isTap } = usePanZoom();
  const { s } = view;

  const key = marks?.key ?? '';
  useEffect(() => {
    const show = marks?.focus ?? marks?.regions ?? [];
    flyTo(show.length > 0 ? boxAround(show) : null);
  }, [key, flyTo]);

  const lit = useMemo(() => new Set(marks?.regions ?? []), [marks]);
  const chosen = marks?.chosen ?? [];
  const lines = useMemo(() => {
    const picked = new Set(marks?.chosen ?? []), path = (ls: ReturnType<typeof linesRound>) => ls.map((l) => pathOf(l)).join('');
    return { lit: path(linesRound(new Set([...lit].filter((id) => !picked.has(id))), picked)), chosen: path(linesRound(picked)) };
  }, [marks, lit]);
  // The rest of the map goes darker, unless every region is an answer or you are looking at one yourself.
  const veiled = (lit.size > 0 || chosen.length > 0) && !marks?.anywhere && !selected;
  const tone = marks?.pick || !marks?.side ? 'choose' : marks.side;
  const sel = selected ? region(selected) : null;
  const close = s >= 1.15;
  // Pieces keep a readable size from afar and grow more slowly than the map close up.
  const ps = s < 1 ? Math.min(2.1, 1 / s) : 1 / Math.sqrt(s);
  const fs = Math.min(11, Math.max(6.4, 11.5 / s)) * textScale;

  /** Where a region's army stands, just above its name. */
  const spot = (id: string) => { const [x, y] = area(id).label; return [x, y - fs * 0.75 - 11 * ps]; };

  const tap = (id: string | null) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTap()) onSelect(id);
  };

  return (
    <div className="map" ref={frame} data-testid="map" data-scale={s.toFixed(3)}>
      <div className="stage" ref={stage}>
      <svg width={size.w + 2 * pad.x} height={size.h + 2 * pad.y} style={{ left: -pad.x, top: -pad.y }} role="group" aria-label="Map of the board" onClick={tap(null)}>
        <g transform={`translate(${view.x + pad.x} ${view.y + pad.y}) scale(${s})`}>
          <Ground />
          <g className="cells">
            {AREAS.map((a) => {
              const next = sel?.adjacent.includes(a.id);
              return (
                <path
                  key={a.id}
                  d={a.d}
                  data-region={a.id}
                  className={`cell${lit.has(a.id) ? ' lit' : ''}${chosen.includes(a.id) ? ' chosen' : ''}${selected === a.id ? ' sel' : ''}${next ? ' next' : ''}`}
                  onClick={tap(a.id)}
                >
                  <title>{region(a.id).name}</title>
                </path>
              );
            })}
          </g>
          {veiled && <path className="veil" d={`M-3000-3000H6000V6000H-3000Z${AREAS.filter((a) => lit.has(a.id) || chosen.includes(a.id) || a.id === spotted).map((a) => a.d).join('')}`} />}
          {lines.lit && (
            <g className={`lit-line ${tone}`}>
              <path className="lit-edge" d={lines.lit} strokeWidth={8 / s} />
              <path d={lines.lit} strokeWidth={6 / s} strokeDasharray={`${12 / s} ${8 / s}`} />
            </g>
          )}
          {lines.chosen && (
            <g className="lit-line picked">
              <path className="lit-edge" d={lines.chosen} strokeWidth={9 / s} />
              <path d={lines.chosen} strokeWidth={5 / s} />
            </g>
          )}
          {sel && (
            <path className="no-way" d={BORDERS.filter((b) => b.kind === 'blocked' && (b.a === sel.id || b.b === sel.id)).map((b) => pathOf(b.pts)).join('')} />
          )}
          <g className="pieces">
            {AREAS.map((a) => {
              const r = region(a.id);
              const placed = state.armies[a.id];
              const army = placed ?? marks?.ghosts?.[a.id];
              const [x, y] = a.label;
              const full = r.name.length * fs * 0.44;
              const lines = full > (a.box.x1 - a.box.x0) * 0.86 ? twoLines(r.name) : [r.name];
              const wide = Math.max(...lines.map((l) => l.length)) * fs * 0.44;
              const named = (fs * s > 8.6 && wide < (a.box.x1 - a.box.x0) * 1.1) || selected === a.id || spotted === a.id || (lit.has(a.id) && s > 0.62);
              const ring = (state.fellowship.mordor ?? -1) >= 0 ? a.id === 'gorgoroth' : state.fellowship.region === a.id;
              const shut = state.inside?.[a.id], people = state.people?.[a.id], taken = state.taken?.[a.id];
              // Stacked upward from the name: army, then settlement.
              const armyAt = named ? y - fs * 0.75 - (close ? 9.5 : 12.5) * ps : y - 8;
              const homeAt = army ? (close ? armyAt - 10.5 * ps : null) : named ? y - fs * 0.95 : y;
              return (
                <g key={a.id} data-piece={a.id}>
                  {r.settlement && homeAt !== null && (
                    <path className={`home ${r.nation ? `n-${r.nation}` : ''}`} transform={`translate(${x} ${homeAt}) scale(${ps * (close ? 0.95 : 0.8)})`} d={SETTLEMENT_PATH[r.settlement]} />
                  )}
                  {r.fortification && !army && (
                    <path className="fort" transform={`translate(${x} ${homeAt}) scale(${ps * 0.8})`} d="M-10 0V-9h4v3h3v-3h6v3h3v-3h4V0Z" />
                  )}
                  {army && (
                    <g transform={`translate(${x} ${armyAt}) scale(${ps})`}>
                      <ArmyToken army={army} ghost={!placed} close={close} />
                    </g>
                  )}
                  {shut && (
                    <g className="shut-in" transform={`translate(${x} ${armyAt - (close ? 21 : 25) * ps}) scale(${ps * 0.9})`}>
                      <path className="wall" d="M-15 12V-13h5v4h5v-4h10v4h5v-4h5v25Z" />
                      <ArmyToken army={shut} ghost={false} close={close} />
                    </g>
                  )}
                  {taken && r.settlement && (
                    <path className={`banner ${taken}`} transform={`translate(${x - (army ? (close ? 0 : 20) : 13) * ps} ${(homeAt ?? armyAt) - (army && close ? 9 : 3) * ps}) scale(${ps})`} d="M0 8V-10H11L8-6 11-2H0Z" />
                  )}
                  {people && (
                    <g className="people" transform={`translate(${x} ${(named ? y + fs * (lines.length > 1 ? 1.5 : 0.6) : armyAt + 15 * ps) + 7 * ps}) scale(${ps})`}>
                      {people.map((p, i) => (
                        <g key={p.name} transform={`translate(${(i - (people.length - 1) / 2) * 15} 0)`} className={`person ${p.side}`}>
                          <circle r="7" /><text y="3.4">{p.short}</text><title>{p.name}</title>
                        </g>
                      ))}
                    </g>
                  )}
                  {ring && (
                    <g className="ring-bearers" transform={`translate(${x + (army ? 23 : 17) * ps} ${(homeAt ?? armyAt) - 8 * ps}) scale(${ps})`}>
                      <circle r="7.5" className="rb-back" /><circle r="4.6" className="rb-ring" />
                      <title>The Fellowship</title>
                    </g>
                  )}
                  {named && (
                    <text className={`name${r.settlement ? ' held' : ''}`} x={x} y={y + fs * 0.3} fontSize={fs}>
                      {lines.map((l, i) => <tspan key={i} x={x} dy={i ? fs * 0.92 : 0}>{l}</tspan>)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
          {spotted && <g className="spot" data-spot={spotted}><path className="spot-edge" d={area(spotted).d} /><path className="spot-line" d={area(spotted).d} /></g>}
          {marks?.arrows && (
            <g className={`arrows ${marks.side ?? 'shadow'}`}>
              {marks.arrows.map(([a, b], i) => a !== b && <Arrow key={i} from={spot(a)} to={spot(b)} scale={ps} />)}
            </g>
          )}
        </g>
      </svg>
      </div>
      <div className="map-tools">
        <button type="button" onClick={() => zoomBy(1.5)} aria-label="Zoom in"><Icon name="plus" /></button>
        <button type="button" onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out"><Icon name="minus" /></button>
        <button type="button" onClick={() => flyTo(null)} aria-label="Show the whole map"><Icon name="whole" /></button>
      </div>
      {children}
    </div>
  );
}

/** One line for screen readers and the region card: "2 Regular, 1 Leader (Gondor)". */
export const armyText = (army: Army): string =>
  entries(army)
    .map(([n, f]) => `${figureList(n, f).map(([k, c]) => `${c} ${{ regular: 'Regular', elite: 'Elite', leader: 'Leader', nazgul: 'Nazgûl' }[k]}`).join(', ')} (${NATION_NAME[n]})`)
    .join('; ');
export const isRegion = (id: string) => id in AREA;
export { figureList };
