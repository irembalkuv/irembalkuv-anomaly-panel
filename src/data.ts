import { DataFrame, FieldType, getFieldDisplayName } from '@grafana/data';

export interface MachineSeries {
  machine: string;
  metrics: Array<{ name: string; key: string; values: number[] }>;
}

/** Turkish labels for the known CSV columns. Unknown columns keep their own name. */
const LABELS: Record<string, string> = {
  temperature: 'Sıcaklık',
  waiting: 'Bekleme süresi',
  waiting_time: 'Bekleme süresi',
  defects: 'Hata sayısı',
  errors: 'Hata sayısı',
};

/** Columns that order the rows instead of being measurements. */
const ORDER_FIELDS = ['sample', 'index', 'measurement', 'olcum'];

export function metricLabel(key: string): string {
  return LABELS[key.toLowerCase()] ?? key;
}

function toArray(values: unknown): unknown[] {
  if (Array.isArray(values)) {
    return values;
  }
  const v = values as { toArray?: () => unknown[] } | undefined;
  return v?.toArray ? v.toArray() : [];
}

/**
 * Converts Grafana query results into one series per machine.
 *
 * Supported shapes:
 *  1. Long format (e.g. the CSV): a string column names the machine, numeric
 *     columns are measurements, optional `sample`/time column gives the order.
 *  2. Wide format: one frame per machine, every numeric field is a measurement.
 */
export function framesToMachines(frames: DataFrame[]): MachineSeries[] {
  const byMachine = new Map<string, Map<string, { name: string; key: string; values: number[] }>>();
  const order: string[] = [];

  const push = (machine: string, key: string, name: string, value: number) => {
    if (!byMachine.has(machine)) {
      byMachine.set(machine, new Map());
      order.push(machine);
    }
    const metrics = byMachine.get(machine)!;
    if (!metrics.has(key)) {
      metrics.set(key, { name, key, values: [] });
    }
    metrics.get(key)!.values.push(value);
  };

  frames.forEach((frame, frameIndex) => {
    const fields = frame.fields;
    const machineField = fields.find((f) => f.type === FieldType.string);
    const orderField =
      fields.find((f) => ORDER_FIELDS.includes(f.name.toLowerCase())) ?? fields.find((f) => f.type === FieldType.time);
    const metricFields = fields.filter((f) => f.type === FieldType.number && f !== orderField);
    if (metricFields.length === 0) {
      return;
    }

    let rows = Array.from({ length: frame.length }, (_, i) => i);
    if (orderField) {
      const ov = toArray(orderField.values).map((v) => Number(v));
      rows = rows.sort((a, b) => ov[a] - ov[b]);
    }

    const machineValues = machineField ? toArray(machineField.values) : [];
    const fallbackName = frame.name || frame.refId || `Makine ${frameIndex + 1}`;

    for (const field of metricFields) {
      const key = field.name;
      const name = metricLabel(machineField ? field.name : getFieldDisplayName(field, frame, frames));
      const values = toArray(field.values);
      for (const r of rows) {
        const machine = machineField ? String(machineValues[r] ?? fallbackName) : fallbackName;
        const v = Number(values[r]);
        if (Number.isFinite(v)) {
          push(machine, key, name, v);
        }
      }
    }
  });

  return order.map((machine) => ({ machine, metrics: Array.from(byMachine.get(machine)!.values()) }));
}
