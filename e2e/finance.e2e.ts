import { expect, test, type Locator, type Page } from '@playwright/test';
import { fixture, loginAs, tenantPath } from './support';

/**
 * Fluxo financeiro do Tesoureiro na igreja A (§11): contribuição (com aviso de duplicidade e cancelamento com
 * motivo) → despesa → conta a pagar paga e estornada → relatório mensal → fechar e reabrir o mês.
 * Cada teste devolve o mês ao estado aberto, para não depender da ordem.
 */

// PNG 1x1 válido
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

async function typeMoney(input: Locator, digits: string): Promise<void> {
  await input.click();
  await input.pressSequentially(digits);
}

function dialog(page: Page, title: RegExp | string): Locator {
  return page.locator('dialog[open]').filter({ has: page.getByRole('heading', { name: title }) });
}

test('contribuição: aviso de duplicidade, registro e cancelamento com motivo', async ({ page }) => {
  const seed = fixture().seed.A;
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('contributions'));
  await page.getByRole('button', { name: 'Nova contribuição' }).click();

  const form = dialog(page, /contribuição/i);
  await form.getByLabel('Tipo de contribuição').selectOption(String(seed['contributionTypeId']));
  await form.getByLabel('Data do lançamento').fill(today());
  await form.getByRole('combobox', { name: /Membro/ }).fill('Maria');
  await form.getByRole('option', { name: 'Maria A' }).click();
  await typeMoney(form.getByLabel('Valor (R$)'), '10000');
  await form.getByLabel('Meio de recebimento').selectOption(String(seed['receiptMethodId']));
  await form.getByLabel('Observação').fill('Oferta conferida E2E');
  await form.getByRole('button', { name: 'Salvar contribuição' }).click();

  // Mesmo membro, tipo, valor e data da contribuição semeada: a tela pede confirmação (RN-8.11)
  const warning = form.getByRole('alert').filter({ hasText: 'Possível lançamento em duplicidade' });
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Registrar mesmo assim' }).click();
  await expect(form).toBeHidden();
  const row = page.getByRole('row').filter({ hasText: 'Oferta conferida E2E' });
  await expect(row).toBeVisible();

  // Cancelar exige motivo (RN-8.6)
  await row.getByRole('button', { name: /Excluir contribuição/ }).click();
  const confirm = dialog(page, 'Excluir contribuição?');
  await confirm.getByRole('button', { name: 'Excluir contribuição' }).click();
  await expect(confirm.getByText('Informe o motivo, com pelo menos 5 caracteres.')).toBeVisible();
  await expect(confirm).toBeVisible();
  await confirm.getByLabel('Motivo do cancelamento').fill('Lançada em duplicidade no teste');
  await confirm.getByRole('button', { name: 'Excluir contribuição' }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'Oferta conferida E2E' })).toHaveCount(0);
});

test('despesa: cadastro e cancelamento com motivo', async ({ page }) => {
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('expenses'));
  await page.getByRole('button', { name: /Nova\s+despesa/ }).click();
  const form = dialog(page, 'Nova despesa');
  await form.getByLabel('Descrição').fill('Material de limpeza E2E');
  await typeMoney(form.getByLabel('Valor (R$)'), '4590');
  await form.getByLabel('Data').fill(today());
  await form.getByLabel('Categoria').selectOption({ index: 1 });
  await form.getByLabel('Meio de pagamento').selectOption({ index: 1 });
  await form.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(form).toBeHidden();
  const row = page.getByRole('row').filter({ hasText: 'Material de limpeza E2E' });
  await expect(row).toContainText('45,90');

  await row.getByRole('button', { name: 'Cancelar Material de limpeza E2E' }).click();
  const confirm = dialog(page, 'Cancelar despesa');
  await expect(confirm.getByRole('button', { name: 'Confirmar cancelamento' })).toBeDisabled();
  await confirm.getByLabel(/Motivo do cancelamento/).fill('Compra desfeita no teste');
  await confirm.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await expect(confirm).toBeHidden();
});

// PDF mínimo de uma página
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

/** Recursos de JavaScript recentes que muitos navegadores ainda não têm; o pdfjs padrão depende deles */
const NEW_JS_FEATURES = [
  'Map.prototype.getOrInsertComputed', 'Map.prototype.getOrInsert', 'WeakMap.prototype.getOrInsertComputed',
  'WeakMap.prototype.getOrInsert', 'Math.sumPrecise', 'Uint8Array.fromBase64', 'Uint8Array.prototype.toBase64',
  'Uint8Array.prototype.toHex',
].map((path) => `delete ${path};`).join(' ');

