import { describe, expect, it } from 'vitest';
import { loadState, readState, saveState } from './persistence';
import { FREE_NATIONS, NATIONS, SHADOW_NATIONS, region } from './regions';
import { ALL_FIGURES, REINFORCEMENTS, START, figures, starterIn } from './setup';
import { finishSetup, isPlaced, newGame, placeAll, placeStart, unplaced, unplaceStart } from './state';

describe('starting armies', () => {
  it('add up to the figures in the box', () => {
    expect(ALL_FIGURES).toEqual({
      dwarves: figures(5, 5, 4),
      elves: figures(5, 10, 4),
      gondor: figures(15, 5, 4),
      north: figures(10, 5, 4),
      rohan: figures(10, 5, 4),
      isengard: figures(12, 6, 0),
      sauron: figures(36, 6, 8),
      southrons: figures(24, 6, 0),
    });
    // The rulebook counts 75 blue and 90 red army figures, with 20 Leaders and 8 Nazgûl on top.
    const sum = (ns: readonly (keyof typeof ALL_FIGURES)[]) => ns.reduce((t, n) => t + ALL_FIGURES[n].regular + ALL_FIGURES[n].elite, 0);
    expect(sum(FREE_NATIONS)).toBe(75);
    expect(sum(SHADOW_NATIONS)).toBe(90);
  });

  it('stand in their own nation', () => {
    for (const n of NATIONS) {
      for (const id of Object.keys(START[n])) {
        expect(region(id).nation ?? n, id).toBe(n);
        expect(starterIn(id)).toBe(n);
      }
    }
  });
});

describe('setting up', () => {
  it('moves figures from the reserve to the board and back', () => {
    const s = newGame();
    const one = placeStart(s, 'erebor');
    expect(one.armies.erebor).toEqual({ dwarves: figures(1, 2, 1) });
    expect(one.reserve.dwarves).toEqual(figures(4, 3, 3));
    expect(placeStart(one, 'erebor')).toBe(one);
    expect(unplaceStart(one, 'erebor')).toEqual(s);
    expect(placeStart(s, 'fangorn')).toBe(s);
  });

  it('leaves exactly the rulebook reinforcements', () => {
    const s = placeAll(newGame(), NATIONS);
    expect(s.reserve).toEqual(REINFORCEMENTS);
    expect(Object.keys(s.armies)).toHaveLength(35);
  });

  it('cannot finish with armies missing', () => {
    const half = placeAll(newGame(), FREE_NATIONS);
    expect(finishSetup(half).stage).toBe('setup');
    expect(unplaced(half, NATIONS)).toHaveLength(16);
    expect(finishSetup(placeAll(half, SHADOW_NATIONS)).stage).toBe('ready');
    expect(isPlaced(half, 'umbar')).toBe(false);
  });
});

describe('saving', () => {
  const box = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
  };

  it('brings the same game back', () => {
    const st = box();
    const s = placeAll(newGame(), ['rohan']);
    saveState(s, st);
    expect(loadState(st)).toEqual(s);
  });

  it('turns down saves it cannot use', () => {
    const s = newGame();
    for (const bad of [null, 3, [], {}, { ...s, v: 2 }, { ...s, armies: { nowhere: {} } }, { ...s, armies: { bree: { north: { regular: -1 } } } }, { ...s, reserve: {} }]) {
      expect(readState(bad)).toBeNull();
    }
    const st = box();
    st.setItem('wotr.state.v1', '{broken');
    expect(loadState(st)).toBeNull();
  });
});
