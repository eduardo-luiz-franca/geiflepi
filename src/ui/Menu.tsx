import { useEffect, useRef, useState } from 'react';

export interface MenuItem {
  title: string;
  hint?: string;
  run: () => void;
}

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label} ▾</button>
      {open && (
        <ul role="menu">
          {items.map((x) => (
            <li key={x.title} role="none">
              <button role="menuitem" onClick={() => (setOpen(false), x.run())}>
                <b>{x.title}</b>
                {x.hint && <small>{x.hint}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}