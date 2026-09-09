import { test, expect } from '@playwright/test';
import { mockApp } from './fixtures';

test('consultor disponível nas telas internas e ausente em frequência e autenticação', async ({ page }) => {
  await mockApp(page);
  for (const route of ['/dashboard', '/alunos', '/alunos/1', '/aulas', '/aulas/1', '/historico', '/perfil', '/professores']) {
    await page.goto(route);
    await expect(page.getByRole('button', { name: 'Abrir consultor de Pilates' })).toHaveCount(1);
  }
  for (const route of ['/frequencia', '/frequencia/1', '/login', '/cadastro', '/recuperar-senha']) {
    await page.goto(route);
    await expect(page.locator('h1, .auth-layout__titulo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir consultor de Pilates' })).toHaveCount(0);
  }
});

test('rascunho acompanha a navegação sem enviar dados', async ({ page }) => {
  await mockApp(page);
  const writes = [];
  page.on('request', request => { if (request.method() === 'POST') writes.push(request.url()); });
  await page.goto('/dashboard');
  const open = page.getByRole('button', { name: 'Abrir consultor de Pilates' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Consultor Fluirê' });
  const field = dialog.getByRole('textbox', { name: 'Sua mensagem para o consultor' });
  await expect(dialog.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
  await field.fill('Minha pergunta sobre Pilates');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.locator('.side-menu--permanente').getByRole('link', { name: 'Aulas', exact: true }).click();
  await page.getByRole('button', { name: 'Abrir consultor de Pilates' }).click();
  await expect(field).toHaveValue('Minha pergunta sobre Pilates');
  await expect(dialog.getByRole('log')).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('os dois botões flutuantes não se sobrepõem e o cadastro continua acessível', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/alunos');
  await expect(page.locator('.card-aluno')).toBeVisible();
  const add = page.getByRole('button', { name: 'Novo aluno', exact: true });
  const chat = page.getByRole('button', { name: 'Abrir consultor de Pilates' });
  const addRect = await add.boundingBox();
  const chatRect = await chat.boundingBox();
  const navRect = await page.locator('.bottom-nav').boundingBox();
  expect(addRect.y + addRect.height).toBeLessThan(chatRect.y);
  expect(chatRect.y + chatRect.height).toBeLessThan(navRect.y);
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Novo Aluno' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Consultor Fluirê' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await chat.click();
  await expect(page.getByRole('dialog', { name: 'Consultor Fluirê' })).toBeVisible();
});

for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900], [844, 390], [390, 360]]) {
  test(`modal do consultor em ${width}×${height}: rolagem, compositor e foco`, async ({ page }) => {
    await mockApp(page);
    await page.setViewportSize({ width, height });
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Abrir consultor de Pilates' }).click();
    const dialog = page.getByRole('dialog', { name: 'Consultor Fluirê' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Fechar consultor' })).toBeFocused();
    const field = dialog.getByRole('textbox');
    await field.fill('Uma pergunta longa '.repeat(80));
    await expect(field).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Fechar consultor' })).toBeFocused();
    const composer = await page.locator('.consultor-compositor').boundingBox();
    expect(composer.y).toBeGreaterThanOrEqual(0);
    expect(composer.y + composer.height).toBeLessThanOrEqual(height);
    expect(composer.x).toBeGreaterThanOrEqual(0);
    expect(composer.x + composer.width).toBeLessThanOrEqual(width);
    const dimensions = await dialog.evaluate(el => ({
      client: el.clientWidth, scroll: el.scrollWidth,
      children: [...el.children].map(child => ({ className: child.className, client: child.clientWidth, scroll: child.scrollWidth })),
    }));
    expect(dimensions.scroll, JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.client);
    await page.screenshot({ path: `artifacts/consultor_visual/consultor_${width}x${height}.png`, animations: 'disabled' });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert');
  });
}

test('capturas do consultor e do botão no dashboard', async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/dashboard');
  await expect(page.locator('.dash-cards')).toBeVisible();
  await page.screenshot({ path: 'artifacts/consultor_visual/dashboard.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Abrir consultor de Pilates' }).click();
  await page.screenshot({ path: 'artifacts/consultor_visual/desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'artifacts/consultor_visual/mobile.png', animations: 'disabled' });
});

test('modal visual não gera mensagens automáticas nem envia perguntas', async ({ page }) => {
  await mockApp(page);
  await page.clock.install();
  const writes = [];
  page.on('request', request => { if (request.method() === 'POST') writes.push(request.url()); });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Abrir consultor de Pilates' }).click();
  const dialog = page.getByRole('dialog', { name: 'Consultor Fluirê' });
  const field = dialog.getByRole('textbox');
  await field.fill('   ');
  await expect(dialog.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
  await field.fill('Quero conhecer o Pilates');
  await expect(dialog.getByRole('button', { name: 'Enviar mensagem' })).toBeDisabled();
  await field.press('Enter');
  await dialog.locator('form').dispatchEvent('submit');
  await page.clock.fastForward(2000);
  await expect(field).toHaveValue('Quero conhecer o Pilates\n');
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await expect(dialog.getByRole('log')).toHaveCount(0);
  await expect(dialog.getByRole('button')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Abrir consultor de Pilates' }).click();
  await expect(field).toHaveValue('Quero conhecer o Pilates\n');
  await expect(dialog.getByRole('log')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'Consultor de Pilates' })).toBeVisible();
  expect(writes).toEqual([]);
});
