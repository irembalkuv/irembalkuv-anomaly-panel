/**
 * Statistical anomaly detection for production-line machines.
 *
 * No machine learning: every machine learns its own "normal" from its first
 * measurements (baseline / Phase I), and later measurements are monitored with
 * control limits (Phase II). Two methods are supported:
 *
 *  - Classic threshold (Shewhart chart): alarm when a single value leaves mean ± L·σ.
 *  - EWMA: alarm when the exponentially weighted moving average leaves its own,
 *    narrower limits. EWMA smooths out one-off spikes and reacts to small,
 *    persistent drifts, so it gives fewer false alarms.
 *
 * To reduce false alarms further, a violation must repeat for `consecutive`
 * measurements in a row before a machine is marked as a Problem. Until then it is
 * only Suspect.
 */

export type DetectionMethod = 'threshold' | 'ewma';
export type Status = 'normal' | 'suspect' | 'problem';

export interface DetectionSettings {
  method: DetectionMethod;
  /** Number of first measurements used to learn normal behaviour. */
  baselineSize: number;
  /** Width of the control limits in standard deviations (L). */
  sigma: number;
  /** EWMA smoothing factor λ (0 < λ ≤ 1). */
  lambda: number;
  /** Consecutive out-of-limit measurements needed to confirm a problem. */
  consecutive: number;
}

export const DEFAULT_SETTINGS: DetectionSettings = {
  method: 'ewma',
  baselineSize: 15,
  sigma: 3,
  lambda: 0.2,
  consecutive: 2,
};

export interface MetricResult {
  name: string;
  values: number[];
  mean: number;
  std: number;
  /** Plotted statistic: the raw value (threshold) or the EWMA value. */
  statistic: number[];
  lower: number[];
  upper: number[];
  /** violation[i] is true when statistic[i] is outside its limits (monitoring phase only). */
  violation: boolean[];
  status: Status;
  /** 1-based measurement number where the current alarm started, if any. */
  alarmStart?: number;
  /** z-score of the latest measurement against the baseline. */
  z: number;
  /** Single-point violations of the classic threshold (for comparison). */
  thresholdViolations: number;
  /** Confirmed alarm episodes with the selected method and the consecutive rule. */
  confirmedAlarms: number;
}

export interface MachineResult {
  machine: string;
  status: Status;
  metrics: MetricResult[];
  /** The metric that raised the alarm first (likely cause). */
  cause?: MetricResult;
}

const STATUS_RANK: Record<Status, number> = { normal: 0, suspect: 1, problem: 2 };

export function worstStatus(a: Status, b: Status): Status {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

export function meanStd(values: number[]): { mean: number; std: number } {
  const n = values.length;
  if (n === 0) {
    return { mean: 0, std: 0 };
  }
  const mean = values.reduce((s, v) => s + v, 0) / n;
  if (n === 1) {
    return { mean, std: 0 };
  }
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  return { mean, std: Math.sqrt(variance) };
}

/** Avoid zero-width limits when the baseline is perfectly flat. */
function safeStd(std: number, mean: number): number {
  if (std > 1e-9) {
    return std;
  }
  return Math.max(Math.abs(mean) * 0.01, 1e-6);
}

export function analyzeMetric(name: string, values: number[], s: DetectionSettings): MetricResult {
  const clean = values.filter((v) => Number.isFinite(v));
  const n = clean.length;
  const base = Math.max(2, Math.min(s.baselineSize, n));
  const { mean, std: rawStd } = meanStd(clean.slice(0, base));
  const std = safeStd(rawStd, mean);
  const lambda = Math.min(1, Math.max(0.01, s.lambda));
  const k = Math.max(1, Math.round(s.consecutive));

  const statistic: number[] = [];
  const lower: number[] = [];
  const upper: number[] = [];
  const violation: boolean[] = [];
  let thresholdViolations = 0;

  let ewma = mean;
  for (let i = 0; i < n; i++) {
    const x = clean[i];
    const monitoring = i >= base;

    // Classic threshold, always computed so both methods can be compared.
    const thrOut = Math.abs(x - mean) > s.sigma * std;
    if (monitoring && thrOut) {
      thresholdViolations++;
    }

    if (s.method === 'ewma') {
      ewma = lambda * x + (1 - lambda) * ewma;
      const t = i + 1;
      const width = s.sigma * std * Math.sqrt((lambda / (2 - lambda)) * (1 - Math.pow(1 - lambda, 2 * t)));
      statistic.push(ewma);
      lower.push(mean - width);
      upper.push(mean + width);
      violation.push(monitoring && Math.abs(ewma - mean) > width);
    } else {
      statistic.push(x);
      lower.push(mean - s.sigma * std);
      upper.push(mean + s.sigma * std);
      violation.push(monitoring && thrOut);
    }
  }

  // State machine: normal → suspect → problem, and back to normal after k in-control points.
  let status: Status = 'normal';
  let run = 0;
  let calm = 0;
  let runStart = -1;
  let alarmStart: number | undefined;
  let confirmedAlarms = 0;
  for (let i = base; i < n; i++) {
    if (violation[i]) {
      calm = 0;
      if (run === 0) {
        runStart = i;
      }
      run++;
      if (status !== 'problem') {
        if (run >= k) {
          status = 'problem';
          alarmStart = runStart + 1;
          confirmedAlarms++;
        } else {
          status = 'suspect';
          alarmStart = runStart + 1;
        }
      }
    } else {
      run = 0;
      if (status === 'suspect') {
        status = 'normal';
        alarmStart = undefined;
      } else if (status === 'problem') {
        calm++;
        if (calm >= k) {
          status = 'normal';
          alarmStart = undefined;
          calm = 0;
        }
      }
    }
  }

  const last = n > 0 ? clean[n - 1] : mean;
  const z = (last - mean) / std;

  return {
    name,
    values: clean,
    mean,
    std,
    statistic,
    lower,
    upper,
    violation,
    status,
    alarmStart,
    z,
    thresholdViolations,
    confirmedAlarms,
  };
}

export function analyzeMachine(machine: string, metrics: Array<{ name: string; values: number[] }>, s: DetectionSettings): MachineResult {
  const results = metrics.map((m) => analyzeMetric(m.name, m.values, s));
  let status: Status = 'normal';
  for (const r of results) {
    status = worstStatus(status, r.status);
  }

  // Likely cause: among metrics with the worst status, the one whose alarm started first;
  // ties are broken by the larger |z|.
  let cause: MetricResult | undefined;
  if (status !== 'normal') {
    const candidates = results.filter((r) => r.status === status);
    candidates.sort((a, b) => {
      const sa = a.alarmStart ?? Infinity;
      const sb = b.alarmStart ?? Infinity;
      if (sa !== sb) {
        return sa - sb;
      }
      return Math.abs(b.z) - Math.abs(a.z);
    });
    cause = candidates[0];
  }
  return { machine, status, metrics: results, cause };
}
