import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta: front Angular (configuração e2e) + API real + banco descartável em memória
 * (todas as migrations) + Supabase falso. Nenhum serviço externo é usado.
 * Rodar: npm run e2e   (exige `npm run build` no backend)
 */
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4300',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node test/e2e-server.cjs',
      cwd: '../../backend',
      url: 'http://127.0.0.1:3999/health',
      timeout: 240_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      command: 'npx ng serve --configuration e2e --host 127.0.0.1 --port 4300',
      cwd: '..',
      url: 'http://127.0.0.1:4300',
      timeout: 240_000,
      reuseExistingServer: false,
    },
  ],
});
