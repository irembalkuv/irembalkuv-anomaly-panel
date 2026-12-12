import React from 'react';
import fs from 'fs';
import path from 'path';
import { fireEvent, render, screen } from '@testing-library/react';
import { FieldType, LoadingState, PanelProps, getDefaultTimeRange, toDataFrame } from '@grafana/data';
import { AnomalyPanel } from './AnomalyPanel';
import { AnomalyOptions } from '../types';

function csvFrame() {
  const text = fs.readFileSync(path.join(__dirname, '..', '..', 'sample-data', 'machines.csv'), 'utf8').trim();
  const [, ...lines] = text.split('\n');
  const rows = lines.map((l) => l.split(','));
  return toDataFrame({
    refId: 'A',
    fields: [
      { name: 'sample', type: FieldType.number, values: rows.map((r) => Number(r[0])) },
      { name: 'machine', type: FieldType.string, values: rows.map((r) => r[1]) },
      { name: 'temperature', type: FieldType.number, values: rows.map((r) => Number(r[2])) },
      { name: 'waiting', type: FieldType.number, values: rows.map((r) => Number(r[3])) },
      { name: 'defects', type: FieldType.number, values: rows.map((r) => Number(r[4])) },
    ],
  });
}

const options: AnomalyOptions = {
  method: 'ewma',
  baselineSize: 15,
  sigma: 3,
  lambda: 0.2,
  consecutive: 2,
  primaryMetric: 'temperature',
  cardMinWidth: 200,
  showLimits: true,
  developerName: 'İrem Balkuv',
};

function renderPanel(overrides: Partial<AnomalyOptions> = {}) {
  const timeRange = getDefaultTimeRange();
  const props = {
    id: 1,
    data: { series: [csvFrame()], state: LoadingState.Done, timeRange },
    timeRange,
    timeZone: 'browser',
    options: { ...options, ...overrides },
    fieldConfig: { defaults: {}, overrides: [] },
    width: 700,
    height: 400,
    renderCounter: 0,
    title: 'test',
    transparent: false,
    eventBus: {} as any,
    onOptionsChange: jest.fn(),
    onFieldConfigChange: jest.fn(),
    replaceVariables: (s: string) => s,
    onChangeTimeRange: jest.fn(),
  } as unknown as PanelProps<AnomalyOptions>;
  return render(<AnomalyPanel {...props} />);
}

describe('AnomalyPanel', () => {
  it('shows the developer name', () => {
    renderPanel();
    expect(screen.getByTestId('developer-name')).toHaveTextContent('Developed by İrem Balkuv');
  });

  it('renders one card per machine and flags Makine 2', () => {
    renderPanel();
    expect(screen.getByTestId('machine-card-Makine 1')).toHaveTextContent('Normal');
    expect(screen.getByTestId('machine-card-Makine 2')).toHaveTextContent('Problem olabilir');
    expect(screen.getByTestId('machine-card-Makine 2')).toHaveTextContent('Olası neden: Bekleme süresi');
    expect(screen.getByTestId('machine-card-Makine 3')).toHaveTextContent('Normal');
  });

  it('opens details on click', () => {
    renderPanel();
    const card = screen.getByTestId('machine-card-Makine 1');
    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');
    expect(card).toHaveTextContent('Klasik eşik: 1 tek nokta ihlali');
  });

  it('uses the developer name from the panel options', () => {
    renderPanel({ developerName: 'Jane Smith' });
    expect(screen.getByTestId('developer-name')).toHaveTextContent('Jane Smith');
  });
});
