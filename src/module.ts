import { PanelPlugin } from '@grafana/data';
import { AnomalyOptions } from './types';
import { AnomalyPanel } from './components/AnomalyPanel';
import { DEFAULT_SETTINGS } from './detection';

export const plugin = new PanelPlugin<AnomalyOptions>(AnomalyPanel).setPanelOptions((builder) => {
  return builder
    .addRadio({
      path: 'method',
      name: 'Yöntem',
      description: 'Klasik eşik tek ölçüme bakar, EWMA geçmişi yumuşatarak küçük kaymaları yakalar.',
      category: ['Anomali tespiti'],
      defaultValue: DEFAULT_SETTINGS.method,
      settings: {
        options: [
          { value: 'threshold', label: 'Klasik eşik' },
          { value: 'ewma', label: 'EWMA' },
        ],
      },
    })
    .addNumberInput({
      path: 'baselineSize',
      name: 'Normal davranış için ölçüm sayısı',
      description: 'Her makine için ilk N ölçümden ortalama ve standart sapma hesaplanır.',
      category: ['Anomali tespiti'],
      defaultValue: DEFAULT_SETTINGS.baselineSize,
      settings: { min: 2, integer: true },
    })
    .addSliderInput({
      path: 'sigma',
      name: 'Kontrol limiti genişliği (σ)',
      category: ['Anomali tespiti'],
      defaultValue: DEFAULT_SETTINGS.sigma,
      settings: { min: 1, max: 5, step: 0.5 },
    })
    .addSliderInput({
      path: 'lambda',
      name: 'EWMA λ',
      description: 'Küçük λ daha fazla yumuşatır.',
      category: ['Anomali tespiti'],
      defaultValue: DEFAULT_SETTINGS.lambda,
      settings: { min: 0.05, max: 1, step: 0.05 },
      showIf: (o) => o.method === 'ewma',
    })
    .addNumberInput({
      path: 'consecutive',
      name: 'Teyit için ardışık ölçüm',
      description: 'Limit bu kadar ardışık ölçümde aşılırsa makine "Problem", daha azsa "Şüpheli" olur.',
      category: ['Anomali tespiti'],
      defaultValue: DEFAULT_SETTINGS.consecutive,
      settings: { min: 1, max: 10, integer: true },
    })
    .addTextInput({
      path: 'primaryMetric',
      name: 'Normal kartta çizilecek ölçüm',
      description: 'CSV sütun adı (ör. temperature). Boşsa ilk ölçüm kullanılır.',
      category: ['Görünüm'],
      defaultValue: 'temperature',
    })
    .addBooleanSwitch({
      path: 'showLimits',
      name: 'Kontrol limitlerini göster',
      category: ['Görünüm'],
      defaultValue: true,
    })
    .addSliderInput({
      path: 'cardMinWidth',
      name: 'Kart genişliği (px)',
      category: ['Görünüm'],
      defaultValue: 200,
      settings: { min: 150, max: 400, step: 10 },
    })
    .addTextInput({
      path: 'developerName',
      name: 'Geliştirici',
      category: ['Görünüm'],
      defaultValue: 'İrem Balkuv',
    });
});
