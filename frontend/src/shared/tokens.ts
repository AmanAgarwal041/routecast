/**
 * Read colour tokens for the map at runtime (S1): MapLibre paint needs real colour strings,
 * so we resolve the CSS variables from tokens.css instead of duplicating hex values.
 */
import type { RiskKey } from './risk';

export function tokenColor(name: string, alpha = 1): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim();
  const [r, g, b] = (raw || '128 128 128').split(/\s+/).map(Number);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type RiskPalette = Record<RiskKey, string> & { casing: string };

export function riskPalette(): RiskPalette {
  return {
    low: tokenColor('risk-low'),
    moderate: tokenColor('risk-moderate'),
    high: tokenColor('risk-high'),
    severe: tokenColor('risk-severe'),
    'no-travel': tokenColor('risk-no-travel'),
    unknown: tokenColor('risk-unknown'),
    casing: tokenColor('route-casing'),
  };
}
