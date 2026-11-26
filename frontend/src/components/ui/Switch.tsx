/**
 * Switch modelled on shadcn/ui's Base UI switch (https://ui.shadcn.com/docs/components/base/switch),
 * squared to match the rest of the UI: a small track with a sliding thumb. Native button with role="switch" (S8).
 */
interface Props {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export function Switch({ checked, onCheckedChange, ...aria }: Props) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onCheckedChange(!checked)} {...aria}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center border transition-colors
        focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        checked ? 'border-accent-strong/40 bg-accent' : 'border-border/30 bg-surface-strong'}`}>
      <span aria-hidden="true"
        className={`h-3.5 w-3.5 border border-border/30 bg-surface shadow-panel transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}
