import fs from 'fs';
import path from 'path';
import { analyzeMachine, analyzeMetric, DEFAULT_SETTINGS, meanStd } from './detection';

function loadCsv() {
  const text = fs.readFileSync(path.join(__dirname, '..', 'sample-data', 'machines.csv'), 'utf8').trim();
  const [, ...lines] = text.split('\n');
  const byMachine: Record<string, { temperature: number[]; waiting: number[]; defects: number[] }> = {};
  for (const line of lines) {
    const [, machine, t, w, d] = line.split(',');
    byMachine[machine] ??= { temperature: [], waiting: [], defects: [] };
    byMachine[machine].temperature.push(Number(t));
    byMachine[machine].waiting.push(Number(w));
    byMachine[machine].defects.push(Number(d));
  }
  return byMachine;
}

const toMetrics = (m: { temperature: number[]; waiting: number[]; defects: number[] }) => [
  { name: 'Sıcaklık', values: m.temperature },
  { name: 'Bekleme süresi', values: m.waiting },
  { name: 'Hata sayısı', values: m.defects },
];

describe('meanStd', () => {
  it('computes sample mean and standard deviation', () => {
    const { mean, std } = meanStd([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(mean).toBe(5);
    expect(std).toBeCloseTo(2.138, 3);
  });
});

describe('analyzeMetric', () => {
  const flat = Array.from({ length: 15 }, (_, i) => 10 + (i % 2 === 0 ? 0.5 : -0.5));

  it('stays normal when there is no change', () => {
    const r = analyzeMetric('x', [...flat, 10, 10.5, 9.5, 10], DEFAULT_SETTINGS);
    expect(r.status).toBe('normal');
    expect(r.alarmStart).toBeUndefined();
  });

  it('marks a single out-of-limit point as suspect, not problem (consecutive rule)', () => {
    const r = analyzeMetric('x', [...flat, 20], { ...DEFAULT_SETTINGS, method: 'threshold' });
    expect(r.status).toBe('suspect');
    expect(r.alarmStart).toBe(16);
  });

  it('confirms a problem after enough consecutive violations', () => {
    const r = analyzeMetric('x', [...flat, 20, 20, 20], { ...DEFAULT_SETTINGS, method: 'threshold' });
    expect(r.status).toBe('problem');
    expect(r.alarmStart).toBe(16);
    expect(r.confirmedAlarms).toBe(1);
  });

  it('returns to normal after the process recovers', () => {
    const r = analyzeMetric('x', [...flat, 20, 20, 10, 10], { ...DEFAULT_SETTINGS, method: 'threshold' });
    expect(r.status).toBe('normal');
  });

  it('handles a perfectly flat baseline without dividing by zero', () => {
    const r = analyzeMetric('x', [...Array(15).fill(5), 5, 5], DEFAULT_SETTINGS);
    expect(Number.isFinite(r.z)).toBe(true);
    expect(r.status).toBe('normal');
  });
});

describe('sample data (machines.csv)', () => {
  const data = loadCsv();

  it('finds the injected fault in Makine 2 and blames waiting time first', () => {
    const r = analyzeMachine('Makine 2', toMetrics(data['Makine 2']), DEFAULT_SETTINGS);
    expect(r.status).toBe('problem');
    expect(r.cause?.name).toBe('Bekleme süresi');
    expect(r.cause?.alarmStart).toBeGreaterThanOrEqual(23);
  });

  it('keeps Makine 1 and Makine 3 normal with EWMA', () => {
    expect(analyzeMachine('Makine 1', toMetrics(data['Makine 1']), DEFAULT_SETTINGS).status).toBe('normal');
    expect(analyzeMachine('Makine 3', toMetrics(data['Makine 3']), DEFAULT_SETTINGS).status).toBe('normal');
  });

  it('EWMA gives fewer false alarms on healthy machines than the classic threshold', () => {
    const healthy = ['Makine 1', 'Makine 3'];
    let classic = 0;
    let ewma = 0;
    for (const m of healthy) {
      for (const metric of toMetrics(data[m])) {
        classic += analyzeMetric(metric.name, metric.values, { ...DEFAULT_SETTINGS, method: 'threshold' }).thresholdViolations;
        ewma += analyzeMetric(metric.name, metric.values, DEFAULT_SETTINGS).confirmedAlarms;
      }
    }
    expect(classic).toBeGreaterThan(0);
    expect(ewma).toBeLessThan(classic);
  });
});
