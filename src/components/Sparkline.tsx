import React from 'react';
import { MetricResult } from '../detection';

interface Props {
  metric: MetricResult;
  width: number;
  height: number;
  color: string;
  alarmColor: string;
  limitColor: string;
  showLimits: boolean;
  baselineSize: number;
}

/** Small SVG chart: the monitored statistic, dashed control limits, red alarm points. */
export const Sparkline: React.FC<Props> = ({
  metric,
  width,
  height,
  color,
  alarmColor,
  limitColor,
  showLimits,
  baselineSize,
}) => {
  const raw = metric.values;
  const stat = metric.statistic;
  const n = stat.length;
  if (n < 2 || width <= 0) {
    return null;
  }

  const all = [...raw, ...stat, ...(showLimits ? [...metric.lower, ...metric.upper] : [])];
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (max - min < 1e-9) {
    max += 1;
    min -= 1;
  }
  const pad = 4;
  const x = (i: number) => pad + (i / (n - 1)) * (width - 2 * pad);
  const y = (v: number) => pad + (1 - (v - min) / (max - min)) * (height - 2 * pad);
  const path = (vals: number[]) => vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const baseX = x(Math.min(baselineSize, n - 1));
  const hasAlarm = metric.alarmStart !== undefined;
  const alarmX = hasAlarm ? x(metric.alarmStart! - 1) : 0;
  const isEwma = raw.some((v, i) => Math.abs(v - stat[i]) > 1e-12);

  return (
    <svg width={width} height={height} role="img" aria-label={`${metric.name} grafiği`}>
      {/* baseline area */}
      <rect x={pad} y={0} width={Math.max(0, baseX - pad)} height={height} fill={limitColor} opacity={0.05} />
      {showLimits && (
        <>
          <path d={path(metric.upper)} stroke={limitColor} strokeDasharray="3 3" fill="none" strokeWidth={1} />
          <path d={path(metric.lower)} stroke={limitColor} strokeDasharray="3 3" fill="none" strokeWidth={1} />
        </>
      )}
      {isEwma && <path d={path(raw)} stroke={color} opacity={0.35} fill="none" strokeWidth={1} />}
      <path d={path(stat)} stroke={color} fill="none" strokeWidth={2} />
      {hasAlarm && <line x1={alarmX} x2={alarmX} y1={0} y2={height} stroke={alarmColor} strokeWidth={1.5} />}
      {stat.map((v, i) =>
        metric.violation[i] ? <circle key={i} cx={x(i)} cy={y(v)} r={2.5} fill={alarmColor} /> : null
      )}
    </svg>
  );
};
