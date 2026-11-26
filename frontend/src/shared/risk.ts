/**
 * Presentation of the backend's risk levels (classification itself lives only on the server).
 * Every level carries words as well as a colour, so risk is never shown by colour alone (S8).
 */
export type RiskLevel = 0 | 1 | 2 | 3 | 4;
export type RiskKey = 'low' | 'moderate' | 'high' | 'severe' | 'no-travel' | 'unknown';

export interface RiskInfo {
  key: RiskKey;
  label: string;
  /** Plain words for drivers. */
  hint: string;
  /** Tailwind classes using the risk tokens: ink text, line-colour fill, pastel background. */
  text: string;
  bg: string;
  dot: string;
  soft: string;
}

// Literal class names so Tailwind's scanner keeps them (no string building).
const LEVELS: Record<RiskKey, RiskInfo> = {
  low: { key: 'low', label: 'Low', hint: 'Clear driving', text: 'text-risk-low-ink', bg: 'bg-risk-low', dot: 'bg-risk-low', soft: 'bg-risk-low-soft' },
  moderate: {
    key: 'moderate', label: 'Moderate', hint: 'Drive with care', text: 'text-risk-moderate-ink',
    bg: 'bg-risk-moderate', dot: 'bg-risk-moderate', soft: 'bg-risk-moderate-soft',
  },
  high: { key: 'high', label: 'High', hint: 'Risky weather', text: 'text-risk-high-ink', bg: 'bg-risk-high', dot: 'bg-risk-high', soft: 'bg-risk-high-soft' },
  severe: {
    key: 'severe', label: 'Severe', hint: 'Dangerous for trucks', text: 'text-risk-severe-ink',
    bg: 'bg-risk-severe', dot: 'bg-risk-severe', soft: 'bg-risk-severe-soft',
  },
  'no-travel': {
    key: 'no-travel', label: 'No Travel', hint: 'Do not drive', text: 'text-risk-no-travel-ink',
    bg: 'bg-risk-no-travel', dot: 'bg-risk-no-travel', soft: 'bg-risk-no-travel-soft',
  },
  unknown: {
    key: 'unknown', label: 'Unknown', hint: 'No forecast yet', text: 'text-risk-unknown-ink',
    bg: 'bg-risk-unknown', dot: 'bg-risk-unknown', soft: 'bg-risk-unknown-soft',
  },
};

export const RISK_KEYS: RiskKey[] = ['low', 'moderate', 'high', 'severe', 'no-travel'];
const BY_LEVEL: RiskKey[] = RISK_KEYS;

export function riskKey(level: number | null | undefined): RiskKey {
  if (level == null || level < 0 || level > 4) return 'unknown';
  return BY_LEVEL[level];
}

export function riskInfo(level: number | null | undefined): RiskInfo {
  return LEVELS[riskKey(level)];
}

/** Backend label (summary keys) -> info. */
export function riskInfoByLabel(label: string): RiskInfo {
  return Object.values(LEVELS).find((l) => l.label === label) ?? LEVELS.unknown;
}

/** One-line verdict for a route card. */
export function routeVerdict(peakLevel: number, hasNoTravel: boolean): string {
  if (hasNoTravel) return 'Do not travel on this route now';
  return ['Clear all the way', 'Some weather, drive with care', 'Risky weather on the way',
    'Dangerous weather on the way'][Math.min(peakLevel, 3)];
}
