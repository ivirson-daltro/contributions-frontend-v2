import { expect, test, type Browser, type Page } from '@playwright/test';
import { fixture, login, loginAs, tenantPath } from './support';

/**
 * Administração da igreja: acesso dos perfis por igreja (§5.3), convite e aceite (F04),
 * pedido de cancelamento visto pela plataforma (RN-1.6, RN-21.8) e exportação (RN-1.5).
 * Cada teste devolve a igreja A ao estado inicial.
 */

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navegação da igreja' });

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4300',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  });
  return context.newPage();
}

test('acesso dos perfis: liberar contribuições ao Secretário muda o menu dele e restaurar volta ao padrão', async ({
  page,
  browser,
}) => {
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('access'));
  const cell = page.getByRole('combobox', { name: /^Contribuições · Secret/ });
  await expect(cell).toHaveValue('NONE');
  await cell.selectOption('READ');
  await expect(page.getByText('Padrão: Sem acesso')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('button', { name: 'Salvar alterações' })).toBeDisabled();

  const secretary = await newPage(browser);
  await loginAs(secretary, 'SECRETARY');
  await expect(
    nav(secretary).getByRole('link', { name: 'Contribuições', exact: true }),
  ).toBeVisible();
  await secretary.goto(tenantPath('contributions'));
  await expect(secretary.getByRole('cell', { name: /Maria A/ }).first()).toBeVisible();
  await expect(secretary.getByRole('button', { name: 'Nova contribuição' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Restaurar padrão' }).click();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('button', { name: 'Restaurar padrão' })).toBeDisabled();
  await expect(cell).toHaveValue('NONE');

  await secretary.reload();
  await expect(secretary.getByRole('heading', { name: 'Acesso não disponível' })).toBeVisible();
  await secretary.context().close();
});

test('convite: o administrador gera o link e a pessoa cria o acesso com o perfil convidado', async ({
  page,
  browser,
}) => {
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('users'));
  await page.getByPlaceholder('pessoa@exemplo.com').fill('novo.fiscal@example.test');
  await page
    .locator('label.role-option')
    .filter({ hasText: /Conselho fiscal|Fiscal/ })
    .getByRole('checkbox')
    .check();
  await page.getByRole('button', { name: 'Gerar link de convite' }).click();
  const link = page.getByRole('textbox', { name: 'Link do convite' });
  await expect(link).toBeVisible();
  const url = new URL(await link.inputValue());

  const guest = await newPage(browser);
  await guest.goto(`${url.pathname}${url.search}${url.hash}`);
  await expect(guest.getByRole('heading', { name: 'Você foi convidado' })).toBeVisible();
  await guest.getByLabel('Nome de exibição').fill('Novo Fiscal');
  await guest.locator('#invite-password').fill('Senha123forte');
  await guest.getByRole('button', { name: /Aceitar|Criar|Confirmar/ }).click();
  await expect(guest.getByRole('heading', { name: 'Convite aceito!' })).toBeVisible();

  await login(guest, 'novo.fiscal@example.test', 'Senha123forte');
  await expect(guest).toHaveURL(new RegExp(`/tenant/${fixture().tenants.A.slug}`));
  await expect(nav(guest).getByRole('link', { name: 'Auditoria', exact: true })).toBeVisible();
  await expect(nav(guest).getByRole('link', { name: 'Configurações', exact: true })).toHaveCount(0);
  await guest.context().close();
});

test('pedido de cancelamento: a igreja registra, a plataforma vê na grade e a igreja retira', async ({
  page,
  browser,
}) => {
  const data = fixture();
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('settings'));
  await page.getByRole('button', { name: 'Solicitar encerramento' }).click();
  const reason = page.getByLabel(/Motivo do cancelamento/);
  await reason.fill('abc');
  await expect(page.getByRole('button', { name: 'Registrar pedido' })).toBeDisabled();
  await reason.fill('Igreja vai se fundir com outra congregação');
  await page.getByRole('button', { name: 'Registrar pedido' }).click();
  await expect(page.getByText('Pedido de cancelamento registrado', { exact: true })).toBeVisible();

  const platform = await newPage(browser);
  await login(platform, data.platformAdmin);
  await platform.goto('/platform/tenants');
  const row = platform.getByRole('row').filter({ hasText: data.tenants.A.name });
  await expect(row).toContainText('Cancelamento solicitado');
  await expect(
    platform.getByRole('row').filter({ hasText: data.tenants.B.name }),
  ).not.toContainText('Cancelamento solicitado');

  await page.getByRole('button', { name: 'Retirar pedido' }).click();
  await expect(page.getByRole('button', { name: 'Solicitar encerramento' })).toBeVisible();
  await platform.reload();
  await expect(
    platform.getByRole('row').filter({ hasText: data.tenants.A.name }),
  ).not.toContainText('Cancelamento solicitado');
  await platform.context().close();
});

