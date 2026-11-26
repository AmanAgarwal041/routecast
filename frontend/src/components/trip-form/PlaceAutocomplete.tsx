import { LocateFixed, X } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useState } from 'react';
import type { Place } from '../../shared/api/client';
import { useGeocode } from '../../hooks/trip-planner/useTripData';
import { Field, TextInput } from '../ui/Field';
import { Spinner } from '../ui/Spinner';

interface Props {
  id: string;
  label: string;
  placeholder: string;
  icon: ReactNode;
  value: Place | null;
  onChange: (place: Place | null) => void;
  error?: string;
  allowMyLocation?: boolean;
  /** Inside a grouped box: the label sits inside the row and the row has no border. */
  inline?: boolean;
}

/** Address search as an ARIA combobox: type 3+ letters, pick with tap or arrows + Enter (S8). */
export function PlaceAutocomplete({ id, label, placeholder, icon, value, onChange, error, allowMyLocation, inline = false }: Props) {
  const [text, setText] = useState(value?.label ?? '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string>();
  const listId = useId();
  const searching = open && text !== value?.label;
  const geo = useGeocode(searching ? text : '');
  const results = geo.data?.results ?? [];

  // Reflect outside changes (swap, reset) in the box.
  useEffect(() => setText(value?.label ?? ''), [value]);

  const choose = (p: Place) => {
    onChange(p);
    setText(p.label);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || !results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? results.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return setLocateError('Location is not available on this device.');
    setLocating(true);
    setLocateError(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        choose({ label: 'My location', lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        setLocateError('Could not get your location. Type the place instead.');
      },
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  };

  const trailing = text ? (
    <button type="button" aria-label={`Clear ${label}`} className="p-1 text-content-muted hover:text-content"
      onClick={() => { setText(''); onChange(null); }}>
      <X className="h-3.5 w-3.5" />
    </button>
  ) : allowMyLocation ? (
    <button type="button" onClick={useMyLocation} disabled={locating} aria-label="Use my location"
      title="Use my location"
      className="flex h-6 w-6 items-center justify-center text-accent-strong hover:bg-surface-strong">
      {locating ? <Spinner className="h-4 w-4" /> : <LocateFixed className="h-4 w-4" aria-hidden="true" />}
    </button>
  ) : null;

  const showList = open && text.trim().length >= 3 && text !== value?.label;

  const control = (
      <div className="relative">
        <TextInput
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          invalid={Boolean(error)}
          bare={inline}
          leading={inline ? (
            <label htmlFor={id} className="flex w-14 items-center gap-1.5 text-xs font-medium text-content-muted">
              {icon}{label}
            </label>
          ) : icon}
          trailing={trailing}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(-1);
            if (value) onChange(null);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
        />
        {showList && (
          <ul id={listId} role="listbox"
            className="absolute left-0 right-0 top-full z-20 mt-px max-h-72 overflow-auto border border-border/30 bg-surface py-1 shadow-panel">
            {geo.isFetching && !results.length && (
              <li className="px-3 py-2"><Spinner className="h-4 w-4" label="Searching…" /></li>
            )}
            {geo.isError && <li className="px-3 py-2 text-sm text-danger">Search is unavailable. Try again.</li>}
            {geo.isSuccess && !results.length && (
              <li className="px-3 py-2 text-sm text-content-muted">No places found in the US, Canada or Australia.</li>
            )}
            {results.map((p, i) => (
              <li key={`${p.label}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={`markable cursor-pointer px-3 py-1.5 text-sm ${i === active ? 'bg-surface-strong' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}>
                {p.label}
              </li>
            ))}
          </ul>
        )}
      </div>
  );
  if (inline) {
    const message = error ?? locateError;
    return (
      <>
        {control}
        {message && <p id={`${id}-error`} className="border-t border-border/20 px-2.5 py-1 text-xs font-medium text-danger">{message}</p>}
      </>
    );
  }
  return <Field id={id} label={label} error={error ?? locateError}>{control}</Field>;
}
