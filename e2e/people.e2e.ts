import { expect, test } from '@playwright/test';
import { loginAs, tenantPath } from './support';

/** Membros (F06), contribuintes do ano (F07), perfil da conta (F03) e sair */

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('Secretário cadastra um membro e o encontra na lista', async ({ page }) => {
  await loginAs(page, 'SECRETARY');
  await page.goto(tenantPath('members'));
  await page.getByRole('button', { name: 'Novo membro' }).click();
  const form = page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: 'Novo membro' }) });
  await form.getByLabel(/Nome completo/).fill('Ana Clara E2E');
  await form.getByLabel(/Tipo de membro/).selectOption({ index: 1 });
  // Cadastro em três etapas: dados, endereço, igreja
  await form.getByRole('button', { name: 'Continuar para endereço' }).click();
  await form.getByRole('button', { name: 'Continuar para igreja' }).click();
  await form.getByRole('button', { name: 'Salvar membro' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Ana Clara E2E').first()).toBeVisible();
});

test('Fiscal vê a lista de membros sem cadastrar', async ({ page }) => {
  await loginAs(page, 'FISCAL');
  await page.goto(tenantPath('members'));
  await expect(page.getByText('Maria A').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo membro' })).toHaveCount(0);
});

test('Presidente consulta os contribuintes do ano', async ({ page }) => {
  await loginAs(page, 'PRESIDENT');
  await page.goto(tenantPath('members'));
  await page.getByRole('button', { name: 'Contribuintes' }).click();
  await expect(page.getByText('Maria A').first()).toBeVisible();
  await expect(page.getByText('Maria B')).toHaveCount(0);
});

test('perfil da conta: nome de exibição e foto', async ({ page }) => {
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('account/profile'));
  await expect(page.getByRole('heading', { level: 1, name: 'Meu perfil' })).toBeVisible();
  await page.getByLabel(/Nome de exibição/).fill('Tesoureira da Igreja A');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Tesoureira da Igreja A').first()).toBeVisible();

  await page.locator('label.avatar-upload input[type=file]').setInputFiles({ name: 'eu.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('Trocar foto')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Remover' }).click();
  await expect(page.getByText('Enviar foto')).toBeVisible();
});

test('sair encerra a sessão e as telas da igreja pedem login de novo', async ({ page }) => {
  await loginAs(page, 'FISCAL');
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto(tenantPath('contributions'));
  await expect(page).toHaveURL(/\/login/);
});
