import { useEffect, useMemo, useState } from 'react';
import { riskPalette, tokenColor } from '../../shared/tokens';

const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

/** Basemap + layer colours follow the system theme through the same tokens as the UI (S6). */
export function useMapTheme() {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  // Recomputed on theme change: the CSS variables have flipped by then.
  const palette = useMemo(() => riskPalette(), [dark]); // eslint-disable-line react-hooks/exhaustive-deps
  const accent = useMemo(() => tokenColor('accent'), [dark]); // eslint-disable-line react-hooks/exhaustive-deps
  return { dark, styleUrl: dark ? STYLES.dark : STYLES.light, palette, accent };
}
