/**
 * Magic UI BlurFade (https://magicui.design/docs/components/blur-fade), adapted: animates on
 * mount (change `key` to replay), no in-view observer, and no motion when the user prefers less.
 */
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  offset?: number;
  blur?: string;
}

export function BlurFade({ children, className, delay = 0, duration = 0.3, offset = 6, blur = '4px' }: Props) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: -offset, filter: `blur(${blur})` }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ delay: 0.04 + delay, duration, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
