/**
 * Magic UI Dock (https://magicui.design/docs/components/dock), adapted: each item is a real
 * <button> with an accessible name and a tooltip, token colours only, no cva/cn, and no
 * magnification when the user prefers reduced motion. Inline `style` here carries motion values
 * (size), not design tokens; see the eslint override for components/ui/magic.
 */
import { motion, type MotionValue, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, useRef } from 'react';

const SIZE = 32;
const MAGNIFY = 44;
const DISTANCE = 110;

interface DockProps {
  children: ReactNode;
  className?: string;
  label: string;
}

export function Dock({ children, className = '', label }: DockProps) {
  const mouseX = useMotionValue(Infinity);
  const reduce = useReducedMotion();
  return (
    <motion.div role="toolbar" aria-label={label}
      onMouseMove={(e) => mouseX.set(e.pageX)} onMouseLeave={() => mouseX.set(Infinity)}
      className={`flex h-12 w-max items-end gap-1 border border-border/30 bg-surface/95 px-1.5 pb-1.5 shadow-panel backdrop-blur-md ${className}`}>
      {Children.map(children, (child) => (isValidElement(child) && child.type === DockButton
        ? cloneElement(child as ReactElement<DockButtonProps>, { mouseX, still: Boolean(reduce) })
        : child))}
    </motion.div>
  );
}

interface DockButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  mouseX?: MotionValue<number>;
  still?: boolean;
}

export function DockButton({ label, onClick, children, active, disabled, mouseX, still }: DockButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const fallback = useMotionValue(Infinity);
  const dist = useTransform(mouseX ?? fallback, (x: number) => {
    const b = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return x - b.x - b.width / 2;
  });
  const target = useTransform(dist, [-DISTANCE, 0, DISTANCE], [SIZE, still ? SIZE : MAGNIFY, SIZE]);
  const size = useSpring(target, { mass: 0.1, stiffness: 150, damping: 12 });
  return (
    <motion.button ref={ref} type="button" onClick={onClick} disabled={disabled}
      aria-label={label} aria-pressed={active}
      style={{ width: size, height: size }}
      className={`group relative flex aspect-square items-center justify-center border transition-colors disabled:opacity-40 ${
        active ? 'border-accent-strong bg-accent text-content-inverse shadow-raised' : 'border-border/30 bg-surface text-accent-strong shadow-raised-soft hover:bg-accent-soft'}`}>
      {children}
      <span role="tooltip"
        className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap border border-border/30 bg-surface px-2 py-0.5 text-xs font-medium text-content opacity-0 shadow-glass transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </motion.button>
  );
}
