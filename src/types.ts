import { DetectionMethod } from './detection';

export interface AnomalyOptions {
  method: DetectionMethod;
  baselineSize: number;
  sigma: number;
  lambda: number;
  consecutive: number;
  /** Metric drawn on the card when the machine is normal (CSV column name, e.g. "temperature"). */
  primaryMetric: string;
  cardMinWidth: number;
  showLimits: boolean;
  developerName: string;
}