test('despesa: comprovante em PDF aparece na prévia mesmo em navegador sem os recursos novos de JavaScript', async ({ page }) => {
  // simula navegador anterior na página e no worker do pdfjs
  await page.addInitScript(NEW_JS_FEATURES);
  await page.route('**/assets/pdfjs/pdf.worker.min.mjs', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${NEW_JS_FEATURES}\n${await response.text()}` });
  });

  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('expenses'));
  await page.getByRole('button', { name: /Nova\s+despesa/ }).click();
  const form = dialog(page, 'Nova despesa');
  await form.getByLabel('Descrição').fill('Microfones E2E');
  await typeMoney(form.getByLabel('Valor (R$)'), '12000');
  await form.getByLabel('Data').fill(today());
  await form.getByLabel('Categoria').selectOption({ index: 1 });
  await form.getByLabel('Meio de pagamento').selectOption({ index: 1 });
  await form.locator('input[type=file]').setInputFiles({ name: 'microfones.pdf', mimeType: 'application/pdf', buffer: PDF });
  await form.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'Ver comprovantes de Microfones E2E' }).click();
  const viewer = dialog(page, 'Comprovantes');
  await expect(viewer.getByRole('img', { name: 'Página 1 de 1' })).toBeVisible();
  await expect(viewer.getByText('Não foi possível exibir o PDF')).toHaveCount(0);

  await page.keyboard.press('Escape');
  const row = page.getByRole('row').filter({ hasText: 'Microfones E2E' });
  await row.getByRole('button', { name: 'Cancelar Microfones E2E' }).click();
  const confirm = dialog(page, 'Cancelar despesa');
  await confirm.getByLabel(/Motivo do cancelamento/).fill('Limpeza do teste');
  await confirm.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await expect(confirm).toBeHidden();
});

test('conta a pagar: cadastro, pagamento e estorno', async ({ page }) => {
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('payables'));
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const form = dialog(page, 'Nova conta');
  await form.getByLabel('Descrição').fill('Energia E2E');
  await form.getByLabel('Tipo').selectOption('ONCE');
  await form.getByLabel('Categoria').selectOption({ index: 1 });
  await typeMoney(form.getByLabel('Valor previsto (R$)'), '12000');
  await form.getByLabel('Data de início').fill(today());
  await form.getByLabel('Data de vencimento').fill(today());
  await form.getByRole('button', { name: 'Salvar conta' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'Vencimentos', exact: true }).click();
  await page.getByRole('button', { name: 'Pagar Energia E2E' }).click();
  const payment = dialog(page, 'Registrar pagamento');
  await payment.getByLabel('Data do pagamento').fill(today());
  await payment.getByLabel('Meio de pagamento').selectOption({ index: 1 });
  // Comprovante obrigatório na configuração padrão da igreja (RN-16.x)
  await payment.locator('input[type=file]').setInputFiles({ name: 'comprovante.png', mimeType: 'image/png', buffer: PNG });
  await expect(payment.getByText('comprovante.png')).toBeVisible();
  await payment.getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(payment).toBeHidden();

  await page.getByRole('button', { name: 'Pagamentos', exact: true }).click();
  // A aba de pagamentos não mostra a descrição da conta: a linha é a de R$ 120,00, a única com esse valor
  const paid = page.getByRole('row').filter({ hasText: 'R$ 120,00' });
  await expect(paid).toContainText('Ativo');
  await paid.getByRole('button', { name: 'Estornar' }).click();
  const confirm = page.getByRole('dialog', { name: 'Estornar pagamento' });
  await expect(confirm.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  await confirm.getByLabel('Motivo').fill('Pago em duplicidade no teste');
  await confirm.getByRole('button', { name: 'Confirmar' }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'R$ 120,00' })).toContainText(/Estornad/);
});

test('fechamento: relatório mensal, fechar o mês bloqueia lançamentos e reabrir exige motivo', async ({ page }) => {
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('closing'));
  await expect(page.getByRole('heading', { level: 1, name: /Fechamento/ })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Relatório mensal' }).click();
  expect((await download).suggestedFilename()).toMatch(/^relatorio-mensal-\d{4}-\d{2}\.pdf$/);

  await page.getByRole('button', { name: 'Fechar mês' }).click();
  const close = dialog(page, /^Fechar /);
  await close.getByRole('button', { name: 'Confirmar fechamento' }).click();
  await expect(close).toBeHidden();
  await expect(page.getByRole('button', { name: 'Reabrir mês' })).toBeVisible();

  // Mês fechado: a despesa do mês não pode mais ser cancelada
  await page.goto(tenantPath('expenses'));
  const seeded = page.getByRole('row').filter({ hasText: 'Despesa A' });
  await expect(seeded.getByRole('button', { name: 'Cancelar Despesa A' })).toBeDisabled();

  await page.goto(tenantPath('closing'));
  await page.getByRole('button', { name: 'Reabrir mês' }).click();
  const reopen = dialog(page, /^Reabrir /);
  await expect(reopen.getByRole('button', { name: 'Reabrir mês' })).toBeDisabled();
  await reopen.getByLabel(/Motivo da reabertura/).fill('Revisar lançamento no teste');
  await reopen.getByRole('button', { name: 'Reabrir mês' }).click();
  await expect(reopen).toBeHidden();
  await expect(page.getByRole('button', { name: 'Fechar mês' })).toBeVisible();
});

test('Fiscal consulta o fechamento sem fechar nem reabrir', async ({ page }) => {
  await loginAs(page, 'FISCAL');
  await page.goto(tenantPath('closing'));
  await expect(page.getByRole('heading', { level: 1, name: /Fechamento/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fechar mês' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Relatório mensal' })).toHaveCount(0);
});
