import api, { extrairErro } from './api';

async function executar(requisicao, mensagemErro) {
  try {
    const response = await requisicao();
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, mensagemErro), { cause: error });
  }
}

export async function buscarResumo(inicio) {
  const params = inicio ? { inicio } : {};
  return executar(
    () => api.get('/financeiro/resumo', { params }),
    'Erro ao carregar o resumo financeiro',
  );
}

export async function listarMensalidades({ inicio, meses = 4, alunoId, status } = {}) {
  const params = { meses };

  if (inicio) params.inicio = inicio;
  if (alunoId != null) params.aluno_id = alunoId;
  if (status) params.status = status;

  return executar(
    () => api.get('/financeiro/mensalidades', { params }),
    'Erro ao carregar as mensalidades',
  );
}

export async function excluirMensalidade(id) {
  return executar(
    () => api.delete(`/financeiro/mensalidades/${id}`),
    'Erro ao cancelar/excluir a mensalidade',
  );
}

export async function registrarPagamento(alunoId, payload) {
  return executar(
    () => api.post(`/financeiro/alunos/${alunoId}/pagamentos`, payload),
    'Erro ao registrar o pagamento',
  );
}

export async function listarLancamentos({ inicio, fim, tipo } = {}) {
  const params = {};

  if (inicio) params.inicio = inicio;
  if (fim) params.fim = fim;
  if (tipo) params.tipo = tipo;

  return executar(
    () => api.get('/financeiro/lancamentos', { params }),
    'Erro ao carregar os lançamentos',
  );
}

export async function criarLancamento(payload) {
  return executar(
    () => api.post('/financeiro/lancamentos', payload),
    'Erro ao criar o lançamento',
  );
}

export async function realizarLancamento(id, payload) {
  return executar(
    () => api.patch(`/financeiro/lancamentos/${id}/realizar`, payload),
    'Erro ao realizar o lançamento',
  );
}

export async function atualizarLancamento(id, payload) {
  return executar(
    () => api.put(`/financeiro/lancamentos/${id}`, payload),
    'Erro ao atualizar o lançamento',
  );
}

export async function excluirLancamento(id) {
  return executar(
    () => api.delete(`/financeiro/lancamentos/${id}`),
    'Erro ao excluir o lançamento',
  );
}

export async function listarPlanos() {
  return executar(
    () => api.get('/financeiro/planos'),
    'Erro ao carregar os planos',
  );
}

export async function criarPlano(payload) {
  return executar(
    () => api.post('/financeiro/planos', payload),
    'Erro ao criar o plano',
  );
}

export async function buscarPlano(id) {
  return executar(
    () => api.get(`/financeiro/planos/${id}`),
    'Erro ao carregar o plano',
  );
}

export async function atualizarPlano(id, payload) {
  return executar(
    () => api.put(`/financeiro/planos/${id}`, payload),
    'Erro ao atualizar o plano',
  );
}

export async function desativarPlano(id) {
  return executar(
    () => api.delete(`/financeiro/planos/${id}`),
    'Erro ao desativar o plano',
  );
}

export async function vincularPlano(alunoId, payload) {
  return executar(
    () => api.post(`/financeiro/alunos/${alunoId}/plano`, payload),
    'Erro ao vincular o plano ao aluno',
  );
}

export async function listarVinculos(alunoId) {
  return executar(
    () => api.get(`/financeiro/alunos/${alunoId}/planos`),
    'Erro ao carregar os planos do aluno',
  );
}

export async function trocarPlanoAluno(alunoId, vinculoId, payload) {
  return executar(
    () => api.put(`/financeiro/alunos/${alunoId}/planos/${vinculoId}`, payload),
    'Erro ao alterar o plano do aluno',
  );
}

export async function cancelarVinculo(alunoId, vinculoId, aPartir) {
  return executar(
    () => api.delete(`/financeiro/alunos/${alunoId}/planos/${vinculoId}`, {
      params: { a_partir: aPartir },
    }),
    'Erro ao cancelar o plano do aluno',
  );
}
