import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost';
type Size = 'md' | 'lg' | 'icon';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-content-inverse shadow-sm hover:bg-accent-strong disabled:opacity-60',
  secondary: 'border hairline bg-surface text-content hover:bg-accent-soft/60 disabled:opacity-50',
  ghost: 'text-content-muted hover:text-accent-strong hover:bg-accent-soft/60 disabled:opacity-40',
};

const SIZES: Record<Size, string> = {
  md: 'h-10 px-3 text-sm gap-1.5',
  lg: 'h-14 px-5 text-lg gap-2',
  icon: 'h-10 w-10 justify-center',
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

/** Large, high-contrast targets: drivers may tap with gloves or at a glance (S3, S8). */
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
      {loading ? <Spinner className="h-5 w-5" /> : icon}
      {children}
    </button>
  );
}
