import { expect, test } from '@playwright/test';
import { loginAs } from './support';

test('administrador entra e vê a visão geral da igreja', async ({ page }) => {
  await loginAs(page, 'TENANT_ADMIN');
  await expect(page.getByRole('navigation')).toContainText('Visão geral');
});
