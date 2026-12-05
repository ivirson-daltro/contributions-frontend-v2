import { expect, test } from '@playwright/test';
import { fixture, tenantPath } from './support';

/** Primeiro acesso com MFA (CT-E2E-001): tutorial, QR das lojas, código errado e ativação */
test('primeiro acesso: tutorial do Google Authenticator, QR das lojas e ativação do MFA', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#email').fill(fixture().mfaSetupUser);
  await page.locator('#password').fill(fixture().password);
  await page.getByRole('button', { name: /^Entrar/ }).click();

  await expect(page).toHaveURL(/\/two-factor/);
  await expect(page.getByRole('heading', { name: 'Proteja seu acesso' })).toBeVisible();

  // tutorial aberto, com o passo a passo e as duas lojas (QR e link)
  const tutorial = page.locator('details.two-factor-tutorial');
  await expect(tutorial).toHaveAttribute('open', '');
  await expect(tutorial.getByText('Ler código QR')).toBeVisible();
  const stores = page.getByRole('group', { name: 'Baixar o Google Authenticator' });
  await expect(stores.getByRole('link', { name: /App Store/ })).toHaveAttribute('href', /apps\.apple\.com\/app\/google-authenticator\/id388497605/);
  await expect(stores.getByRole('link', { name: /Google Play/ })).toHaveAttribute('href', /id=com\.google\.android\.apps\.authenticator2/);
  for (const name of ['App Store', 'Google Play']) {
    const qr = stores.getByRole('img', { name: `QR code para baixar o Google Authenticator na ${name}` });
    await expect(qr).toBeVisible();
    expect(await qr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  const setupQr = page.getByRole('img', { name: 'QR code para configurar o autenticador' });
  await expect(setupQr).toBeVisible();
  expect(await setupQr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
  await page.screenshot({ path: 'test-results/mfa-setup.png', fullPage: true });

  // código errado não ativa; o certo ativa e segue para a igreja
  await page.getByLabel('Código de verificação').fill('000000');
  await page.getByRole('button', { name: 'Ativar proteção e continuar' }).click();
  await expect(page).toHaveURL(/\/two-factor/);
  await page.getByLabel('Código de verificação').fill(fixture().totpCode);
  await page.getByRole('button', { name: 'Ativar proteção e continuar' }).click();
  await expect(page).toHaveURL(new RegExp(tenantPath()));
});

/** Perfil só de consulta (fiscal) entra sem MFA; o MFA é para quem altera dados (RN-2.3) */
test('fiscal sem autenticador entra na igreja sem passar pela verificação', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#email').fill(fixture().readOnlyUser);
  await page.locator('#password').fill(fixture().password);
  await page.getByRole('button', { name: /^Entrar/ }).click();

  await expect(page).toHaveURL(new RegExp(tenantPath()));
  await expect(page).not.toHaveURL(/\/two-factor/);
});
