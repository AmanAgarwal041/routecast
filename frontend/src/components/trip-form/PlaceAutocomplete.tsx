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
}

/** Address search as an ARIA combobox: type 3+ letters, pick with tap or arrows + Enter (S8). */
export function PlaceAutocomplete({ id, label, placeholder, icon, value, onChange, error, allowMyLocation }: Props) {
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
      <X className="h-4 w-4" />
    </button>
  ) : allowMyLocation ? (
    <button type="button" onClick={useMyLocation} disabled={locating} aria-label="Use my location"
      className="flex items-center gap-1 rounded-sm px-1.5 py-1 text-sm font-semibold text-accent hover:bg-accent/10">
      {locating ? <Spinner className="h-5 w-5" /> : <LocateFixed className="h-5 w-5" aria-hidden="true" />}
      <span className="hidden sm:inline" aria-hidden="true">My location</span>
    </button>
  ) : null;

  const showList = open && text.trim().length >= 3 && text !== value?.label;

  return (
    <Field id={id} label={label} error={error ?? locateError}>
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
          leading={icon}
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
            className="glass absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-auto py-1">
            {geo.isFetching && !results.length && (
              <li className="px-3 py-2"><Spinner className="h-4 w-4" label="Searching…" /></li>
            )}
            {geo.isError && <li className="px-3 py-2 text-sm text-danger">Search is unavailable. Try again.</li>}
            {geo.isSuccess && !results.length && (
              <li className="px-3 py-2 text-sm text-content-muted">No places found in the US, Canada or Australia.</li>
            )}
            {results.map((p, i) => (
              <li key={`${p.label}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={`cursor-pointer px-3 py-2.5 text-base ${i === active ? 'bg-accent/15' : 'hover:bg-content/5'}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}>
                {p.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}
