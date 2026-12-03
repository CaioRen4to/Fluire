import api, { extrairErro, getCacheado } from './api.js';

async function executar(requisicao, mensagemErro) {
  try {
    const response = await requisicao();
    return response.data;
  } catch (error) {
    const falha = new Error(extrairErro(error, mensagemErro), { cause: error });
    // `codigo` é o identificador estável da API; a tela escolhe a mensagem por ele.
    falha.codigo = error?.response?.data?.codigo;
    falha.status = error?.response?.status;
    throw falha;
  }
}

export async function buscarResumo(inicio) {
  const params = inicio ? { inicio } : {};
  return executar(
    () => getCacheado('/financeiro/resumo', { params }),
    'Erro ao carregar o resumo financeiro',
  );
}

export async function listarMensalidades({ inicio, meses = 4, alunoId, status, incluirAtrasados = false } = {}) {
  const params = { meses };

  if (inicio) params.inicio = inicio;
  if (alunoId != null) params.aluno_id = alunoId;
  if (status) params.status = status;
  if (incluirAtrasados) params.incluir_atrasados = true;

  return executar(
    () => getCacheado('/financeiro/mensalidades', { params }),
    'Erro ao carregar as mensalidades',
  );
}

export async function excluirMensalidade(id) {
  return executar(
    () => api.delete(`/financeiro/mensalidades/${id}`),
    'Erro ao cancelar/excluir a mensalidade',
  );
}

// Resposta com `replay: true` quando o servidor reconheceu um reenvio da mesma chave.
async function enviarComChave(url, payload, idempotencyKey, mensagemErro) {
  return executar(
    async () => {
      const response = await api.post(
        url,
        payload,
        idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
      );
      const replay = response.status === 200 || String(response.headers?.['idempotent-replayed']) === 'true';
      return { data: { ...response.data, replay } };
    },
    mensagemErro,
  );
}

export async function registrarPagamento(alunoId, payload, { idempotencyKey } = {}) {
  return enviarComChave(`/financeiro/alunos/${alunoId}/pagamentos`, payload, idempotencyKey, 'Erro ao registrar o pagamento');
}

export async function listarMensalidadesAbertasAluno(alunoId) {
  return executar(
    () => api.get(`/financeiro/alunos/${alunoId}/mensalidades/abertas`),
    'Erro ao carregar as mensalidades em aberto do aluno',
  );
}

export async function listarAlertasPlanos(dias = 30) {
  return executar(
    () => getCacheado('/financeiro/planos/alertas', { params: { dias } }),
    'Erro ao carregar os alertas de planos',
  );
}

/** Sem `pagamento` no corpo, só renova; com ele, renova e quita (`quitar`: "primeira" | "todas"). */
export async function renovarPlanoAluno(alunoId, vinculoId, payload = {}, { idempotencyKey } = {}) {
  return enviarComChave(`/financeiro/alunos/${alunoId}/planos/${vinculoId}/renovar`, payload, idempotencyKey, 'Erro ao renovar o plano');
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
    () => getCacheado('/financeiro/planos'),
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
