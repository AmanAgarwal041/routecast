import { LoaderCircle } from 'lucide-react';

export function Spinner({ className = 'h-5 w-5', label }: { className?: string; label?: string }) {
  return (
    <span role={label ? 'status' : undefined} className="inline-flex items-center gap-2">
      <LoaderCircle className={`animate-spin ${className}`} aria-hidden="true" />
      {label && <span className="text-sm text-content-muted">{label}</span>}
    </span>
  );
}
