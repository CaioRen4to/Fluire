import api, { extrairErro, getCacheado } from './api';

function extrairListaFrequencias(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.frequencias)) return data.frequencias;
    if (Array.isArray(data.dados)) return data.dados;
    if (Array.isArray(data.data)) return data.data;
  }
  return [];
}

// `alunoId` filtra no servidor; um backend sem o filtro ignora o parâmetro e a tela segue filtrando.
export async function listar({ alunoId } = {}) {
  const response = await getCacheado('/frequencias', alunoId != null ? { params: { aluno_id: alunoId } } : undefined);
  const list = extrairListaFrequencias(response.data);
  return list.filter((item) => item && typeof item === 'object').map(parseFrequencia);
}

export async function listarPorAula(turmaId, dataPresenca = null) {
  const params = dataPresenca ? { data: dataPresenca } : {};
  const response = await api.get(`/frequencias/turmas/${turmaId}`, { params });
  const list = extrairListaFrequencias(response.data);
  return list.filter((item) => item && typeof item === 'object').map(parseFrequencia);
}

export const listarPorTurma = listarPorAula;

export async function registrar({ turmaId, aulaId, alunoId, presente, dataPresenca }) {
  const idTurma = Number(turmaId ?? aulaId);
  try {
    const response = await api.post('/frequencias', {
      turma_id: idTurma,
      aluno_id: Number(alunoId),
      presente,
      data_presenca: dataPresenca,
    });
    const data = response.data?.dados || response.data;
    if (data && (data.turma_id || data.aula_id || data.id)) {
      return parseFrequencia({
        ...data,
        turma_id: data.turma_id ?? idTurma,
        aluno_id: data.aluno_id ?? alunoId,
        presente: data.presente ?? presente,
        data_presenca: data.data_presenca ?? dataPresenca,
      });
    }
    return { turmaId: idTurma, aulaId: idTurma, alunoId, presente, dataPresenca };
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao registrar frequência'), { cause: error });
  }
}

function parseFrequencia(json) {
  // presente vem como boolean do PostgreSQL (true/false), converte para 1/0
  const presente = json.presente === true || json.presente === 1 || json.presente === '1' ? 1 : 0;
  const idTurma = parseInt(json.turma_id ?? json.aula_id, 10) || 0;
  const dataRaw = (json.data_presenca || json.dataPresenca || '').toString();
  return {
    id: json.id?.toString() || null,
    turmaId: idTurma,
    aulaId: idTurma,
    alunoId: parseInt(json.aluno_id, 10) || 0,
    presente,
    dataPresenca: dataRaw ? dataRaw.slice(0, 10) : '',
  };
}
