# Makine Anomali Paneli

Grafana panel plugin that detects machine anomalies (temperature, waiting time, defect count)
with classic threshold and EWMA control charts, a consecutive-violation rule against false
alarms, and a likely-cause explanation per machine.

**Developed by İrem Balkuv**, SEN0415 Advanced Web Programming, İstanbul Kültür University, Fall 2026.

Data: any query that returns a machine name column (string) and numeric measurement columns,
optionally with a `sample` column for ordering. See the project README for details.
