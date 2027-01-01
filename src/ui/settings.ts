// Choices remembered on this device: text size, keeping the screen awake, reminders, and when the app was last used.
// How Dune does it, which has proved itself on an iPad at the table.

import { useEffect, useState } from 'react';

const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string): void => { try { localStorage.setItem(k, v); } catch { /* private mode: it holds for this visit */ } };

// ---- text size ---------------------------------------------------------------------------------------
export type TextSize = 'small' | 'normal' | 'large' | 'larger';
export const TEXT_SIZES: { id: TextSize; label: string; scale: number }[] = [
  { id: 'small', label: 'Small', scale: 0.9 }, { id: 'normal', label: 'Normal', scale: 1 }, { id: 'large', label: 'Large', scale: 1.125 }, { id: 'larger', label: 'Larger', scale: 1.25 },
];
export function useTextSize() {
  const [size, setSize] = useState<TextSize>(() => { const v = get('wotr.textSize'); return TEXT_SIZES.some((t) => t.id === v) ? (v as TextSize) : 'normal'; });
  const scale = TEXT_SIZES.find((t) => t.id === size)!.scale;
  useEffect(() => { document.documentElement.style.fontSize = scale === 1 ? '' : `${scale * 100}%`; put('wotr.textSize', size); }, [size, scale]);
  return { size, setSize, scale };
}

// ---- keep the screen awake -------------------------------------------------------------------------------
type Lock = { released: boolean; release(): Promise<void>; addEventListener(t: 'release', f: () => void): void };
type WakeNav = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Lock> } };
export const canStayAwake = (): boolean => !!(navigator as WakeNav).wakeLock;
/** The browser lets go whenever the app is hidden, so ask again on coming back, and at the next tap if it wanted one. */
export function useKeepAwake() {
  const [on, setOn] = useState(() => get('wotr.keepAwake') === 'on');
  const [held, setHeld] = useState(false);
  useEffect(() => {
    put('wotr.keepAwake', on ? 'on' : 'off');
    if (!on || !canStayAwake()) return;
    let lock: Lock | null = null, over = false, asking = false;
    const ask = async () => {
      if (over || asking || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      asking = true;
      try {
        const l = await (navigator as WakeNav).wakeLock!.request('screen');
        if (over) { void l.release(); return; }
        lock = l; setHeld(true);
        l.addEventListener('release', () => setHeld(false));
      } catch { setHeld(false); } finally { asking = false; }
    };
    const again = () => void ask();
    void ask();
    document.addEventListener('visibilitychange', again);
    document.addEventListener('pointerdown', again);
    return () => { over = true; document.removeEventListener('visibilitychange', again); document.removeEventListener('pointerdown', again); if (lock && !lock.released) void lock.release(); setHeld(false); };
  }, [on]);
  return { on, setOn, held };
}

// ---- learning the game -----------------------------------------------------------------------------------
/** The pages of the lessons already seen. */
export function useLearning() {
  const [seen, setSeen] = useState<string[]>(() => { try { const l: unknown = JSON.parse(get('wotr.learned') ?? '[]'); return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } });
  useEffect(() => { if (seen.length) put('wotr.learned', JSON.stringify(seen)); }, [seen]);
  return { seen, saw: (id: string) => setSeen((l) => (l.includes(id) ? l : [...l, id])) };
}
export type Learning = ReturnType<typeof useLearning>;

// ---- coming back after a break -----------------------------------------------------------------------------
/** Longer away than this and the rules may need refreshing: more than a dinner, less than a night. */
const BREAK = 3 * 60 * 60 * 1000;
export function sinceText(last: number, now: number): string {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
  const days = day(now) - day(last);
  return days <= 0 ? 'earlier today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30)} months ago`;
}
/** When the last evening of play ended, if there has been a break since; and the steps already explained this evening. */
export function useSitting() {
  const [away, setAway] = useState<number | null>(() => { const last = Number(get('wotr.lastUsed')); return last && Date.now() - last > BREAK ? last : null; });
  const [seen, setSeen] = useState<string[]>(() => { try { return away ? [] : (JSON.parse(get('wotr.seen') ?? '[]') as string[]); } catch { return []; } });
  const [reminders, setReminders] = useState(() => get('wotr.reminders') !== 'off');
  const [asks, setAsks] = useState(() => get('wotr.askCards') !== 'off');
  useEffect(() => { put('wotr.askCards', asks ? 'on' : 'off'); }, [asks]);
  useEffect(() => { put('wotr.seen', JSON.stringify(seen)); }, [seen]);
  useEffect(() => { put('wotr.reminders', reminders ? 'on' : 'off'); }, [reminders]);
  useEffect(() => {
    const check = () => { const last = Number(get('wotr.lastUsed')); if (document.visibilityState === 'visible' && last && Date.now() - last > BREAK) { setAway(last); setSeen([]); } };
    // The tap that wakes a forgotten app counts as a return before it counts as play.
    const used = () => { check(); put('wotr.lastUsed', String(Date.now())); };
    document.addEventListener('visibilitychange', check);
    document.addEventListener('pointerdown', used, true);
    return () => { document.removeEventListener('visibilitychange', check); document.removeEventListener('pointerdown', used, true); };
  }, []);
  return { away, welcomed: () => setAway(null), seen, saw: (k: string) => setSeen((l) => (l.includes(k) ? l : [...l, k])), reminders, setReminders, asks, setAsks };
}
export type Sitting = ReturnType<typeof useSitting>;
