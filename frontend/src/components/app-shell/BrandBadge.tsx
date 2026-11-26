import { CloudSun } from 'lucide-react';

/** Small floating brand mark, top-right over the map. */
export function BrandBadge() {
  return (
    <div className="flex items-center gap-1.5 border border-border/25 bg-surface/95 py-1 pl-1 pr-2 shadow-panel backdrop-blur"
      title="RouteCast: safest route for your load and the weather">
      <span className="flex h-5 w-5 items-center justify-center bg-accent text-content">
        <CloudSun className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <h1 className="text-xs font-bold tracking-tight">RouteCast</h1>
    </div>
  );
}
