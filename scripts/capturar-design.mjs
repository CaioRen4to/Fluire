import process from 'node:process';
import { chromium, expect } from '@playwright/test';
import { mockApp, aluno, aula, usuario } from '../tests/fixtures.js';

// Evidência visual do app real com dados simulados, sem acessar a API.
const etapa = process.argv[2];
if (!['antes', 'depois'].includes(etapa)) throw new Error('Informe antes ou depois.');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await context.newPage();
  await mockApp(page);
  const pessoas = ['Ana Carolina Rodrigues', 'Bruno Almeida', 'Camila Santos', 'Daniel Ferreira', 'Elisa Costa', 'Fernanda Ribeiro'].map((nome, i) => ({ ...aluno, id: i + 1, nome, email: `contato${i + 1}@example.test`, ativo: i !== 4 }));
  const turmas = ['Pilates — Turma da manhã', 'Pilates — Mobilidade', 'Pilates — Turma da tarde'].map((nome, i) => ({ ...aula, id: i + 1, nome, horario_inicio: ['08:00', '10:00', '15:00'][i], horario_fim: ['09:00', '11:00', '16:00'][i] }));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['5173', '5174'].includes(url.port)) return route.fallback();
    const listas = { '/alunos': pessoas, '/aulas': turmas, '/usuarios': [usuario], '/aula-alunos': pessoas.map((p, i) => ({ id: p.id, aluno_id: p.id, aula_id: (i % 3) + 1 })) };
    return route.request().method() === 'GET' && listas[url.pathname] ? route.fulfill({ json: listas[url.pathname] }) : route.fallback();
  });
  const telas = ['dashboard', 'alunos', 'aulas', 'alunos/1', 'aulas/1', 'frequencia/1', 'historico', 'professores', 'perfil'];
  for (const [dispositivo, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const rota of telas) {
      await page.goto(`http://127.0.0.1:5173/${rota}`);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.getByText(/^Carregando/)).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.fonts.check('16px Inter') && document.fonts.check('24px "Material Icons"') && [...document.fonts].some(font => font.family === 'Material Icons' && font.status === 'loaded'))).toBe(true);
      await page.screenshot({ path: `artifacts/refinamento_${etapa}_validado/${rota.replace('/', '_')}_${dispositivo}.png`, fullPage: true, animations: 'disabled' });
    }
    await page.goto('http://127.0.0.1:5173/alunos');
    await expect(page.locator('.card-aluno')).toHaveCount(pessoas.length);
    await page.getByRole('button', { name: 'Novo aluno', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.screenshot({ path: `artifacts/refinamento_${etapa}_validado/modal_aluno_${dispositivo}.png`, animations: 'disabled' });
  }
  await context.close();
} finally {
  await browser.close();
}
