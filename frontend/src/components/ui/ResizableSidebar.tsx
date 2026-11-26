import { type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

interface Props {
  side: 'left' | 'right';
  label: string;
  storageKey: string;
  initial: number;
  min: number;
  max: number;
  children: ReactNode;
  className?: string;
}

function readWidth(key: string, fallback: number, min: number, max: number): number {
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isFinite(n) && n >= min && n <= max) return n;
  } catch {
    /* storage unavailable */
  }
  return fallback;
}

/**
 * A full-height sidebar docked to one edge, with a drag handle on its inner edge.
 * The handle is a focusable separator: arrow keys resize by 16 px, Home/End jump to the limits,
 * double-click resets. Width is applied through the ref (no JSX inline style, S2).
 */
export function ResizableSidebar({ side, label, storageKey, initial, min, max, children, className = '' }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(() => readWidth(storageKey, initial, min, max));
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; w: number } | null>(null);

  useEffect(() => {
    if (ref.current) ref.current.style.width = `${width}px`;
  }, [width]);

  const commit = useCallback((w: number) => {
    const next = Math.round(Math.max(min, Math.min(max, w)));
    setWidth(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* storage unavailable */
    }
  }, [min, max, storageKey]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, w: width };
    setDragging(true);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    commit(start.current.w + (side === 'left' ? dx : -dx));
  };
  const onPointerUp = () => {
    start.current = null;
    setDragging(false);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === grow) commit(width + 16);
    else if (e.key === shrink) commit(width - 16);
    else if (e.key === 'Home') commit(min);
    else if (e.key === 'End') commit(max);
    else return;
    e.preventDefault();
  };

  return (
    <aside ref={ref} aria-label={label}
      className={`relative flex h-full shrink-0 flex-col bg-surface ${side === 'left' ? 'border-r' : 'border-l'} hairline ${
        dragging ? 'select-none' : ''} ${className}`}>
      {children}
      <div role="separator" aria-orientation="vertical" aria-label={`Resize ${label.toLowerCase()}`}
        aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown} onDoubleClick={() => commit(initial)}
        className={`group absolute inset-y-0 z-10 flex w-3 cursor-col-resize touch-none items-center justify-center ${
          side === 'left' ? '-right-1.5' : '-left-1.5'}`}>
        <span className={`h-full w-px transition-colors ${dragging ? 'bg-accent' : 'bg-transparent group-hover:bg-accent/60 group-focus-visible:bg-accent'}`} />
        <span className={`absolute h-8 w-1.5 rounded-full border hairline bg-surface shadow-glass transition-opacity ${
          dragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`} />
      </div>
    </aside>
  );
}
