import { useMemo } from 'react';
import { riskPalette, tokenColor } from '../../shared/tokens';

/** Light pastel theme only (user decision 2026-11-26): light basemap, token-driven layer colours (S1). */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export function useMapTheme() {
  const palette = useMemo(() => riskPalette(), []);
  const accent = useMemo(() => tokenColor('accent-strong'), []);
  return { styleUrl: STYLE_URL, palette, accent };
}
