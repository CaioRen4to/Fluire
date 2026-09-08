import process from 'node:process';
import { test, expect } from '@playwright/test';
import { mockApp } from './fixtures';

test('capturas para comparação visual', async ({ page }) => {
  test.skip(!process.env.CAPTURE_VISUAL, 'Capturas opcionais; ver README.');
  await mockApp(page, { empty: true });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [port, label] of [[5174, 'antes'], [5173, 'depois']]) {
    await page.goto(`http://127.0.0.1:${port}/alunos`);
    await expect(page.getByText('Nenhum aluno cadastrado')).toBeVisible();
    await page.screenshot({ path: `artifacts/alunos_${label}.png`, fullPage: true, animations: 'disabled' });
  }
  await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
  await page.screenshot({ path: 'artifacts/modal_aluno_depois.png', animations: 'disabled' });
  await page.keyboard.press('Escape');
  for (const [port, label] of [[5174, 'antes'], [5173, 'depois']]) {
    await page.goto(`http://127.0.0.1:${port}/aulas/1`);
    await expect(page.getByText('Pilates — Turma da manhã')).toBeVisible();
    await page.screenshot({ path: `artifacts/detalhe_aula_${label}.png`, fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/dashboard`);
    await expect(page.getByText('Total de Alunos')).toBeVisible();
    await page.screenshot({ path: `artifacts/dashboard_${label}.png`, fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 390, height: 844 });
  }
});
