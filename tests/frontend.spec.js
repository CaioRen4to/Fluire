import { test, expect } from '@playwright/test';
import { mockApp } from './fixtures';

test('cadastro tem uma ação, envia pelo rodapé e preserva dados após falha', async ({ page }) => {
  await mockApp(page, { empty: true });
  await page.goto('/alunos');
  await expect(page.getByRole('button', { name: 'Novo aluno', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome', { exact: true }).fill('Aluno de teste');
  await dialog.getByLabel('E-mail', { exact: true }).fill('teste@example.test');
  let requests = 0;
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/alunos', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    requests++;
    await pending;
    await route.fulfill({ status: 503, json: { erro: 'Falha simulada. Tente novamente.' } });
  });
  await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  expect(requests).toBe(1);
  release();
  await expect(dialog.getByRole('alert')).toContainText('Falha simulada');
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('Aluno de teste');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Novo aluno', exact: true })).toBeFocused();
});

test('cadastro de aula tem apenas uma ação no estado vazio', async ({ page }) => {
  await mockApp(page, { empty: true });
  await page.goto('/aulas');
  await expect(page.getByRole('button', { name: 'Nova aula', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Nova aula', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Nome da aula').fill('Aula teste');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
});

test('detalhes mantêm seção ativa e menu fecha ao redimensionar', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, section] of [['/alunos/1', 'Alunos'], ['/aulas/1', 'Aulas']]) {
    await page.goto(path);
    const nav = page.locator('.bottom-nav');
    await expect(nav.getByRole('link', { name: section, exact: true })).toHaveClass(/--active/);
  }
  await page.getByRole('button', { name: 'Abrir menu' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.side-menu--permanente a[href="/aulas"]')).toHaveClass(/--active/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
});

const routes = ['/login', '/cadastro', '/recuperar-senha', '/validar-codigo', '/dashboard', '/alunos', '/aulas', '/alunos/1', '/aulas/1', '/frequencia/1', '/historico', '/professores', '/perfil'];
for (const width of [320, 375, 390, 599, 600, 601, 768, 899, 900, 901, 1440]) {
  test(`telas sem cortes em ${width}px com textos longos`, async ({ page }) => {
    await mockApp(page, { long: true });
    await page.setViewportSize({ width, height: 844 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      if (route === '/validar-codigo') {
        await page.evaluate(() => history.replaceState({ usr: { email: 'teste@example.test' } }, '', '/validar-codigo'));
        await page.reload({ waitUntil: 'domcontentloaded' });
      }
      await expect(page.locator('#root')).not.toBeEmpty();
      await expect(page.locator('.estado-carregando')).toHaveCount(0);
      await expect(page.locator('.estado-erro')).toHaveCount(0);
      await page.waitForTimeout(450);
      const overflow = await page.evaluate(() => [...document.querySelectorAll('main *, .auth-layout *')].filter(el => {
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        // O seletor de dias é uma faixa horizontal intencional.
        if (el.closest('.aulas-dias')) return false;
        return rect.right > innerWidth + 1 || rect.left < -1;
      }).map(el => el.className));
      expect(overflow, route).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test('modal em paisagem mantém rodapé, foco e rolagem acessíveis', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/aulas/1');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: 'Salvar', exact: true });
  const rect = await save.boundingBox();
  expect(rect.y + rect.height).toBeLessThanOrEqual(390);
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Fechar janela' })).toBeFocused();
  await dialog.getByLabel('Nome da aula').fill('Aula editada');
  await save.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
});
