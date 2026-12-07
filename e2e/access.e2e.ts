import { expect, test, type Page } from '@playwright/test';
import { fixture, login, loginAs, tenantPath, type Role } from './support';

/**
 * Menus e telas por perfil (matriz padrão, §5.2) e isolamento entre igrejas pela URL.
 * A igreja A está na matriz padrão; a igreja B tem o ajuste "Secretário vê contribuições" (§5.3).
 */

const MAIN = [
  'Visão geral', 'Membros', 'Contribuições', 'Despesas', 'Contas a pagar',
  'Fechamento mensal', 'Atas e documentos', 'Escala do mês', 'Escola Bíblica',
] as const;
const ADMIN = ['Usuários e convites', 'Acesso dos perfis', 'Auditoria', 'Configurações'] as const;
type MenuItem = (typeof MAIN)[number] | (typeof ADMIN)[number];

const FINANCE: MenuItem[] = ['Contribuições', 'Despesas', 'Contas a pagar', 'Fechamento mensal'];

const MENUS: Record<Role, MenuItem[]> = {
  TENANT_ADMIN: [...MAIN, ...ADMIN],
  TREASURER: ['Visão geral', 'Membros', ...FINANCE, 'Atas e documentos', 'Escala do mês'],
  SECRETARY: ['Visão geral', 'Membros', 'Atas e documentos', 'Escala do mês', 'Escola Bíblica'],
  FISCAL: ['Visão geral', 'Membros', ...FINANCE, 'Atas e documentos', 'Escala do mês', 'Auditoria'],
  PRESIDENT: ['Visão geral', 'Membros', ...FINANCE, 'Atas e documentos', 'Escala do mês', 'Escola Bíblica', 'Auditoria'],
  RELIGIOUS_EDUCATION: ['Escala do mês'],
  EBD_SUPERINTENDENT: ['Escola Bíblica'],
  EBD_TEACHER: ['Escola Bíblica'],
};

/** Caminho de cada item do menu e o título da tela */
const PAGES: Record<MenuItem, { path: string; heading: RegExp }> = {
  'Visão geral': { path: '', heading: /Visão geral/ },
  Membros: { path: 'members', heading: /^Membros$/ },
  'Contribuições': { path: 'contributions', heading: /^Contribuições$/ },
  Despesas: { path: 'expenses', heading: /^Despesas$/ },
  'Contas a pagar': { path: 'payables', heading: /^Contas a pagar$/ },
  'Fechamento mensal': { path: 'closing', heading: /Fechamento|saldo de abertura/ },
  'Atas e documentos': { path: 'documents', heading: /^Atas e documentos$/ },
  'Escala do mês': { path: 'schedule', heading: /^Escala do mês$/ },
  'Escola Bíblica': { path: 'ebd', heading: /Escola Bíblica Dominical/ },
  'Usuários e convites': { path: 'users', heading: /Usuários e convites/ },
  'Acesso dos perfis': { path: 'access', heading: /^Acesso dos perfis$/ },
  Auditoria: { path: 'audit', heading: /^Auditoria$/ },
  'Configurações': { path: 'settings', heading: /^Configurações$/ },
};

const ALL_ITEMS = [...MAIN, ...ADMIN] as MenuItem[];
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navegação da igreja' });

async function expectDenied(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Acesso não disponível' })).toBeVisible();
}

for (const role of Object.keys(MENUS) as Role[]) {
  test(`menu e telas do perfil ${role}`, async ({ page }) => {
    await loginAs(page, role);
    const allowed = MENUS[role];
    const menu = nav(page);
    await expect(menu.getByRole('link', { name: allowed[0] })).toBeVisible();
    for (const item of ALL_ITEMS) {
      const link = menu.getByRole('link', { name: item, exact: true });
      if (allowed.includes(item)) await expect(link, `${role} deve ver ${item}`).toBeVisible();
      else await expect(link, `${role} não deve ver ${item}`).toHaveCount(0);
    }

    // Cada tela permitida abre; as demais mostram "Acesso não disponível" mesmo digitando a URL
    for (const item of ALL_ITEMS) {
      const target = PAGES[item];
      await page.goto(tenantPath(target.path));
      if (allowed.includes(item)) {
        await expect(page.getByRole('heading', { level: 1, name: target.heading }), `${role} abre ${item}`).toBeVisible();
      } else {
        await expectDenied(page);
      }
    }
  });
}

test('perfil financeiro só lê: Fiscal não vê botões de cadastro', async ({ page }) => {
  await loginAs(page, 'FISCAL');
  await page.goto(tenantPath('contributions'));
  await expect(page.getByRole('heading', { level: 1, name: 'Contribuições' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Maria A/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova contribuição' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Excluir contribuição/ })).toHaveCount(0);
  await page.goto(tenantPath('expenses'));
  await expect(page.getByRole('heading', { level: 1, name: 'Despesas' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Nova despesa/ })).toHaveCount(0);
});

test('acesso por igreja: na igreja B o Secretário vê contribuições, sem cadastrar', async ({ page }) => {
  await loginAs(page, 'SECRETARY', 'B');
  await expect(nav(page).getByRole('link', { name: 'Contribuições', exact: true })).toBeVisible();
  await page.goto(tenantPath('contributions', 'B'));
  await expect(page.getByRole('cell', { name: /Maria B/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova contribuição' })).toHaveCount(0);
  await expect(nav(page).getByRole('link', { name: 'Despesas', exact: true })).toHaveCount(0);
});

test('a URL de outra igreja é negada e não mostra dados dela', async ({ page }) => {
  const data = fixture();
  await loginAs(page, 'TENANT_ADMIN', 'A');
  for (const path of ['', 'contributions', 'members', 'settings', `documents/minutes/${data.seed.B['minuteId']}`]) {
    await page.goto(tenantPath(path, 'B'));
    await expectDenied(page);
    await expect(page.getByText(/Maria B|Assembleia B|Despesa B/)).toHaveCount(0);
  }
  // Registro da igreja B aberto dentro da igreja A: a API responde 404 e a tela não mostra o conteúdo
  await page.goto(tenantPath(`documents/minutes/${data.seed.B['minuteId']}`, 'A'));
  await expect(page.getByText('Assembleia B')).toHaveCount(0);
  await page.goto(tenantPath(`ebd/students/${data.seed.B['studentId']}`, 'A'));
  await expect(page.getByText('Maria B')).toHaveCount(0);
});

test('usuário de duas igrejas escolhe a igreja e troca de igreja', async ({ page }) => {
  const data = fixture();
  await login(page, data.multiChurchUser);
  await expect(page).toHaveURL(/\/select-church/);
  await page.getByRole('radio', { name: new RegExp(data.tenants.A.name) }).check();
  await page.getByRole('button', { name: 'Selecionar igreja' }).click();
  await expect(page).toHaveURL(new RegExp(`/tenant/${data.tenants.A.slug}`));
  await page.goto(tenantPath('contributions', 'A'));
  await expect(page.getByRole('cell', { name: /Maria A/ }).first()).toBeVisible();
  await expect(page.getByText('Maria B')).toHaveCount(0);

  await page.goto('/select-church');
  await page.getByRole('radio', { name: new RegExp(data.tenants.B.name) }).check();
  await page.getByRole('button', { name: 'Selecionar igreja' }).click();
  await expect(page).toHaveURL(new RegExp(`/tenant/${data.tenants.B.slug}`));
  await page.goto(tenantPath('contributions', 'B'));
  await expect(page.getByRole('cell', { name: /Maria B/ }).first()).toBeVisible();
  await expect(page.getByText('Maria A')).toHaveCount(0);
});
