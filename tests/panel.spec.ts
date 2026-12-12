import { test, expect } from '@grafana/plugin-e2e';

test('shows machine cards, the injected fault and the developer name', async ({ gotoDashboardPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoDashboardPage(dashboard);
  await expect(page.getByTestId('machine-card-Makine 2').first()).toContainText('Problem');
  await expect(page.getByTestId('developer-name').first()).toContainText('İrem Balkuv');
});
