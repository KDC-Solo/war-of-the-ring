// Every picture in the app is drawn here for this project: the figures, the nations' marks, the
// settlements and the buttons. Nothing is copied from the printed game.

import type { ReactNode } from 'react';
import type { Nation, Settlement } from '../engine/regions';

const box = (size: number, children: ReactNode, label?: string) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    {children}
  </svg>
);

/** Figures, as solid shapes on a 24 x 24 grid. */
export const FIGURE_PATH = {
  regular: 'M12 2.6a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6ZM6 10.6h12v4.2c0 3.4-2.4 5.6-6 7-3.6-1.4-6-3.6-6-7Z',
  elite: 'M11.2.8h1.6v3.1a4 4 0 0 1 3.4 4v2.3H7.8V7.9a4 4 0 0 1 3.4-4ZM3.8 11.4h16.4v3.2c0 4.2-3.2 6.8-8.2 8.6-5-1.8-8.2-4.4-8.2-8.6Zm8.2 1.9-1.3 2.7-2.9.4 2.1 2-.5 2.9 2.6-1.4 2.6 1.4-.5-2.9 2.1-2-2.9-.4Z',
  leader: 'M5 1.5h2V3h12.5l-3.2 4 3.2 4H7v11.5H5Z',
  nazgul: 'M12 1.5c4.2 0 6.3 3.3 6.3 7.3 0 2.5.5 4.4 1.5 6.5 1 2.2 1.4 4.3 1.4 7.2H2.8c0-2.9.4-5 1.4-7.2 1-2.1 1.5-4 1.5-6.5 0-4 2.1-7.3 6.3-7.3Zm0 3.6c-2.2 0-3.3 1.7-3.3 3.7 0 2.2 1.5 4.2 3.3 4.2s3.3-2 3.3-4.2c0-2-1.1-3.7-3.3-3.7Z',
} as const;
export type FigureKind = keyof typeof FIGURE_PATH;
export const FIGURE_NAME: Record<FigureKind, string> = { regular: 'Regular', elite: 'Elite', leader: 'Leader', nazgul: 'Nazgûl' };

export const FigureIcon = ({ kind, size = 22 }: { kind: FigureKind; size?: number }) =>
  box(size, <path d={FIGURE_PATH[kind]} fill="currentColor" fillRule="evenodd" />);

/** A simple mark for each nation, drawn as strokes on a 24 x 24 grid. */
export const NATION_MARK: Record<Nation, string> = {
  dwarves: 'M12 21V9M5 4h14v5H5Z',
  elves: 'M12 2.5v19M2.5 12h19M5.5 5.5l13 13M18.5 5.5l-13 13',
  gondor: 'M12 21.5V9M12 14l-5-4M12 14l5-4M12 9 8.5 5M12 9l3.5-4M7 10 4 9.5M17 10l3-.5M8 21.5h8',
  north: 'M7 3c9 2.5 9 15.5 0 18M7 3v18M4 12h16M17 9l3 3-3 3',
  rohan: 'M7.5 20.5H5C3.5 9 6.5 3.5 12 3.5S20.5 9 19 20.5h-2.5C17.5 11 16 7 12 7S6.5 11 7.5 20.5Z',
  isengard: 'M9 21.5 10 7 8 2.5l3 2 1-3 1 3 3-2L14 7l1 14.5Z',
  sauron: 'M2 12c3-4.7 6.5-7 10-7s7 2.3 10 7c-3 4.7-6.5 7-10 7s-7-2.3-10-7ZM12 6.5c1.8 3.7 1.8 7.3 0 11-1.8-3.7-1.8-7.3 0-11Z',
  southrons: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M19.4 4.6l-2.1 2.1M6.7 17.3l-2.1 2.1',
};
export const NationIcon = ({ nation, size = 22 }: { nation: Nation; size?: number }) => (
  <span className={`nation-chip n-${nation}`} style={{ width: size + 8, height: size + 8 }}>
    {box(size, <path d={NATION_MARK[nation]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
  </span>
);

/** Settlements, standing on the point (0, 0). */
export const SETTLEMENT_PATH: Record<Settlement, string> = {
  stronghold: 'M-11 0V-10h2.5v-2.5h2.5v2.5h2V-17h1.6v-2.5H-.8V-17H.8v-2.5H2.4V-17H4v7h2v-2.5h2.5v2.5H11V0H2.5v-3.5a2.5 2.5 0 0 0-5 0V0Z',
  city: 'M-10 0v-7l4-3.5 4 3.5v-6.5L1.5-17 5-13.5V-8l1.5-1.3L10-6V0H3v-3.5H-.5V0Z',
  town: 'M-7.5 0v-6L-3-10 1.5-6v2L4.2-6.2 7.5-3.5V0Z',
};
export const SettlementIcon = ({ kind, size = 24 }: { kind: Settlement; size?: number }) => (
  <svg viewBox="-12 -20 24 21" width={size} height={size * 0.88} aria-hidden>
    <path d={SETTLEMENT_PATH[kind]} fill="currentColor" />
  </svg>
);

const UI = {
  undo: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-4',
  moon: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.4 6.4 0 0 0 10 10Z',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  full: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  unfull: 'M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7',
  back: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  history: 'M4.5 12a7.5 7.5 0 1 1 2.2 5.3M4.5 17.5V13h4.5M12 8v4.5l3 2',
  help: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM9.6 9.5a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.6M12 16.6v.1',
  cards: 'M4 6.5h10v14H4ZM8 6.5v-3h12v14h-6',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.8c-.6.5-.9 1.2-.9 2.2H9.4c0-1-.3-1.7-.9-2.2A6 6 0 0 1 12 3Z',
  share: 'M12 15V3.5M8 7l4-3.5L16 7M7 10.5H5.5V21h13V10.5H17',
  addbox: 'M5 4h14v16H5ZM12 8.5v7M8.5 12h7',
  whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5 20.5 20.5',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
} as const;
export const Icon = ({ name, size = 20 }: { name: keyof typeof UI; size?: number }) =>
  box(size, <path d={UI[name]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />);
