import api, { extrairErro, getCacheado } from './api';
import { formatarRecorrenciaTurma, normalizarDiasSemana } from '../utils/dataAula.js';

function extrairLista(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.dados)) return data.dados;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.alunos)) return data.alunos;
    if (Array.isArray(data.turmas)) return data.turmas;
  }
  return [];
}

function normalizarMatriculaAluno(item, turmaIdFallback = null) {
  if (!item || typeof item !== 'object') return null;
  const turmaId = parseInt(item.turma_id ?? item.turmaId ?? item.aula_id ?? turmaIdFallback, 10) || 0;
  const alunoId = parseInt(item.aluno_id ?? item.alunoId ?? item.id, 10) || 0;
  const matriculaId = item.matricula_id ?? (item.aluno_id != null ? item.id : null);
  const tipoRecorrencia = (item.tipo_recorrencia || item.tipoRecorrencia || 'semanal').toString().toLowerCase();
  const diasSemana = normalizarDiasSemana(item.dias_semana ?? item.diasSemana);
  const diasSemanaNomes = Array.isArray(item.dias_semana_nomes) ? item.dias_semana_nomes : [];
  const diaMes = item.dia_mes ?? item.diaMes ?? null;
  const dataInicio = (item.data_inicio || item.dataInicio) ? String(item.data_inicio || item.dataInicio).slice(0, 10) : null;
  const dataFim = (item.data_fim || item.dataFim) ? String(item.data_fim || item.dataFim).slice(0, 10) : null;
  const nome = item.nome || item.aluno_nome || '';

  return {
    ...item,
    id: item.id?.toString() || null,
    matriculaId: matriculaId != null ? String(matriculaId) : null,
    turmaId,
    aulaId: turmaId,
    aluno_id: alunoId,
    alunoId,
    nome,
    aluno_nome: nome,
    tipoRecorrencia,
    diasSemana,
    diasSemanaNomes,
    diaMes: diaMes !== null && diaMes !== '' ? Number(diaMes) : null,
    dataInicio,
    dataFim,
    ativo: item.ativo !== false && item.ativo !== 0,
    frequencia: formatarRecorrenciaTurma({ tipoRecorrencia, diasSemana, diaMes }),
  };
}

export async function listar() {
  const response = await getCacheado('/turmas-aluno');
  const list = extrairLista(response.data);
  return list.map((item) => normalizarMatriculaAluno(item)).filter(Boolean);
}

export async function associar(turmaId, alunoId, opcoes = {}) {
  try {
    const tipoRecorrencia = (opcoes.tipoRecorrencia || opcoes.tipo_recorrencia || 'semanal').toString().toLowerCase();
    const payload = {
      turma_id: Number(turmaId),
      aluno_id: Number(alunoId),
      tipo_recorrencia: tipoRecorrencia,
    };

    const dias = opcoes.diasSemana ?? opcoes.dias_semana;
    if (Array.isArray(dias)) {
      payload.dias_semana = normalizarDiasSemana(dias);
    }
    if (opcoes.diaMes ?? opcoes.dia_mes) {
      payload.dia_mes = Number(opcoes.diaMes ?? opcoes.dia_mes);
    }
    const dataInicio = opcoes.dataInicio || opcoes.data_inicio;
    if (dataInicio) {
      payload.data_inicio = String(dataInicio).slice(0, 10);
    }
    const dataFim = opcoes.dataFim || opcoes.data_fim;
    if (dataFim) {
      payload.data_fim = String(dataFim).slice(0, 10);
    } else if ((tipoRecorrencia === 'reposicao' || tipoRecorrencia === 'avulsa' || tipoRecorrencia === 'pontual') && payload.data_inicio) {
      payload.data_fim = payload.data_inicio;
    }

    const response = await api.post('/turmas-aluno', payload);
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao matricular aluno na turma'), { cause: error });
  }
}

export async function atualizarMatricula(matriculaId, opcoes = {}) {
  try {
    const payload = {};
    if (opcoes.tipoRecorrencia || opcoes.tipo_recorrencia) {
      payload.tipo_recorrencia = (opcoes.tipoRecorrencia || opcoes.tipo_recorrencia).toString().toLowerCase();
    }
    if (Array.isArray(opcoes.diasSemana ?? opcoes.dias_semana)) {
      payload.dias_semana = normalizarDiasSemana(opcoes.diasSemana ?? opcoes.dias_semana);
    }
    if (opcoes.diaMes !== undefined || opcoes.dia_mes !== undefined) {
      payload.dia_mes = opcoes.diaMes ?? opcoes.dia_mes;
    }
    if (opcoes.dataInicio !== undefined || opcoes.data_inicio !== undefined) {
      const di = opcoes.dataInicio ?? opcoes.data_inicio;
      payload.data_inicio = di ? String(di).slice(0, 10) : null;
    }
    if (opcoes.dataFim !== undefined || opcoes.data_fim !== undefined) {
      const df = opcoes.dataFim ?? opcoes.data_fim;
      payload.data_fim = df ? String(df).slice(0, 10) : null;
    }
    if (opcoes.ativo !== undefined) {
      payload.ativo = Boolean(opcoes.ativo);
    }
    const response = await api.put(`/turmas-aluno/${matriculaId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao atualizar matrícula do aluno'), { cause: error });
  }
}

export async function remover(turmaId, alunoId, matriculaId = null) {
  try {
    if (matriculaId) {
      await api.delete(`/turmas-aluno/${matriculaId}`);
      return;
    }
    await api.delete('/turmas-aluno', {
      data: { turma_id: Number(turmaId), aluno_id: Number(alunoId) },
    });
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao remover matrícula da turma'), { cause: error });
  }
}

export async function obterAlunosDeUmaAula(turmaId) {
  const response = await api.get(`/turmas/${turmaId}/alunos`);
  const list = extrairLista(response.data);
  return list.map((item) => normalizarMatriculaAluno(item, turmaId)).filter(Boolean);
}

export const obterAlunosDaTurma = obterAlunosDeUmaAula;

export async function obterAulasDeUmAluno(alunoId) {
  const response = await api.get(`/alunos/${alunoId}/turmas`);
  const list = extrairLista(response.data);
  return list
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const tId = item.turma_id ?? item.turmaId ?? item.aula_id ?? item.id;
      const tipoRecorrencia = (item.tipo_recorrencia || item.tipoRecorrencia || 'semanal').toString().toLowerCase();
      const diasSemana = normalizarDiasSemana(item.dias_semana ?? item.diasSemana);
      const diaMes = item.dia_mes ?? item.diaMes ?? null;
      return {
        ...item,
        id: tId,
        turma_id: tId,
        aula_id: tId,
        nome: item.turma_nome || item.nome || '',
        horario_inicio: item.horario_inicio || item.horarioInicio || '',
        horario_fim: item.horario_fim || item.horarioFim || '',
        tipo_recorrencia: tipoRecorrencia,
        tipoRecorrencia,
        dias_semana: diasSemana,
        diasSemana,
        frequencia: formatarRecorrenciaTurma({ tipoRecorrencia, diasSemana, diaMes }),
      };
    });
}

export const obterTurmasDeUmAluno = obterAulasDeUmAluno;
