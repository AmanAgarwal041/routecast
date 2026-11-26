import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

/** A sidebar group with a small uppercase label that folds its content, like a docs sidebar. */
export function SidebarSection({ title, children, defaultOpen = true, aside }: {
  title: string; children: ReactNode; defaultOpen?: boolean; aside?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="border-b hairline last:border-b-0">
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1 text-left text-xs font-semibold uppercase tracking-wide text-content-muted hover:text-content">
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
          {title}
        </button>
        {aside}
      </div>
      <div id={id} hidden={!open} className="px-3 pb-3 pt-2">{children}</div>
    </section>
  );
}
