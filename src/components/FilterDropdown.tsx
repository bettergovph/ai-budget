/**
 * The reviewer's checkbox dropdown (ReviewFilterBar.tsx, `/hgab/2027/review`), on its own so other pages' filters can
 * use it without the reviewer: the Senate's DPWH projects and programs, the bicam's annexes (their bicam labels).
 * Styles: hgab-review.css (`.rv-dd*`, `.rv-check*`); outside the reviewer, give the wrapper `--rv-flag`.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import '../hgab-review.css';

const n = (v: number) => v.toLocaleString('en-US');

/** A filter button in the bar that opens a panel of checkboxes; closes on Escape or a click outside. */
export function Dropdown({ label, count, active, wide, children }: { label: string; count?: number; active?: boolean; wide?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // A panel opened near the right edge (the Senate filter's two groups) moves left to stay on screen.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!open || !panel.current) { setShift(0); return; }
    const r = panel.current.getBoundingClientRect();
    const over = r.right + shift - (document.documentElement.clientWidth - 8);
    setShift(over > 0 ? Math.min(over, Math.max(0, r.left + shift - 8)) : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', click);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className={`rv-dd ${active ? 'is-active' : ''} ${open ? 'is-open' : ''}`} ref={ref}>
      <button type="button" className="rv-dd-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        {label}{count ? <b>{count}</b> : null}<span className="rv-dd-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div ref={panel} className={`rv-dd-panel ${wide ? 'is-wide' : ''}`} role="group" aria-label={label}
          style={shift ? { transform: `translateX(-${shift}px)` } : undefined}>{children}</div>
      )}
    </div>
  );
}

/** One checkbox: its label, and how many projects it would keep beside a bar. */
export function Check({ checked, onChange, label, note, k, max, disabled }: {
  checked: boolean; onChange: () => void; label: ReactNode; note?: ReactNode; k: number; max: number; disabled?: boolean;
}) {
  return (
    <label className={`rv-check ${checked ? 'is-on' : ''} ${!checked && (disabled ?? k === 0) ? 'is-off' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={!checked && (disabled ?? k === 0)} />
      <span className="rv-check-label">{label}{note && <small>{note}</small>}</span>
      <span className="rv-check-n">{n(k)}</span>
      <span className="rv-check-bar" aria-hidden="true"><span style={{ width: `${(k / Math.max(1, max)) * 100}%` }} /></span>
    </label>
  );
}

export function PanelFoot({ children }: { children: ReactNode }) { return <div className="rv-dd-foot">{children}</div>; }
