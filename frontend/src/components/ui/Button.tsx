import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'md' | 'lg' | 'icon';

const VARIANTS: Record<Variant, string> = {
  primary: 'border border-accent-strong bg-accent text-content-inverse shadow-raised hover:bg-accent-strong active:translate-y-0.5 active:shadow-none disabled:opacity-60',
  secondary: 'border border-border/30 bg-surface text-content shadow-raised-soft hover:bg-accent-soft/50 active:translate-y-0.5 active:shadow-none disabled:opacity-50',
  ghost: 'text-content-muted hover:text-accent-strong hover:bg-accent-soft/60 disabled:opacity-40',
};

const SIZES: Record<Size, string> = {
  md: 'h-8 px-2.5 text-sm gap-1.5',
  lg: 'h-10 px-4 text-sm gap-2',
  icon: 'h-8 w-8 justify-center',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

/** Compact, high-contrast buttons with a PostHog-style raised lip (S3, S8). */
export function Button({
  variant = 'secondary', size = 'md', loading = false, icon, children, className = '', disabled, ...rest
}: Props) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded font-semibold transition-colors
        disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" /> : icon}
      {children}
    </button>
  );
}
