// Full screen, installing the app, and noticing a new version.

import { useCallback, useEffect, useState } from 'react';

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
/** Older Safari on the iPad knows full screen only under its own names. */
type OldDoc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void };
type OldEl = HTMLElement & { webkitRequestFullscreen?: () => void };

// The browser offers installing once, early, perhaps before React is up: keep the offer.
let offer: InstallEvent | null = null;
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; tell(); });
  window.addEventListener('appinstalled', () => { offer = null; tell(); });
}

/** An iPad says it is a Mac, but no Mac has a touch screen. */
const onApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const asApp = () => window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isFull = () => { const d = document as OldDoc; return !!(d.fullscreenElement ?? d.webkitFullscreenElement); };

export function useScreen() {
  const [full, setFull] = useState(isFull);
  const [installed, setInstalled] = useState(asApp);
  const [canInstall, setCanInstall] = useState(offer !== null);
  useEffect(() => {
    const onFull = () => setFull(isFull()), onOffer = () => { setCanInstall(offer !== null); setInstalled(asApp()); };
    document.addEventListener('fullscreenchange', onFull);
    document.addEventListener('webkitfullscreenchange', onFull);
    heard.add(onOffer); onOffer();
    return () => { document.removeEventListener('fullscreenchange', onFull); document.removeEventListener('webkitfullscreenchange', onFull); heard.delete(onOffer); };
  }, []);

  const d = document as OldDoc, apple = onApple();
  const flipFull = useCallback(() => {
    const doc = document as OldDoc, el = document.documentElement as OldEl;
    // A browser may refuse; then everything simply stays as it is.
    try {
      const done = isFull() ? (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.()) : (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
      void Promise.resolve(done).catch(() => {});
    } catch { /* the same */ }
  }, []);
  const install = useCallback(async () => {
    const e = offer;
    if (!e) return;
    offer = null; tell();
    await e.prompt();
  }, []);
  return {
    full, flipFull,
    /** iPhones have no full screen. On an iPad it also hides the clock and battery, even for an app on the Home Screen. */
    canFull: !!(d.fullscreenEnabled || d.webkitFullscreenEnabled),
    installed, canInstall, install, apple,
  };
}
export type Screen = ReturnType<typeof useScreen>;

/** True once a newer version has been fetched: it shows after a reload, and the game is saved. */
export function useNewVersion(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    // On the very first visit the worker takes over too, but nothing is new.
    let old = sw.controller !== null;
    const onChange = () => { if (old) setReady(true); old = true; };
    // An app on the Home Screen may stay open for days: look again whenever it comes back into view.
    const look = () => { if (document.visibilityState === 'visible') void sw.getRegistration().then((r) => r?.update()).catch(() => {}); };
    sw.addEventListener('controllerchange', onChange);
    document.addEventListener('visibilitychange', look);
    return () => { sw.removeEventListener('controllerchange', onChange); document.removeEventListener('visibilitychange', look); };
  }, []);
  return ready;
}
