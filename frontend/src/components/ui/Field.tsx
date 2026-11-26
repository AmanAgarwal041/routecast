import type { InputHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

/** Label + control + error, wired with aria-describedby (S8). */
export function Field({ id, label, error, hint, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-content-muted">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-content-muted">{hint}</p>
      ) : null}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** No border of its own: the control sits inside a grouped box. */
  bare?: boolean;
}

export const TextInput = forwardRef<HTMLInputElement, InputProps>(function TextInput(
  { invalid, leading, trailing, bare = false, className = '', ...rest },
  ref,
) {
  return (
    <div
      className={`flex h-9 items-center gap-2 px-2.5 transition-colors ${bare
        ? `focus-within:bg-accent-soft/30 ${invalid ? 'bg-danger-soft/40' : ''}`
        : `border bg-surface focus-within:border-focus focus-within:ring-2 focus-within:ring-accent-soft ${invalid ? 'border-danger bg-danger-soft/40' : 'border-border/30'}`} ${className}`}
    >
      {leading && <span className="shrink-0 text-content-muted">{leading}</span>}
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className="h-full w-full min-w-0 bg-transparent text-sm text-content placeholder:text-content-muted/70 focus:outline-none"
        {...rest}
      />
      {trailing && <span className="shrink-0">{trailing}</span>}
    </div>
  );
});
