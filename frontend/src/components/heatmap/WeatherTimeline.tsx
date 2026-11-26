import { Pause, Play } from 'lucide-react';
import { type KeyboardEvent, memo, useEffect, useMemo, useRef, useState } from 'react';
import type { HeatmapResponse } from '../../shared/api/client';
import { formatSliderTime } from '../../shared/format';
import { worstByHour } from '../../shared/map/heatmapData';
import { riskInfo } from '../../shared/risk';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { Spinner } from '../ui/Spinner';

interface Props {
  heat: HeatmapResponse | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  hourIndex: number;
  onChange: (hour: number) => void;
}

const MAX = 48;
const PLAY_MS = 450;
const TICKS = [0, 24, 48];

/**
 * "Weather at <time>" slider over the next 48 hours (hour 0 = now, SPEC-001 A3).
 * The thumb moves instantly (local state); the map hears about it at most once per frame.
 */
function WeatherTimelineInner({ heat, loading, failed, onRetry, hourIndex, onChange }: Props) {
  const [local, setLocal] = useState(hourIndex);
  const [playing, setPlaying] = useState(false);
  const frame = useRef<number | null>(null);
  const hours = useMemo(() => heat?.hours.map((h) => new Date(h)) ?? [], [heat]);
  const worst = useMemo(() => (heat ? worstByHour(heat) : []), [heat]);

  useEffect(() => setLocal(hourIndex), [hourIndex]);

  const push = (h: number) => {
    setLocal(h);
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => onChange(h));
  };

  const current = useRef(local);
  current.current = local;
  useEffect(() => {
    if (!playing) return;
    // Plays once through to +48 h and stops there; pressing Play at the end starts again from now.
    if (current.current >= MAX) {
      current.current = 0;
      setLocal(0);
      onChange(0);
    }
    const t = setInterval(() => {
      const next = Math.min(MAX, current.current + 1);
      current.current = next;
      setLocal(next);
      onChange(next);
      if (next >= MAX) setPlaying(false);
    }, PLAY_MS);
    return () => clearInterval(t);
  }, [playing, onChange]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      push(Math.max(0, Math.min(MAX, local + (e.key === 'PageUp' ? 6 : -6))));
    }
  };

  if (failed) {
    return (
      <Alert tone="warning" title="Weather map unavailable"
        action={<Button size="md" onClick={onRetry}>Try again</Button>}>
        Routes and stops still show their weather.
      </Alert>
    );
  }
  if (loading || !heat) {
    return <div className="flex h-14 items-center px-2"><Spinner label="Loading the weather map for the next 48 hours…" /></div>;
  }

  const label = local === 0 ? 'Now' : formatSliderTime(hours[local]);
  const worstNow = riskInfo(worst[local]);
  return (
    <div className="flex items-center gap-3">
      <Button variant="primary" size="icon" className="h-9 w-9 shrink-0"
        aria-label={playing ? 'Pause weather animation' : 'Play weather for the next 48 hours'}
        icon={playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        onClick={() => setPlaying((p) => !p)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <p className="text-base font-bold leading-tight" aria-live="polite">
            <span className="text-sm font-semibold text-content-muted">Weather </span>{label}
          </p>
          <p className="truncate text-xs text-content-muted">
            Worst: <span className={`font-semibold ${worstNow.key === 'low' ? 'text-content' : worstNow.text}`}>{worstNow.label}</span>
          </p>
        </div>
        <div className="mt-1 flex h-1.5 gap-px overflow-hidden rounded-sm" aria-hidden="true">
          {worst.map((lvl, i) => <span key={i} className={`flex-1 ${lvl <= 0 ? 'bg-risk-low-soft' : riskInfo(lvl).bg}`} />)}
        </div>
        <input
          type="range" min={0} max={MAX} step={1} value={local}
          aria-label="Weather time" aria-valuetext={label}
          className="mt-1 h-6 w-full cursor-pointer accent-accent"
          onChange={(e) => { setPlaying(false); push(Number(e.target.value)); }}
          onKeyDown={onKeyDown}
        />
        <div className="flex justify-between text-xs text-content-muted" aria-hidden="true">
          {TICKS.map((t) => <span key={t}>{t === 0 ? 'Now' : formatSliderTime(hours[t])}</span>)}
        </div>
      </div>
    </div>
  );
}

export const WeatherTimeline = memo(WeatherTimelineInner);
