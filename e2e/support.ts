import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Role =
  | 'TENANT_ADMIN' | 'TREASURER' | 'SECRETARY' | 'FISCAL' | 'PRESIDENT' | 'RELIGIOUS_EDUCATION' | 'EBD_SUPERINTENDENT' | 'EBD_TEACHER';

interface Fixture {
  password: string;
  apiUrl: string;
  tenants: Record<'A' | 'B', { id: string; slug: string; name: string; users: Record<Role, string> }>;
  multiChurchUser: string;
  platformAdmin: string;
  mfaSetupUser: string;
  readOnlyUser: string;
  totpCode: string;
  seed: Record<'A' | 'B', Record<string, string | number>>;
}

/** Dados gravados por backend/test/e2e-server.cjs ao subir */
export function fixture(): Fixture {
  return JSON.parse(readFileSync(join(__dirname, '.fixture.json'), 'utf8')) as Fixture;
}

export async function login(page: Page, email: string, password = fixture().password): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /^Entrar/ }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** Entra como um perfil da igreja A e espera a primeira tela da igreja */
export async function loginAs(page: Page, role: Role, tenant: 'A' | 'B' = 'A'): Promise<void> {
  await login(page, fixture().tenants[tenant].users[role]);
  await expect(page).toHaveURL(new RegExp(`/tenant/${fixture().tenants[tenant].slug}`));
}

export function tenantPath(path = '', tenant: 'A' | 'B' = 'A'): string {
  return `/tenant/${fixture().tenants[tenant].slug}${path ? `/${path}` : ''}`;
}