test('exportação dos dados gera a planilha na hora', async ({ page }) => {
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('settings'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar para Excel' }).click();
  expect((await download).suggestedFilename()).toMatch(/^exportacao-\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test('auditoria lista as ações registradas', async ({ page }) => {
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('audit'));
  await expect(page.getByRole('heading', { level: 1, name: 'Auditoria' })).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toBeVisible();
});

test('meio de recebimento cadastrado aparece na contribuição e não na despesa', async ({
  page,
}) => {
  const name = `Rendimentos E2E ${Date.now()}`;
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('settings'));
  await page.getByRole('button', { name: 'Catálogos' }).click();
  const catalog = page.getByLabel('Catálogo');
  await expect(catalog.locator('option')).toContainText([
    'Meios de recebimento (contribuições)',
    'Meios de pagamento (despesas)',
  ]);
  await catalog.selectOption({ label: 'Meios de recebimento (contribuições)' });
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await page.getByLabel('Descrição').fill(name);
  await page.getByLabel('Classificação').selectOption({ index: 3 });
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: name })).toBeVisible();

  // o cadastro de pagamento não mostra o item
  await catalog.selectOption({ label: 'Meios de pagamento (despesas)' });
  await expect(page.getByRole('row').filter({ hasText: name })).toHaveCount(0);

  await page.goto(tenantPath('contributions'));
  await page.getByRole('button', { name: 'Nova contribuição' }).click();
  await expect(
    page
      .locator('dialog[open]')
      .getByLabel('Meio de recebimento')
      .locator('option', { hasText: name }),
  ).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.goto(tenantPath('expenses'));
  await page.getByRole('button', { name: /Nova\s+despesa/ }).click();
  await expect(
    page
      .locator('dialog[open]')
      .getByLabel('Meio de pagamento')
      .locator('option', { hasText: name }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');

  // devolve a igreja ao estado inicial
  await page.goto(tenantPath('settings'));
  await page.getByRole('button', { name: 'Catálogos' }).click();
  await page.getByLabel('Catálogo').selectOption({ label: 'Meios de recebimento (contribuições)' });
  page.once('dialog', (confirm) => void confirm.accept());
  await page
    .getByRole('row')
    .filter({ hasText: name })
    .getByRole('button', { name: 'Excluir' })
    .click();
  await expect(page.getByRole('row').filter({ hasText: name })).toHaveCount(0);
});

test('Informações gerais: endereço pelo CEP, pastor, telefone e e-mail ficam salvos nos dados da igreja', async ({
  page,
}) => {
  // consulta do CEP simulada (sem depender da internet)
  await page.route('https://viacep.com.br/ws/42811280/json/', (route) =>
    route.fulfill({
      json: {
        cep: '42811-280',
        logradouro: 'Rua Marechal Floriano',
        bairro: 'Parafuso',
        localidade: 'Camaçari',
        uf: 'BA',
      },
    }),
  );
  await loginAs(page, 'TENANT_ADMIN');
  await page.goto(tenantPath('settings'));
  const save = page.getByRole('button', { name: 'Salvar dados' });
  await page.getByLabel('CNPJ').fill('34326413000182');
  await expect(page.getByLabel('CNPJ')).toHaveValue('34.326.413/0001-82');
  await page.getByLabel('CEP').fill('42811280');
  await expect(page.getByLabel('CEP')).toHaveValue('42811-280');
  await expect(page.getByLabel('Logradouro')).toHaveValue('Rua Marechal Floriano');
  await expect(page.getByLabel('Bairro')).toHaveValue('Parafuso');
  await expect(page.getByLabel('Cidade')).toHaveValue('Camaçari');
  await expect(page.getByLabel('UF').locator('option:checked')).toHaveText('BA');
  await page.getByLabel('Pastor').fill('Márcio Chagas da Silva');
  await page.getByLabel('Telefone').fill('71981215544');
  await expect(page.getByLabel('Telefone')).toHaveValue('(71) 9 8121-5544');
  await page.getByLabel('E-mail').fill('sem-arroba');
  await expect(save).toBeDisabled();
  await page.getByLabel('E-mail').fill('igreja@example.test');
  await save.click();
  await expect(page.getByText('Dados da igreja atualizados.')).toBeVisible();
  await page.screenshot({ path: 'test-results/cabecalho-documentos.png', fullPage: true });

  await page.reload();
  const expected: [string, string][] = [
    ['CNPJ', '34.326.413/0001-82'],
    ['CEP', '42811-280'],
    ['Logradouro', 'Rua Marechal Floriano'],
    ['Número', ''],
    ['Bairro', 'Parafuso'],
    ['Cidade', 'Camaçari'],
    ['Pastor', 'Márcio Chagas da Silva'],
    ['Telefone', '(71) 9 8121-5544'],
    ['E-mail', 'igreja@example.test'],
  ];
  for (const [label, value] of expected)
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
  await expect(page.getByLabel('UF').locator('option:checked')).toHaveText('BA');

  // volta ao estado inicial
  for (const [label] of expected) await page.getByLabel(label, { exact: true }).fill('');
  await page.getByLabel('UF').selectOption({ label: 'Selecione' });
  await save.click();
  await expect(page.getByText('Dados da igreja atualizados.').last()).toBeVisible();
});
