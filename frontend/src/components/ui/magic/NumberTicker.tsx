/**
 * Magic UI NumberTicker (https://magicui.design/docs/components/number-ticker), adapted:
 * - starts at `value` and springs to each new value, so switching routes animates the change
 *   and the first paint (and tests) already show the right number;
 * - honours prefers-reduced-motion;
 * - token colours only (S1), no `cn` helper.
 */
import { useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';

interface Props extends ComponentPropsWithoutRef<'span'> {
  value: number;
  decimalPlaces?: number;
}

export function NumberTicker({ value, decimalPlaces = 0, className = '', ...rest }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const motionValue = useMotionValue(value);
  const spring = useSpring(motionValue, { damping: 40, stiffness: 260 });
  const format = (n: number) => new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces,
  }).format(Number(n.toFixed(decimalPlaces)));

  useEffect(() => {
    if (reduce) {
      spring.jump(value);
      if (ref.current) ref.current.textContent = format(value);
    } else {
      motionValue.set(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);

  useEffect(() => spring.on('change', (latest) => {
    if (ref.current) ref.current.textContent = format(latest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [spring, decimalPlaces]);

  return <span ref={ref} className={`inline-block tabular-nums ${className}`} {...rest}>{format(value)}</span>;
}
