import React, { useMemo, useState } from 'react';
import { GrafanaTheme2, PanelProps } from '@grafana/data';
import { css, cx } from '@emotion/css';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { PanelDataErrorView } from '@grafana/runtime';
import { AnomalyOptions } from '../types';
import { analyzeMachine, DEFAULT_SETTINGS, DetectionSettings, MachineResult, MetricResult, Status } from '../detection';
import { framesToMachines, metricLabel } from '../data';
import { Sparkline } from './Sparkline';

interface Props extends PanelProps<AnomalyOptions> {}

const STATUS_LABEL: Record<Status, string> = {
  normal: 'Normal',
  suspect: 'Şüpheli',
  problem: 'Problem olabilir',
};

function statusColor(theme: GrafanaTheme2, s: Status): string {
  if (s === 'problem') {
    return theme.colors.error.main;
  }
  if (s === 'suspect') {
    return theme.colors.warning.main;
  }
  return theme.colors.success.main;
}

const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css`
    display: flex;
    flex-direction: column;
    overflow: auto;
    font-size: ${theme.typography.bodySmall.fontSize};
  `,
  summary: css`
    display: flex;
    gap: ${theme.spacing(2)};
    flex-wrap: wrap;
    align-items: center;
    padding: ${theme.spacing(0.5, 0, 1)};
    color: ${theme.colors.text.secondary};
  `,
  grid: css`
    display: grid;
    gap: ${theme.spacing(1)};
    flex: 1;
    align-content: start;
  `,
  card: css`
    border: 2px solid;
    border-radius: ${theme.shape.radius.default};
    padding: ${theme.spacing(1)};
    background: ${theme.colors.background.secondary};
    cursor: pointer;
    text-align: left;
    color: inherit;
    font: inherit;
    width: 100%;
    display: block;
    align-self: start;
    transition: transform 0.1s ease, box-shadow 0.1s ease;
    &:hover {
      transform: translateY(-1px);
      box-shadow: ${theme.shadows.z2};
    }
    &:focus-visible {
      outline: 2px solid ${theme.colors.primary.main};
    }
  `,
  title: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(0.75)};
    font-weight: ${theme.typography.fontWeightMedium};
    font-size: ${theme.typography.body.fontSize};
  `,
  dot: css`
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  `,
  status: css`
    font-weight: ${theme.typography.fontWeightBold};
    margin: ${theme.spacing(0.25, 0, 0.5)};
  `,
  muted: css`
    color: ${theme.colors.text.secondary};
    font-size: 11px;
  `,
  detail: css`
    margin-top: ${theme.spacing(1)};
    border-top: 1px solid ${theme.colors.border.weak};
    padding-top: ${theme.spacing(1)};
    display: flex;
    flex-direction: column;
    gap: ${theme.spacing(1)};
  `,
  footer: css`
    padding-top: ${theme.spacing(1)};
    color: ${theme.colors.text.secondary};
    font-size: 11px;
    text-align: right;
  `,
});

export const AnomalyPanel: React.FC<Props> = ({ options, data, width, height, fieldConfig, id }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const settings: DetectionSettings = {
    method: options.method ?? DEFAULT_SETTINGS.method,
    baselineSize: options.baselineSize ?? DEFAULT_SETTINGS.baselineSize,
    sigma: options.sigma ?? DEFAULT_SETTINGS.sigma,
    lambda: options.lambda ?? DEFAULT_SETTINGS.lambda,
    consecutive: options.consecutive ?? DEFAULT_SETTINGS.consecutive,
  };

  const results: MachineResult[] = useMemo(
    () => framesToMachines(data.series).map((m) => analyzeMachine(m.machine, m.metrics, settings)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.series, settings.method, settings.baselineSize, settings.sigma, settings.lambda, settings.consecutive]
  );

  const developer = options.developerName?.trim() || 'İrem Balkuv';
  const footer = (
    <div className={styles.footer} data-testid="developer-name">
      Developed by {developer} · SEN0415 Advanced Web Programming, Fall 2026
    </div>
  );

  if (results.length === 0) {
    return (
      <div className={css({ width, height, display: 'flex', flexDirection: 'column' })}>
        <div className={css({ flex: 1 })}>
          <PanelDataErrorView fieldConfig={fieldConfig} panelId={id} data={data} />
        </div>
        {footer}
      </div>
    );
  }

  const cardWidth = Math.max(150, options.cardMinWidth ?? 200);
  const sparkWidth = cardWidth - 24;
  const counts = { normal: 0, suspect: 0, problem: 0 };
  results.forEach((r) => counts[r.status]++);
  const limitColor = theme.colors.text.secondary;

  const metricForCard = (r: MachineResult): MetricResult =>
    r.cause ??
    r.metrics.find((m) => m.values.length && options.primaryMetric && matches(m, options.primaryMetric)) ??
    r.metrics[0];

  return (
    <div className={cx(styles.wrapper, css({ width, height }))}>
      <div className={styles.summary}>
        <span>
          Yöntem: <b>{settings.method === 'ewma' ? `EWMA (λ = ${settings.lambda})` : 'Klasik eşik'}</b>, ±{settings.sigma}σ,{' '}
          {settings.consecutive} ardışık ölçümde teyit
        </span>
        <span style={{ color: statusColor(theme, 'normal') }}>● {counts.normal} Normal</span>
        <span style={{ color: statusColor(theme, 'suspect') }}>● {counts.suspect} Şüpheli</span>
        <span style={{ color: statusColor(theme, 'problem') }}>● {counts.problem} Problem</span>
      </div>

      <div className={cx(styles.grid, css({ gridTemplateColumns: `repeat(auto-fill, minmax(${cardWidth}px, 1fr))` }))}>
        {results.map((r) => {
          const color = statusColor(theme, r.status);
          const shown = metricForCard(r);
          const isOpen = !!open[r.machine];
          return (
            <button
              type="button"
              key={r.machine}
              className={styles.card}
              style={{ borderColor: color }}
              onClick={() => setOpen((o) => ({ ...o, [r.machine]: !o[r.machine] }))}
              aria-expanded={isOpen}
              data-testid={`machine-card-${r.machine}`}
            >
              <div className={styles.title}>
                <span className={styles.dot} style={{ background: color }} />
                {r.machine}
              </div>
              <div className={styles.status} style={{ color }}>
                {STATUS_LABEL[r.status]}
              </div>
              {r.cause && (
                <div>
                  Olası neden: {r.cause.name}
                  {r.cause.alarmStart ? `, alarm ${r.cause.alarmStart}. ölçümde başladı` : ''}
                </div>
              )}
              {shown && (
                <>
                  <Sparkline
                    metric={shown}
                    width={sparkWidth}
                    height={56}
                    color={color}
                    alarmColor={theme.colors.error.main}
                    limitColor={limitColor}
                    showLimits={options.showLimits ?? true}
                    baselineSize={settings.baselineSize}
                  />
                  <div className={styles.muted}>
                    {shown.name}
                    {options.showLimits ?? true ? ' (kesikli çizgi: kontrol limitleri)' : ''}
                  </div>
                </>
              )}
              {r.status !== 'normal' && !isOpen && (
                <div className={css({ marginTop: 6 })}>
                  {r.metrics.map((m) => (
                    <div key={m.name}>
                      {m.name}: z = {fmt(m.z)}
                      {m.alarmStart ? `, alarm: ${m.alarmStart}. ölçüm` : ''}
                    </div>
                  ))}
                </div>
              )}
              {isOpen && (
                <div className={styles.detail}>
                  {r.metrics.map((m) => (
                    <div key={m.name}>
                      <div>
                        <b>{m.name}</b>{' '}
                        <span style={{ color: statusColor(theme, m.status) }}>({STATUS_LABEL[m.status]})</span>
                      </div>
                      <Sparkline
                        metric={m}
                        width={sparkWidth}
                        height={40}
                        color={statusColor(theme, m.status)}
                        alarmColor={theme.colors.error.main}
                        limitColor={limitColor}
                        showLimits={options.showLimits ?? true}
                        baselineSize={settings.baselineSize}
                      />
                      <div className={styles.muted}>
                        Normal: {fmt(m.mean, 2)} ± {fmt(m.std, 2)} · son değer {fmt(m.values[m.values.length - 1], 2)} · z ={' '}
                        {fmt(m.z)}
                        {m.alarmStart ? ` · alarm ${m.alarmStart}. ölçümde` : ''}
                      </div>
                      <div className={styles.muted}>
                        Klasik eşik: {m.thresholdViolations} tek nokta ihlali · seçili yöntem + ardışık kural:{' '}
                        {m.confirmedAlarms} teyitli alarm
                      </div>
                    </div>
                  ))}
                  <div className={styles.muted}>{r.metrics[0]?.values.length ?? 0} ölçüm · kapatmak için tıkla</div>
                </div>
              )}
            </button>
          );
        })}
      </div>
      {footer}
    </div>
  );
};

function matches(m: MetricResult, key: string): boolean {
  const k = key.trim();
  return m.name.toLowerCase() === k.toLowerCase() || metricLabel(k) === m.name;
}
