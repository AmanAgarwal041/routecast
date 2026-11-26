/**
 * Magic UI MagicCard (https://magicui.design/docs/components/magic-card), gradient mode only,
 * adapted: a soft accent spotlight follows the pointer on the border and surface, colours from
 * tokens. Inline `style` carries pointer-driven gradients (see the eslint override).
 */
import { motion, useMotionTemplate, useMotionValue } from 'motion/react';
import type { ReactNode } from 'react';

const SIZE = 180;

export function MagicCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const x = useMotionValue(-SIZE);
  const y = useMotionValue(-SIZE);
  const border = useMotionTemplate`linear-gradient(rgb(var(--c-surface)) 0 0) padding-box,
    radial-gradient(${SIZE}px circle at ${x}px ${y}px, rgb(var(--c-accent) / 0.55), rgb(var(--c-risk-no-travel) / 0.35),
    rgb(var(--c-border) / var(--glass-border-alpha)) 100%) border-box`;
  const glow = useMotionTemplate`radial-gradient(${SIZE}px circle at ${x}px ${y}px, rgb(var(--c-accent-soft) / 0.9), transparent 100%)`;
  return (
    <motion.div
      className={`group relative isolate overflow-hidden rounded-sm border border-transparent ${className}`}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
      onPointerLeave={() => { x.set(-SIZE); y.set(-SIZE); }}
      style={{ background: border }}
    >
      <motion.div aria-hidden="true" style={{ background: glow }}
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      <div className="relative">{children}</div>
    </motion.div>
  );
}
