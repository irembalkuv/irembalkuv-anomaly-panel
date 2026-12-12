# Makine Anomali Paneli: Grafana Panel Plugin

| | |
|---|---|
| **Student** | İrem Balkuv (2200004679) |
| **Course** | SEN0415 Advanced Web Programming, İstanbul Kültür University, Fall 2026 |
| **Project** | Final Project, Grafana track, panel plugin |
| **Group** | Individual project (1 member: İrem Balkuv) |
| **Repository** | https://github.com/irembalkuv/irembalkuv-anomaly-panel |
| **Plugin ID** | `irembalkuv-anomaly-panel` |

A Grafana **panel plugin** written in TypeScript + React. It watches production-line machines
(temperature, waiting time, defect count) and flags likely failures with
**statistical process control**, using either a classic threshold (Shewhart) chart or an **EWMA** chart.
The project uses no machine learning. Each machine learns its own normal behaviour from its first
measurements, and every later measurement is checked against control limits.

The student name is shown inside the plugin UI, at the bottom of every panel:
**"Developed by İrem Balkuv · SEN0415 Advanced Web Programming, Fall 2026"**.

## Screenshots

**Plugin running in Grafana (name visible at the bottom of both panels)**

![Plugin running in Grafana](docs/screenshot.png)

**Click a card to open the details of a machine**

![Card details](docs/screenshot-details.png)

**Panel options in the Grafana panel editor**

![Panel options](docs/screenshot-options.png)

## Demo video

A 1.5-minute demo video is uploaded to CATS with this submission. It shows:

1. The dashboard with both panels and the "Developed by İrem Balkuv" line
2. Clicking cards to open the details of Makine 1, 2 and 3
3. Opening the panel editor and changing the method (Klasik eşik / EWMA) and the σ limit, with the cards updating live

## What the panel does

1. **Reads the query result** from Grafana. Each row holds a machine name, an optional column
   that sets the sample order, and numeric measurements. The panel accepts long format (CSV) and
   wide format (one frame per machine).
2. **Learns normal behaviour per machine** by computing the mean and standard deviation of the
   first *N* measurements (Phase I, the shaded area on the mini charts).
3. **Monitors the remaining measurements** (Phase II) with the method picked in the panel options:
   - *Klasik eşik*: an alarm is raised when a single value leaves `μ ± L·σ`.
   - *EWMA*: `z_t = λ·x_t + (1-λ)·z_{t-1}` with time-varying limits
     `μ ± L·σ·√(λ/(2-λ)·(1-(1-λ)^{2t}))`. The smoothing ignores one-off spikes and still
     detects small drifts that last.
4. **Reduces false alarms with a consecutive rule**. A machine is marked **Problem olabilir**
   when the limit is exceeded for *k* measurements in a row. A shorter run gives **Şüpheli**,
   and no violation gives **Normal**. After *k* in-control measurements in a row the machine
   goes back to Normal.
5. **Explains the alarm**. Each card shows the likely cause (the metric whose alarm started
   first), the measurement number where the alarm started, and the z-score of every metric.
6. **Shows details on click**. Clicking a card opens a chart for every metric with its mean ± σ,
   last value and z-score. It also compares the classic threshold (single-point violations) with
   the selected method plus the consecutive rule (confirmed alarms).

### Panel options

| Option | Default | Meaning |
|---|---|---|
| Yöntem | EWMA | Classic threshold or EWMA |
| Normal davranış için ölçüm sayısı | 15 | Baseline size N |
| Kontrol limiti genişliği (σ) | 3 | L |
| EWMA λ | 0.2 | Smoothing (only for EWMA) |
| Teyit için ardışık ölçüm | 2 | k, consecutive violations needed for "Problem" |
| Normal kartta çizilecek ölçüm | temperature | Metric drawn on healthy cards |
| Kontrol limitlerini göster | on | Dashed limit lines |
| Kart genişliği | 200 px | Minimum card width (the grid is responsive) |
| Geliştirici | İrem Balkuv | Name shown in the footer |

## Sample data

`sample-data/machines.csv` contains 3 machines × 30 measurements. I generated this data myself
and placed known events in it:

| Machine | Injected event | Expected result |
|---|---|---|
| Makine 1 | one temperature spike at measurement 18 | Classic threshold sees 1 violation; consecutive rule and EWMA → **Normal** (false alarm avoided) |
| Makine 2 | waiting time drifts up from measurement 23, defects follow | **Problem olabilir**, cause: *Bekleme süresi* |
| Makine 3 | short temperature bump at 20–21 | **Normal** |

The provisioned dashboard sends this CSV to the panel through the **TestData** data source
(*CSV Content* scenario) and shows the EWMA and classic-threshold versions side by side.

