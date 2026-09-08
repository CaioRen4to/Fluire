import { test, expect } from '@playwright/test';
import { mockApp, aluno } from './fixtures';

test('alunos: carregamento, falha, nova tentativa, filtro e cadastro bem-sucedido', async ({ page }) => {
  await mockApp(page, { empty: true });
  let fail = true;
  let created = false;
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/alunos', async route => {
    if (route.request().isNavigationRequest()) return route.fallback();
    if (route.request().method() === 'POST') {
      created = true;
      return route.fulfill({ json: { id: 1 } });
    }
    await pending;
    return fail ? route.fulfill({ status: 503, json: { erro: 'Indisponível' } }) : route.fulfill({ json: created ? [aluno] : [] });
  });
  await page.goto('/alunos');
  await expect(page.getByText('Carregando alunos...')).toBeVisible();
  release();
  await page.getByRole('button', { name: 'Tentar novamente' }).waitFor();
  fail = false;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
  await page.getByLabel('Nome', { exact: true }).fill(aluno.nome);
  await page.getByLabel('E-mail', { exact: true }).fill(aluno.email);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.card-aluno')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Novo aluno', exact: true })).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Buscar aluno' }).fill('  Ana  ');
  await expect(page.locator('.card-aluno')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Buscar aluno' }).fill('inexistente');
  await expect(page.getByText('Nenhum resultado')).toBeVisible();
});

test('edição de aluno falha com mensagem e preserva rascunho', async ({ page }) => {
  await mockApp(page);
  await page.goto('/alunos/1');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByLabel('Nome', { exact: true }).fill('Nome atualizado');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Falha simulada');
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Nome atualizado');
});

test('perfil: confirmação acessível em tela baixa preserva erro e texto', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 320, height: 390 });
  await page.goto('/perfil');
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir conta?' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(/Para confirmar/).fill('excluir');
  await dialog.getByRole('button', { name: 'Excluir conta', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel(/Para confirmar/)).toHaveValue('excluir');
  const rect = await dialog.getByRole('button', { name: 'Cancelar' }).boundingBox();
  expect(rect.y + rect.height).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('frequência: falha de carga não aparece como lista vazia e erro de envio mantém marcações', async ({ page }) => {
  await mockApp(page);
  let fail = true;
  await page.route('**/aulas/1/alunos', route => fail ? route.fulfill({ status: 503, json: {} }) : route.fallback());
  await page.goto('/frequencia/1');
  await expect(page.getByText('Erro ao carregar dados de frequência.')).toBeVisible();
  await expect(page.getByText('Nenhum aluno nesta aula')).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await page.getByRole('button', { name: 'Presente', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar Frequência', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Erro ao salvar frequência');
  await expect(page.getByRole('button', { name: 'Presente', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('autenticação: senhas diferentes dão feedback e mostrar senha funciona por teclado', async ({ page }) => {
  await mockApp(page, { authenticated: false });
  await page.goto('/cadastro');
  await page.getByLabel('Senha', { exact: true }).fill('senha-a');
  await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-b');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('As senhas não coincidem');
  await page.getByRole('button', { name: 'Mostrar senha' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text');
  await page.goto('/validar-codigo');
  await expect(page).toHaveURL(/recuperar-senha$/);
});

test('último aluno fica acessível acima do botão flutuante e da navegação', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/alunos', route => route.request().isNavigationRequest() ? route.fallback() : route.fulfill({ json: Array.from({ length: 12 }, (_, i) => ({ ...aluno, id: i + 1, nome: `Aluno ${i + 1}` })) }));
  await page.goto('/alunos');
  const last = page.locator('.card-aluno').last();
  await last.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const lastRect = await last.boundingBox();
  const fab = await page.getByRole('button', { name: 'Novo aluno' }).boundingBox();
  expect(lastRect.y + lastRect.height).toBeLessThan(fab.y);
});
