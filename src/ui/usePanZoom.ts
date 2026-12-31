// Pan, pinch, wheel and "fly to" for the map. The view is one scale (pixels per map unit) and one
// offset in pixels, so everything drawn can ask how big a unit is on this screen right now.
//
// Drawing the map is slow, above all in Safari on an iPad. So while a finger moves, the drawn map is only
// slid and stretched as a finished picture, without React. It is drawn afresh when the movement ends, or
// when the picture runs out: it reaches some way past the edges of the frame (PAD).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAP_H, MAP_W } from './mapGeometry';

export interface View { s: number; x: number; y: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
interface Size { w: number; h: number }

const TAP_SLOP = 8;
const MAX_SCALE = 5;
/** How far the drawn map reaches past each edge, and how far the map can be pulled off its edge, in frames. */
const PAD = 0.35, SLACK = 0.3;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fitScale = (z: Size) => Math.min(z.w / MAP_W, z.h / MAP_H);

/** Keep the map in reach: it can be pulled a little past its edges, so it always follows the finger. */
function bound(v: View, z: Size): View {
  const s = clamp(v.s, fitScale(z), MAX_SCALE);
  const axis = (at: number, map: number, frame: number) => {
    const room = frame - map * s, slack = frame * SLACK;
    return room >= 0 ? clamp(at, room / 2 - slack, room / 2 + slack) : clamp(at, room - slack, slack);
  };
  return { s, x: axis(v.x, MAP_W, z.w), y: axis(v.y, MAP_H, z.h) };
}
/** The same, edge to edge: for views the app chooses itself. */
function neat(v: View, z: Size): View {
  const s = clamp(v.s, fitScale(z), MAX_SCALE);
  const axis = (at: number, map: number, frame: number) => (map * s <= frame ? (frame - map * s) / 2 : clamp(at, frame - map * s, 0));
  return { s, x: axis(v.x, MAP_W, z.w), y: axis(v.y, MAP_H, z.h) };
}

export function usePanZoom() {
  const frame = useRef<HTMLDivElement>(null);
  /** Holds the drawing; this is what slides. */
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 0, h: 0 });
  /** The view the map is drawn for. */
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const zone = useRef(size);
  const drawn = useRef(view);
  /** The view on screen right now. */
  const now = useRef(view);
  const target = useRef<Box | null>(null);
  const anim = useRef(0);
  const later = useRef(0);
  const travel = useRef(0);

  /** Slide the picture to where the view is. */
  const slide = useCallback(() => {
    const el = stage.current;
    if (!el) return;
    const d = drawn.current, v = now.current, k = v.s / d.s, x = v.x - k * d.x, y = v.y - k * d.y;
    el.style.transform = k === 1 && x === 0 && y === 0 ? '' : `translate3d(${x}px, ${y}px, 0) scale(${k})`;
  }, []);
  const redraw = useCallback(() => { clearTimeout(later.current); setView(now.current); }, []);
  // The new drawing and the end of the sliding must reach the screen together.
  useLayoutEffect(() => { drawn.current = view; slide(); }, [view, slide]);

  /** Show a view: at once as a picture, and redrawn only if the picture has run out. */
  const show = useCallback((v: View) => {
    now.current = v;
    const z = zone.current, d = drawn.current, k = v.s / d.s;
    const left = v.x - k * d.x - k * z.w * PAD, top = v.y - k * d.y - k * z.h * PAD, w = k * z.w * (1 + 2 * PAD), h = k * z.h * (1 + 2 * PAD);
    // Past the map's own edge there is only sea, so nothing is missing there.
    const short = (at: number, len: number, frameLen: number, mapAt: number, mapLen: number) => at > Math.max(0, mapAt) || at + len < Math.min(frameLen, mapAt + mapLen);
    if (short(left, w, z.w, v.x, MAP_W * v.s) || short(top, h, z.h, v.y, MAP_H * v.s)) redraw();
    slide();
  }, [redraw, slide]);

  const viewFor = (b: Box | null, z: Size): View => {
    if (!b) return neat({ s: 0, x: 0, y: 0 }, z);
    const s = clamp(Math.min(z.w / (b.x1 - b.x0), z.h / (b.y1 - b.y0)), fitScale(z), 2.6);
    return neat({ s, x: z.w / 2 - ((b.x0 + b.x1) / 2) * s, y: z.h / 2 - ((b.y0 + b.y1) / 2) * s }, z);
  };

  const stop = () => cancelAnimationFrame(anim.current);

  /** Move the view to show a box (or the whole map for null). */
  const flyTo = useCallback((b: Box | null) => {
    target.current = b;
    const z = zone.current, from = now.current;
    if (!z.w) return;
    const to = viewFor(b, z);
    stop();
    const jump = () => { now.current = to; redraw(); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return jump();
    const t0 = performance.now();
    const tick = (time: number) => {
      const t = clamp((time - t0) / 420, 0, 1);
      if (t === 1) return jump();
      const e = 1 - (1 - t) ** 3;
      // Zoom by ratio, and keep the frame's centre moving in a straight line on the map.
      const s = from.s * (to.s / from.s) ** e;
      const cx = (v: View) => (z.w / 2 - v.x) / v.s;
      const cy = (v: View) => (z.h / 2 - v.y) / v.s;
      show({ s, x: z.w / 2 - (cx(from) + (cx(to) - cx(from)) * e) * s, y: z.h / 2 - (cy(from) + (cy(to) - cy(from)) * e) * s });
      anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, [redraw, show]);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => {
      const z = { w: el.clientWidth, h: el.clientHeight }, old = zone.current;
      if (!z.w || (z.w === old.w && z.h === old.h)) return;
      stop();
      zone.current = z;
      setSize(z);
      now.current = viewFor(target.current, z);
      setView(now.current);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { ro.disconnect(); stop(); clearTimeout(later.current); };
  }, []);

  const zoomAt = useCallback((px: number, py: number, factor: number) => {
    stop();
    const v = now.current, s = clamp(v.s * factor, fitScale(zone.current), MAX_SCALE);
    show(bound({ s, x: px - (px - v.x) * (s / v.s), y: py - (py - v.y) * (s / v.s) }, zone.current));
  }, [show]);

  // Fingers, mouse and wheel. These are plain listeners: they must be able to stop the browser's own
  // scrolling and zooming, and a move must not wait for React. After the first touch they listen on the
  // whole window, so a drag goes on wherever the finger is. (Capturing the pointer ended drags early in Safari.)
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let queued = 0;
    const local = (x: number, y: number) => { const r = el.getBoundingClientRect(); return [x - r.left, y - r.top] as const; };
    /** What the fingers did since the last frame: where their middle was, and how far apart. */
    const grip = () => {
      const [a, b] = [...fingers.values()];
      return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) } : a ? { ...a, d: 0 } : null;
    };
    let held = grip();

    const move = () => {
      queued = 0;
      const g = grip();
      if (!g || !held) return;
      if (travel.current > TAP_SLOP) {
        const v = now.current, s = clamp(v.s * (g.d && held.d ? g.d / held.d : 1), fitScale(zone.current), MAX_SCALE);
        const [mx, my] = local(g.x, g.y), [ox, oy] = local(held.x, held.y);
        show(bound({ s, x: mx - (ox - v.x) * (s / v.s), y: my - (oy - v.y) * (s / v.s) }, zone.current));
        held = g;
      }
    };
    const onMove = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId);
      if (!p) return;
      travel.current += Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (fingers.size > 1) travel.current = TAP_SLOP + 1;
      p.x = e.clientX; p.y = e.clientY;
      // Many moves can come between two frames: act on the last.
      if (!queued) queued = requestAnimationFrame(move);
    };
    const onEnd = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      if (queued) { cancelAnimationFrame(queued); move(); }
      fingers.delete(e.pointerId);
      held = grip();
      if (fingers.size) return;
      listen(false);
      if (now.current !== drawn.current) redraw();
    };
    const listen = (on: boolean) => {
      const f = on ? window.addEventListener : window.removeEventListener;
      f('pointermove', onMove as EventListener); f('pointerup', onEnd as EventListener); f('pointercancel', onEnd as EventListener);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stop();
      // A finger that vanished without a word must not turn the next drag into a pinch.
      if (e.isPrimary) fingers.clear();
      if (fingers.size === 0) { travel.current = 0; listen(true); }
      if (fingers.size < 2) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      held = grip();
    };
    const onTouch = (e: TouchEvent) => { if (e.cancelable && (e.touches.length > 1 || travel.current > TAP_SLOP)) e.preventDefault(); };
    const no = (e: Event) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = local(e.clientX, e.clientY);
      zoomAt(x, y, Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
      clearTimeout(later.current);
      later.current = window.setTimeout(redraw, 140);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('touchmove', onTouch, { passive: false });
    el.addEventListener('gesturestart', no);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      listen(false);
      cancelAnimationFrame(queued);
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('touchmove', onTouch);
      el.removeEventListener('gesturestart', no); el.removeEventListener('wheel', onWheel);
    };
  }, [redraw, show, zoomAt]);

  return {
    frame,
    stage,
    size,
    view,
    /** How far the drawing reaches past the frame, in pixels. */
    pad: { x: Math.round(size.w * PAD), y: Math.round(size.h * PAD) },
    flyTo,
    zoomBy: (f: number) => { zoomAt(size.w / 2, size.h / 2, f); redraw(); },
    /** False when a click only ends a drag or a pinch. */
    isTap: () => travel.current <= TAP_SLOP,
  };
}
