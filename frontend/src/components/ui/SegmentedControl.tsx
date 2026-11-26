import { useId } from 'react';

interface Option<T extends string | number> {
  value: T;
  label: string;
}

interface Props<T extends string | number> {
  label: string;
  hideLabel?: boolean;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
}

/** Radio group styled as a segmented control; arrow keys work natively (S8). */
export function SegmentedControl<T extends string | number>({
  label, hideLabel = false, value, options, onChange, size = 'md',
}: Props<T>) {
  const name = useId();
  const height = size === 'sm' ? 'h-6 text-xs' : 'h-7 text-sm';
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-1 text-xs font-medium text-content-muted'}>
        {label}
      </legend>
      <div className="flex border border-border/30 bg-surface-strong p-0.5">
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={String(o.value)}
              className={`flex flex-1 cursor-pointer items-center justify-center px-2 font-semibold
                transition-colors ${height} ${checked ? 'border border-accent/40 bg-surface text-accent-strong shadow-raised-soft' : 'text-content-muted hover:text-content'}
                has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus`}
            >
              <input
                type="radio"
                className="sr-only"
                name={name}
                checked={checked}
                onChange={() => onChange(o.value)}
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
