/** "A" / "B" / "C" badge shared by route cards and map labels, so drivers match them at a glance. */
export function RouteLetter({ name, active }: { name: string; active: boolean }) {
  const letter = name.trim().slice(-1);
  return (
    <span aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-xs font-bold ${
        active ? 'bg-accent text-content-inverse' : 'bg-accent-soft text-accent-strong'}`}>
      {letter}
    </span>
  );
}
