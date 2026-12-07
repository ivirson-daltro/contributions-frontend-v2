import { expect, test } from '@playwright/test';
import { fixture, loginAs, tenantPath } from './support';

/**
 * Escala do mês (F25): cultos regulares nos parâmetros, escala preenchida pelo perfil Educação religiosa
 * com atividades e lembretes, PDF e leitura sem escrita para o secretário e o tesoureiro.
 */

const seed = () => fixture().seed.A;
const leaders = (page: import('@playwright/test').Page) =>
  page.locator('.service-row input[name^="leader-"]').evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value));
const monthQuery = () => `?month=${seed()['scheduleYear']}-${String(seed()['scheduleMonth']).padStart(2, '0')}`;

test('administrador cadastra um culto regular e ele aparece nas datas da escala', async ({ page }) => {
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(`${tenantPath('settings')}?tab=services`);
  await expect(page.getByRole('heading', { name: 'Cultos regulares' })).toBeVisible();
  await expect(page.locator('input[name="serviceName0"]')).toHaveValue('Culto da noite');
  await page.getByRole('button', { name: 'Adicionar culto' }).click();
  await page.locator('input[name="serviceName1"]').fill('Culto de oração E2E');
  await page.locator('select[name="serviceWeekday1"]').selectOption({ label: 'Sábado' });
  await page.locator('input[name="serviceTime1"]').fill('06:00');
  await page.locator('input[name="serviceMessage1"]').uncheck();
  // reunião sem dirigente por data: fora da escala
  await page.getByRole('button', { name: 'Adicionar culto' }).click();
  await page.locator('input[name="serviceName2"]').fill('Encontro das organizações E2E');
  await page.locator('select[name="serviceWeekday2"]').selectOption({ label: 'Sexta-feira' });
  await page.locator('input[name="serviceTime2"]').fill('19:00');
  await page.locator('input[name="serviceInSchedule2"]').uncheck();
  await expect(page.locator('input[name="serviceMessage2"]')).toBeDisabled();
  await page.getByRole('button', { name: 'Salvar cultos' }).click();
  await expect(page.getByText('Cultos regulares atualizados.')).toBeVisible();

  await page.goto(`${tenantPath('schedule')}${monthQuery()}`);
  await expect(page.getByText(/· Sábado/).first()).toBeVisible();
  await expect(page.getByText('Culto de oração E2E').first()).toBeVisible();
  // culto sem mensagem: só destaque e dirigente
  const saturday = page.locator('.service-row').filter({ hasText: 'Culto de oração E2E' }).first();
  await expect(saturday.getByText('Sem mensagem')).toBeVisible();
  await expect(saturday.getByLabel('Mensagem')).toHaveCount(0);
  // fora da escala: não gera datas
  await expect(page.getByText('Encontro das organizações E2E')).toHaveCount(0);
});

test('Educação religiosa adiciona uma atividade e um lembrete, salva e baixa o PDF', async ({ page }) => {
  await loginAs(page, 'RELIGIOUS_EDUCATION');
  await page.goto(`${tenantPath('schedule')}${monthQuery()}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Escala do mês' })).toBeVisible();
  await expect.poll(() => leaders(page)).toContain('Dirigente A');

  await page.getByRole('button', { name: 'Adicionar atividade' }).click();
  const row = page.locator('.event-row:not(.reminder-row)').last();
  await row.getByLabel('Descrição').fill('Ensaio do coral E2E');
  await row.getByLabel('Horário').fill('19:00');
  await row.getByLabel('Responsável').selectOption({ label: 'Ministério de oração A' });
  await page.getByRole('button', { name: 'Adicionar lembrete' }).click();
  await page.locator('.reminder-row').last().getByLabel('Descrição').fill('Trazer alimentos E2E');
  await page.getByRole('button', { name: 'Salvar escala' }).first().click();
  await expect(page.getByText('Escala do mês salva.')).toBeVisible();

  await page.reload();
  await expect.poll(() => page.locator('.event-row input[name^="title-"]').evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value)))
    .toContain('Ensaio do coral E2E');
  await expect.poll(() => page.locator('.reminder-row input').evaluateAll((items) => items.map((item) => (item as HTMLInputElement).value)))
    .toContain('Trazer alimentos E2E');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/^Calendário de Atividades [A-Z]+ – [A-ZÇ]+-\d{4}\.pdf$/);
});

for (const role of ['SECRETARY', 'TREASURER'] as const) test(`${role} consulta a escala sem alterar`, async ({ page }) => {
  await loginAs(page, role);
  await page.goto(`${tenantPath('schedule')}${monthQuery()}`);
  await expect.poll(() => leaders(page)).toContain('Dirigente A');
  await expect(page.locator('.service-row input[name^="leader-"]').first()).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Salvar escala' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adicionar atividade' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Adicionar lembrete' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeEnabled();
});
