import type { HTMLAttributes } from 'react';

/** The one floating surface: frosted glass with a crisp hairline edge (S3). */
export function GlassPanel({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`glass ${className}`} {...rest} />;
}
