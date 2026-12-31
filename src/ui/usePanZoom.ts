// Pan, pinch, wheel and "fly to" for the map. The view is one scale (pixels per map unit) and one
// offset in pixels, so everything drawn can ask how big a unit is on this screen right now.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAP_H, MAP_W } from './mapGeometry';

export interface View { s: number; x: number; y: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
interface Size { w: number; h: number }

const TAP_SLOP = 8;
const MAX_SCALE = 5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fitScale = (z: Size) => Math.min(z.w / MAP_W, z.h / MAP_H);

/** Keep the map on screen: centred when it is smaller than the frame, edge to edge when larger. */
function bound(v: View, z: Size): View {
  const s = clamp(v.s, fitScale(z), MAX_SCALE);
  const axis = (at: number, map: number, frame: number) => (map * s <= frame ? (frame - map * s) / 2 : clamp(at, frame - map * s, 0));
  return { s, x: axis(v.x, MAP_W, z.w), y: axis(v.y, MAP_H, z.h) };
}

export function usePanZoom() {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const live = useRef({ view, size });
  live.current = { view, size };
  const target = useRef<Box | null>(null);
  const anim = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travel = useRef(0);

  const viewFor = (b: Box | null, z: Size): View => {
    if (!b) return bound({ s: 0, x: 0, y: 0 }, z);
    const s = clamp(Math.min(z.w / (b.x1 - b.x0), z.h / (b.y1 - b.y0)), fitScale(z), 2.6);
    return bound({ s, x: z.w / 2 - ((b.x0 + b.x1) / 2) * s, y: z.h / 2 - ((b.y0 + b.y1) / 2) * s }, z);
  };

  const stop = () => cancelAnimationFrame(anim.current);

  /** Move the view to show a box (or the whole map for null). */
  const flyTo = useCallback((b: Box | null) => {
    target.current = b;
    const { size: z, view: from } = live.current;
    if (!z.w) return;
    const to = viewFor(b, z);
    stop();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setView(to);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - t0) / 480, 0, 1);
      const e = 1 - (1 - t) ** 3;
      // Zoom by ratio, and keep the frame's centre moving in a straight line on the map.
      const s = from.s * (to.s / from.s) ** e;
      const cx = (v: View) => (z.w / 2 - v.x) / v.s;
      const cy = (v: View) => (z.h / 2 - v.y) / v.s;
      const mx = cx(from) + (cx(to) - cx(from)) * e;
      const my = cy(from) + (cy(to) - cy(from)) * e;
      setView(t === 1 ? to : { s, x: z.w / 2 - mx * s, y: z.h / 2 - my * s });
      if (t < 1) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, []);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const z = { w: el.clientWidth, h: el.clientHeight };
      const old = live.current.size;
      if (!z.w || (z.w === old.w && z.h === old.h)) return;
      stop();
      live.current.size = z;
      setSize(z);
      setView(viewFor(target.current, z));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { ro.disconnect(); stop(); };
  }, []);

  const zoomAt = (px: number, py: number, factor: number) => {
    stop();
    setView((v) => {
      const s = clamp(v.s * factor, fitScale(live.current.size), MAX_SCALE);
      return bound({ s, x: px - (px - v.x) * (s / v.s), y: py - (py - v.y) * (s / v.s) }, live.current.size);
    });
  };
  const local = (x: number, y: number) => {
    const r = frame.current!.getBoundingClientRect();
    return [x - r.left, y - r.top] as const;
  };

  // The wheel must not scroll the page, which needs a listener React does not mark as passive.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = local(e.clientX, e.clientY);
      zoomAt(x, y, Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      stop();
      if (pointers.current.size === 0) travel.current = 0;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = pointers.current.get(e.pointerId);
      if (!p) return;
      const before = [...pointers.current.values()].map((q) => ({ ...q }));
      travel.current += Math.hypot(e.clientX - p.x, e.clientY - p.y);
      // Only a real drag takes the pointer: a tap must still reach the region under it.
      if (travel.current > TAP_SLOP && !frame.current!.hasPointerCapture(e.pointerId)) frame.current!.setPointerCapture(e.pointerId);
      p.x = e.clientX;
      p.y = e.clientY;
      const after = [...pointers.current.values()];
      const [a0, b0] = before;
      const [a1, b1] = after;
      if (a0 && b0 && a1 && b1) {
        travel.current = TAP_SLOP + 1;
        const mid = (a: typeof a0, b: typeof a0) => local((a.x + b.x) / 2, (a.y + b.y) / 2);
        const [mx, my] = mid(a1, b1);
        const [ox, oy] = mid(a0, b0);
        const grow = Math.hypot(a1.x - b1.x, a1.y - b1.y) / Math.max(1, Math.hypot(a0.x - b0.x, a0.y - b0.y));
        setView((v) => {
          const s = clamp(v.s * grow, fitScale(live.current.size), MAX_SCALE);
          return bound({ s, x: mx - (ox - v.x) * (s / v.s), y: my - (oy - v.y) * (s / v.s) }, live.current.size);
        });
      } else if (a0 && a1 && travel.current > TAP_SLOP) {
        setView((v) => bound({ ...v, x: v.x + a1.x - a0.x, y: v.y + a1.y - a0.y }, live.current.size));
      }
    },
    onPointerUp: (e: React.PointerEvent) => void pointers.current.delete(e.pointerId),
    onPointerCancel: (e: React.PointerEvent) => void pointers.current.delete(e.pointerId),
    onPointerLeave: (e: React.PointerEvent) => void pointers.current.delete(e.pointerId),
  };

  return {
    frame,
    size,
    view,
    handlers,
    flyTo,
    zoomBy: (f: number) => zoomAt(size.w / 2, size.h / 2, f),
    /** False when a click only ends a drag or a pinch. */
    isTap: () => travel.current <= TAP_SLOP,
  };
}
