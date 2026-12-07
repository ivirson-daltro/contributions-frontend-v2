import { expect, test } from '@playwright/test';
import { loginAs, tenantPath } from './support';

/**
 * Navegação no celular: barra superior com menu, igreja e notificações; menu lateral que abre por cima
 * com todos os itens (e a conta). Sem barra inferior.
 */
test.describe('celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('menu lateral', async ({ page }) => {
    await loginAs(page, 'TENANT_ADMIN');
    const menu = page.getByRole('dialog', { name: 'Menu' });
    const sideNav = page.getByRole('navigation', { name: 'Navegação da igreja' });
    const toggle = page.getByRole('button', { name: 'Abrir menu' });

    // fechado: itens fora da tela e fora do foco; barra superior com menu e igreja
    await expect(sideNav).toBeHidden();
    await expect(toggle).toBeVisible();
    await expect(page.locator('.topbar-church')).toContainText('Igreja A');
    await expect(page.getByRole('navigation', { name: 'Navegação rápida' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/mobile-nav-fechado.png' });

    // abre pelo botão de menu: todos os itens, a conta e o tema
    await toggle.click();
    await expect(menu).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fechar menu' })).toBeFocused();
    for (const name of ['Visão geral', 'Membros', 'Contribuições', 'Despesas', 'Contas a pagar', 'Fechamento mensal', 'Configurações', 'Meu perfil', 'Segurança da conta']) {
      await expect(menu.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await expect(menu.getByRole('button', { name: 'Sair' })).toBeVisible();
    await page.screenshot({ path: 'test-results/mobile-nav-aberto.png' });

    // escolher um item navega e fecha
    await menu.getByRole('link', { name: 'Despesas' }).click();
    await expect(page).toHaveURL(new RegExp(`${tenantPath('expenses')}$`));
    await expect(menu).toBeHidden();

    // fecha com Esc (o foco volta ao botão de menu)
    await toggle.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();

    // clicar fora fecha
    await toggle.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(370, 400);
    await expect(menu).toBeHidden();

    // botão fechar
    await toggle.click();
    await page.getByRole('button', { name: 'Fechar menu' }).click();
    await expect(menu).toBeHidden();
  });
});

test('computador: barra lateral fixa, sem botão de menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await loginAs(page, 'TENANT_ADMIN');
  await expect(page.getByRole('navigation', { name: 'Navegação da igreja' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeHidden();
  await expect(page.locator('.drawer-account')).toBeHidden();
});
