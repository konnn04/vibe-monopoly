import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { play } from '../game/audio';
import { Icon } from './shared';

export interface Option<T> { value: T; label: string; note?: string; icon?: React.ReactNode }

/** Drop-down list. Works with mouse, touch and keyboard, and opens upwards when there is no room below. */
export function Select<T extends string | number>({ label, value, options, onChange, icon, bare }: { label: string; value: T; options: readonly Option<T>[]; onChange: (v: T) => void; icon?: React.ReactNode; bare?: boolean }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [place, setPlace] = useState<React.CSSProperties>({});
  const now = Math.max(0, options.findIndex((o) => o.value === value));

  const show = () => { void play('ui-click'); setAt(now); setOpen(true); };
  const choose = (i: number) => { void play('ui-click'); setOpen(false); button.current?.focus(); if (options[i].value !== value) onChange(options[i].value); };

  useLayoutEffect(() => {
    if (!open) return;
    const r = button.current!.getBoundingClientRect();
    const below = innerHeight - r.bottom - 14, above = r.top - 14;
    const need = Math.min(340, list.current!.scrollHeight + 4);
    const up = below < need && above > below;
    const width = Math.max(r.width, 190);
    setPlace({ width, left: Math.max(8, Math.min(r.left, innerWidth - width - 8)), maxHeight: Math.min(340, up ? above : below), ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
    list.current!.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' });
    const away = (e: Event) => { if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    const shut = () => setOpen(false);
    addEventListener('pointerdown', away, true);
    addEventListener('resize', shut);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('resize', shut); };
  }, [open, at]);

  const key = (e: React.KeyboardEvent) => {
    const move = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (move !== undefined) setAt(Math.min(options.length - 1, Math.max(0, move)));
    else if (e.key === 'Enter' || e.key === ' ') choose(at);
    else if (e.key === 'Escape') { setOpen(false); button.current?.focus(); }
    else if (e.key === 'Tab') { setOpen(false); return; }
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={`select ${bare ? 'bare' : ''}`}>
      <button ref={button} type="button" className="select-box" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${options[now].label}`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}>
        {icon}
        <span className="select-text">{!bare && <small>{label}</small>}<b>{options[now].label}</b></span>
        <Icon name="down" />
      </button>
      {open && createPortal(
        <ul ref={list} role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={`${id}-${at}`} className="select-list" style={place} onKeyDown={key}>
          {options.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={o.value === value} className={`${i === at ? 'at' : ''} ${o.value === value ? 'on' : ''}`} onPointerMove={() => i !== at && setAt(i)} onClick={() => choose(i)}>
              {o.icon}
              <span><b>{o.label}</b>{o.note && <small>{o.note}</small>}</span>
              {o.value === value && <Icon name="check" />}
            </li>
          ))}
        </ul>,
        document.body
      )}
    </div>
  );
}