## Install and run

**Requirements:** Git, Docker Desktop (on Windows with the WSL2 backend), Node.js 22 or newer.

```bash
git clone https://github.com/irembalkuv/irembalkuv-anomaly-panel.git
cd irembalkuv-anomaly-panel
npm install
npm run build          # creates dist/ (use `npm run dev` to rebuild on every change)
docker compose up      # Grafana 13 at http://localhost:3000, plugin + dashboard provisioned
```

1. Start Docker Desktop before `docker compose up`.
2. After Grafana starts, open http://localhost:3000. The dev container lets you in without a login.
3. Go to **Dashboards → Üretim Hattı - Anomali Tespiti**, or open http://localhost:3000/d/irem-anomaly directly.
4. To use the panel with other data, add a new visualization and choose **Makine Anomali Paneli**.
5. To stop Grafana, press `Ctrl+C` in the terminal or run `docker compose down`.

### Windows notes

- If PowerShell answers `npm.ps1 cannot be loaded because running scripts is disabled`, use
  `npm.cmd install` and `npm.cmd run build` instead of `npm`.
- If Grafana shows an "Unauthorized" message, the browser still holds an old Grafana session.
  Open the dashboard link above directly, or sign in with `admin` / `admin` (local dev container only).

### Tests

```bash
npm run test:ci   # 13 unit + component tests (detection math, sample data, rendering, name visible)
npm run typecheck
npm run lint
npm run e2e       # Playwright end-to-end test, needs `docker compose up` running
```

## Project structure

```
src/
  module.ts                       panel registration + options editor
  detection.ts                    baseline, threshold, EWMA, consecutive rule, likely cause
  detection.test.ts               unit tests for the detection logic and the sample data
  data.ts                         Grafana DataFrames → per-machine series
  components/AnomalyPanel.tsx     cards, summary bar, click-to-expand details, footer with my name
  components/AnomalyPanel.test.tsx  component tests (rendering, click, name visible)
  components/Sparkline.tsx        SVG mini chart with control limits and alarm markers
  plugin.json                     plugin metadata
dist/                             built plugin that Grafana loads (output of npm run build)
provisioning/                     TestData data source + demo dashboard (dashboard.json)
sample-data/machines.csv          generated measurements with an injected fault
docs/                             screenshots
tests/panel.spec.ts               Playwright e2e test
package.json, .config/            build scripts (webpack, jest, eslint, docker)
docker-compose.yaml               Grafana development server
```

## How it was built

1. Created the project skeleton with `npx @grafana/create-plugin@latest`, choosing a panel plugin with TypeScript + React.
2. Wrote the detection logic as pure functions in `detection.ts` and tested them with Jest before building the UI.
3. Converted Grafana DataFrames into per-machine series in `data.ts`.
4. Built the UI with `@grafana/ui` theme colours, so it works in both dark and light themes, and drew the charts in plain SVG.
5. Added the panel options and provisioned a demo dashboard that reads the sample CSV through the TestData data source.
6. Built the plugin, loaded it into Grafana running in Docker, and checked the result on the dashboard.

## Submission contents

| Required item | Where |
|---|---|
| Git repository link (bonus) | https://github.com/irembalkuv/irembalkuv-anomaly-panel |
| Plugin folder (source code, plugin.json, build scripts) | this repository / zip: `src/`, `src/plugin.json`, `package.json`, `.config/`, built plugin in `dist/` |
| Screenshot of the plugin in Grafana showing my name | `docs/screenshot.png` (also uploaded to CATS) |
| Demo video | uploaded to CATS |
| Optional dashboard JSON using the plugin | `provisioning/dashboards/dashboard.json` |

## Bonus claims

| Bonus category | What the project has |
|---|---|
| Datasource usage | Uses the existing TestData data source (*CSV Content*) |
| Datasource ops | Groups, orders and processes the query result per machine; supports long and wide formats |
| Panel ops | Per-machine baseline, two detection methods (threshold, EWMA), consecutive rule, likely cause, alarm start, z-scores, method comparison |
| Panel configuration options | 9 options (method, N, σ, λ, k, metric, limits, card width, name) |
| Interactivity | Hover effect, click to expand details, keyboard accessible cards |
| Responsive design | Card grid adapts to the panel width |
| Additional panel | The demo dashboard shows the EWMA and classic threshold panels side by side |
| Test | Jest unit tests, React Testing Library component tests, Playwright e2e test |
| GitHub | Public repository linked above |
| Documentation | This README with screenshots and install/run instructions |
| Good code | Typed TypeScript, detection logic separated from UI, lint + typecheck clean |

## License

Apache-2.0
