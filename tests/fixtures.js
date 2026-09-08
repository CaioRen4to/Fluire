export const usuario = { id: 1, nome: 'Mariana Oliveira', email: 'mariana@example.test', tipo_usuario: 1 };
export const aluno = { id: 1, nome: 'Ana Carolina Rodrigues', email: 'ana@example.test', telefone: '11999999999', ativo: true, presencas: 10, faltas: 2, created_at: '2026-09-07T10:00:00', created_by: 1 };
const dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const aula = { id: 1, nome: 'Pilates — Turma da manhã', usuario_id: 1, dia_semana: dias[new Date().getDay()], horario_inicio: '08:00', horario_fim: '09:00', frequencia: 'Semanal' };

export async function mockApp(page, { empty = false, long = false, authenticated = true } = {}) {
  const pessoa = long ? { ...aluno, nome: 'AnaCarolina'.repeat(12), email: 'emailmuitolongo'.repeat(12) + '@example.test' } : aluno;
  const turma = long ? { ...aula, nome: 'Aulamuitolonga'.repeat(12) } : aula;
  const user = long ? { ...usuario, nome: 'ProfessorResponsavel'.repeat(10), email: pessoa.email } : usuario;
  if (authenticated) await page.addInitScript((user) => {
    localStorage.setItem('api_token', 'teste-sem-acesso-real');
    localStorage.setItem('api_user_id', '1');
    localStorage.setItem('api_usuario', JSON.stringify(user));
  }, user);
  // Somente o Vite e as fontes podem sair da página. Nenhum endpoint real é acessado.
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (['5173', '5174'].includes(url.port)) return route.continue();
    if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.continue();
    const data = {
      '/alunos': empty ? [] : [pessoa], '/alunos/1': pessoa,
      '/aulas': empty ? [] : [turma], '/aulas/1': turma,
      '/usuarios': empty ? [] : [user],
      '/aula-alunos': empty ? [] : [{ id: 1, aula_id: 1, aluno_id: 1 }],
      '/aulas/1/alunos': empty ? [] : [pessoa], '/alunos/1/aulas': empty ? [] : [turma],
      '/frequencias': [], '/frequencias/aula/1': [],
    };
    if (request.method() !== 'GET') return route.fulfill({ status: 503, json: { erro: 'Falha simulada. Tente novamente.' } });
    return route.fulfill({ json: data[url.pathname] ?? [] });
  });
}
