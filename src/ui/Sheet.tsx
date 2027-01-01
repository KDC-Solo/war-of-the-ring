// A dialog over the page: takes the focus, closes on Escape or a tap outside, gives the focus back.

import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';

/** `page`: give it a new value when the content changes, so that the new page starts unscrolled. */
export function Sheet({ title, className = '', page, onClose, children }: { title: string; className?: string; page?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div key={page} className="sheet-in">
        <header><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
