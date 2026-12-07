import { expect, test } from '@playwright/test';
import { loginAs, tenantPath } from './support';

/**
 * Atas e documentos (F23) e Escola Bíblica (F24): busca no texto das atas, envio de arquivo,
 * leitura sem escrita, chamada feita pelo professor e EBD somente leitura para o Secretário.
 */

// PDF mínimo de uma página
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

function dayBefore(): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

test('Secretário busca no texto das atas e abre a ata encontrada', async ({ page }) => {
  await loginAs(page, 'SECRETARY');
  await page.goto(tenantPath('documents'));
  await page.getByPlaceholder(/Buscar assunto nas atas/).fill('texto da ata');
  await page.getByRole('button', { name: 'Buscar' }).click();
  const result = page.getByRole('link', { name: 'Assembleia A' }).first();
  await expect(result).toBeVisible();
  await expect(page.getByText('Assembleia B')).toHaveCount(0);
  await result.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Assembleia A' })).toBeVisible();
  await expect(page.getByText('Texto da ata da igreja A')).toBeVisible();
});

test('Secretário envia um arquivo de atas e ele aparece na lista', async ({ page }) => {
  await loginAs(page, 'SECRETARY');
  await page.goto(tenantPath('documents'));
  await page.getByRole('tab', { name: 'Arquivos' }).click();
  await page.locator('label.dropzone input[type=file]').setInputFiles({ name: 'livro-atas-e2e.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(page.getByRole('link', { name: 'livro-atas-e2e.pdf' })).toBeVisible({ timeout: 20_000 });
});

test('Tesoureiro lê as atas, mas não envia arquivos', async ({ page }) => {
  await loginAs(page, 'TREASURER');
  await page.goto(tenantPath('documents'));
  await expect(page.getByRole('link', { name: 'Assembleia A' }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Arquivos' }).click();
  await expect(page.locator('label.dropzone')).toHaveCount(0);
});

test('professor da classe registra a aula e faz a chamada', async ({ page }) => {
  await loginAs(page, 'EBD_TEACHER');
  await page.goto(tenantPath('ebd'));
  await page.getByRole('link', { name: 'Adultos A' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Adultos A' })).toBeVisible();

  const lessons = page.getByRole('region', { name: 'Aulas' });
  await lessons.getByLabel('Data', { exact: true }).fill(dayBefore());
  await lessons.getByLabel('Título').fill('Aula E2E');
  await lessons.getByRole('button', { name: 'Nova aula' }).click();
  // A aula criada abre direto
  await expect(page.getByText(/Aula E2E · Adultos A/)).toBeVisible();

  await page.getByRole('button', { name: 'Marcar como realizada' }).click();
  await page.getByRole('button', { name: /^Maria A: sem marcação/ }).click();
  await expect(page.getByRole('button', { name: /^Maria A: Presente/ })).toBeVisible();
  await page.getByRole('button', { name: 'Finalizar chamada' }).click();
  const confirm = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: /Finalizar/ }) });
  if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: /Finalizar/ }).click();
  await expect(page.getByText(/1 presentes · 0 faltas/)).toBeVisible();
});

test('Secretário vê a EBD sem cadastrar nem fazer chamada', async ({ page }) => {
  await loginAs(page, 'SECRETARY');
  await page.goto(tenantPath('ebd'));
  await expect(page.getByRole('link', { name: 'Adultos A' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova classe' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Novo visitante' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Nova criança' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Adultos A' }).click();
  await expect(page.getByRole('button', { name: 'Nova aula' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Professores' })).toHaveCount(0);
});

test('superintendente altera o cadastro de membro de um aluno, sem acesso ao cadastro geral de membros', async ({ page }) => {
  await loginAs(page, 'EBD_SUPERINTENDENT');
  await page.goto(tenantPath('ebd'));
  await page.getByRole('button', { name: 'Alunos' }).click();
  await page.getByRole('link', { name: 'Maria A' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Maria A' })).toBeVisible();
  await page.getByRole('button', { name: 'Editar aluno' }).click();
  await page.getByRole('button', { name: 'Alterar cadastro do membro' }).click();
  const member = page.getByRole('group', { name: 'Cadastro do membro' });
  await member.getByLabel('Telefone').fill('71999998888');
  await member.getByLabel('E-mail').fill('maria.a@example.test');
  await member.getByRole('button', { name: 'Salvar cadastro do membro' }).click();
  await expect(member).toBeHidden();
  // O cadastro geral de membros (onde estão os que não são alunos, como Jose A) segue fechado para a EBD (RN-24.5)
  await page.goto(tenantPath('members'));
  await expect(page.getByRole('heading', { name: 'Acesso não disponível' })).toBeVisible();
});

test('membros já são alunos; superintendente cadastra uma criança com responsável, separada dos visitantes', async ({ page }) => {
  await loginAs(page, 'EBD_SUPERINTENDENT');
  await page.goto(tenantPath('ebd'));
  await page.getByRole('button', { name: 'Alunos' }).click();
  await page.getByRole('group', { name: 'Tipo de aluno' }).getByRole('button', { name: 'Membros' }).click();
  await expect(page.getByRole('link', { name: 'Jose A' })).toBeVisible();

  await page.getByRole('button', { name: 'Nova criança' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nova criança' });
  await dialog.getByLabel('Nome', { exact: true }).first().fill('Lucas E2E');
  const birth = new Date();
  birth.setFullYear(birth.getFullYear() - 7);
  await dialog.getByLabel(/^Nascimento/).fill(birth.toISOString().slice(0, 10));
  await dialog.getByRole('group', { name: 'Responsável' }).getByLabel('Nome', { exact: true }).fill('Rita E2E');
  await dialog.getByRole('group', { name: 'Responsável' }).getByLabel('Telefone', { exact: true }).fill('71999990000');
  await dialog.getByLabel(/O responsável autorizou/).check();
  await dialog.getByRole('button', { name: 'Cadastrar criança' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lucas E2E' })).toBeVisible();
  await expect(page.getByText('Criança', { exact: true })).toBeVisible();
});

test('cards das classes ficam do mesmo tamanho e alinhados, com conteúdos diferentes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // a partir da classe real, monta três cards com nome, professores e próxima aula de tamanhos diferentes
  await page.route(/\/ebd\/classes(\?|$)/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const base = body.classes[0];
    body.classes = [
      { ...base, id: `${base.id}-1`, name: 'Crianças 3 a 5 anos - CII', nextLesson: null },
      { ...base, id: `${base.id}-2`, name: 'Adolescentes', nextLesson: null },
      { ...base, id: `${base.id}-3`, name: 'Jovens', nextLesson: { id: 'l', date: '2026-12-13', title: 'Uma aula com um título bem comprido para quebrar a linha' } },
    ];
    await route.fulfill({ response, json: body });
  });
  await loginAs(page, 'SECRETARY');
  await page.goto(tenantPath('ebd'));
  const cards = page.locator('.cards > .card');
  await expect(cards).toHaveCount(3);
  const boxes = await Promise.all([0, 1, 2].map(async (index) => (await cards.nth(index).boundingBox())!));
  for (const box of boxes.slice(1)) {
    expect(Math.round(box.y)).toBe(Math.round(boxes[0].y));
    expect(Math.round(box.height)).toBe(Math.round(boxes[0].height));
    expect(Math.abs(box.width - boxes[0].width)).toBeLessThanOrEqual(1);
  }
});
