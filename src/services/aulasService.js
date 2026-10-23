import api, { extrairErro, getUserId } from './api';
import {
  DIAS_SEMANA_OPCOES,
  calcularHorarioFimPadrao,
  dataLocal,
  diaSemanaIndice,
  formatarRecorrenciaTurma,
  normalizarDiasSemana,
} from '../utils/dataAula.js';
import { normalizarHorario } from '../utils/agendaAulas.js';
import { CAPACIDADE_MAXIMA_AULA } from '../constants/agenda.js';

function converterDiaSemana(diaSemana, diasSemanaArr) {
  if (typeof diaSemana === 'string' && diaSemana.trim()) return diaSemana.trim();
  const lista = normalizarDiasSemana(diasSemanaArr ?? (diaSemana != null ? [diaSemana] : []));
  if (lista.length > 0) {
    const item = DIAS_SEMANA_OPCOES.find((d) => d.valor === lista[0]);
    if (item) return item.nome;
  }
  return 'segunda-feira';
}

function parseAlunoAgenda(al) {
  if (!al || typeof al !== 'object') return null;
  const alunoId = al.aluno_id ?? al.alunoId ?? al.id;
  const nome = al.nome || al.aluno_nome || (alunoId ? `Aluno #${alunoId}` : 'Aluno');
  const tipoRecorrencia = (al.tipo_recorrencia || al.tipoRecorrencia || 'semanal').toString().toLowerCase();
  const diasSemana = normalizarDiasSemana(al.dias_semana ?? al.diasSemana);
  return {
    ...al,
    id: Number(alunoId) || al.id,
    matriculaId: al.id ?? al.matricula_id ?? null,
    turmaId: Number(al.turma_id ?? al.turmaId) || null,
    aluno_id: Number(alunoId) || null,
    alunoId: Number(alunoId) || null,
    nome,
    aluno_nome: nome,
    tipoRecorrencia,
    diasSemana,
    diasSemanaNomes: Array.isArray(al.dias_semana_nomes) ? al.dias_semana_nomes : [],
    dataInicio: al.data_inicio ? String(al.data_inicio).slice(0, 10) : null,
    dataFim: al.data_fim ? String(al.data_fim).slice(0, 10) : null,
  };
}

export function parseAula(json) {
  if (!json || typeof json !== 'object') return null;
  const horarioInicioRaw = json.horario_inicio ?? json.horarioInicio ?? '';
  const horarioFimRaw = json.horario_fim ?? json.horarioFim ?? '';
  const horarioInicio = normalizarHorario(horarioInicioRaw) || horarioInicioRaw.toString();
  const horarioFim = normalizarHorario(horarioFimRaw) || horarioFimRaw.toString() || calcularHorarioFimPadrao(horarioInicio);

  const tipoRecorrencia = (json.tipo_recorrencia || json.tipoRecorrencia || 'semanal').toString().toLowerCase();
  const diasSemana = normalizarDiasSemana(json.dias_semana ?? json.diasSemana);
  const diasSemanaNomes = Array.isArray(json.dias_semana_nomes) ? json.dias_semana_nomes : [];
  const diaMes = json.dia_mes ?? json.diaMes ?? null;
  const dataInicio = (json.data_inicio || json.dataInicio || json.data || json.data_aula || '')
    ? String(json.data_inicio || json.dataInicio || json.data || json.data_aula).slice(0, 10)
    : null;
  const dataFim = (json.data_fim || json.dataFim || '')
    ? String(json.data_fim || json.dataFim).slice(0, 10)
    : null;
  const dataOcorrencia = (json.data || json.data_aula || dataInicio || '')
    ? String(json.data || json.data_aula || dataInicio).slice(0, 10)
    : null;

  const alunos = Array.isArray(json.alunos) ? json.alunos.map(parseAlunoAgenda).filter(Boolean) : [];
  const alunoIds = Array.isArray(json.alunoIds)
    ? json.alunoIds.map(String)
    : alunos.map((al) => String(al.aluno_id ?? al.id)).filter(Boolean);

  const capacidadeMaxima = Number(json.capacidade_maxima ?? json.capacidadeMaxima) || CAPACIDADE_MAXIMA_AULA;
  const vagasOcupadas = json.vagas_ocupadas !== undefined && json.vagas_ocupadas !== null
    ? Number(json.vagas_ocupadas)
    : (Array.isArray(json.alunos) ? alunos.length : null);
  const vagasDisponiveis = json.vagas_disponiveis !== undefined && json.vagas_disponiveis !== null
    ? Number(json.vagas_disponiveis)
    : (vagasOcupadas !== null ? Math.max(0, capacidadeMaxima - vagasOcupadas) : null);

  const frequenciaFormatada = formatarRecorrenciaTurma({
    tipoRecorrencia,
    diasSemana,
    diaMes,
    frequencia: json.frequencia || json.frequencias,
  });

  return {
    id: json.id?.toString() || '',
    nome: json.nome || '',
    data: dataOcorrencia,
    dataAula: dataOcorrencia,
    dataInicio,
    dataFim,
    tipoRecorrencia,
    diasSemana,
    diasSemanaNomes,
    diaMes: diaMes !== null && diaMes !== '' ? Number(diaMes) : null,
    capacidadeMaxima,
    vagasOcupadas,
    vagasDisponiveis,
    lotada: json.lotada !== undefined ? Boolean(json.lotada) : (vagasOcupadas !== null ? vagasOcupadas >= capacidadeMaxima : false),
    ativo: json.ativo !== false && json.ativo !== 0,
    usuarioId: (json.usuario_id ?? json.usuarioId)?.toString() || '',
    professorId: (json.professorId ?? json.usuario_id ?? json.usuarioId)?.toString() || '',
    professorNome: json.professorNome || json.professor_nome || '',
    horarioInicio,
    horarioFim,
    frequencia: frequenciaFormatada,
    alunos,
    alunoIds,
    alunosNomes: alunos.map((a) => a.nome).filter(Boolean),
    status: json.status ?? 1,
    diaSemana: converterDiaSemana(json.dia_semana_data || json.dia_semana || json.diaSemana, diasSemana),
    createdBy: json.created_by ?? null,
    updatedBy: json.updated_by ?? null,
    createdAt: json.created_at || null,
    updatedAt: json.updated_at || null,
  };
}

export const parseTurma = parseAula;

function montarPayloadTurma(turma) {
  const tipoRecorrencia = (turma.tipoRecorrencia || turma.tipo_recorrencia || 'semanal').toString().toLowerCase();
  const dataInicioRaw = turma.dataInicio || turma.data_inicio || turma.data || turma.data_aula || '';
  const dataInicio = String(dataInicioRaw).slice(0, 10);
  if (!dataLocal(dataInicio)) {
    throw new Error('Selecione uma data de início válida para a turma.');
  }

  const dataFimRaw = turma.dataFim ?? turma.data_fim ?? null;
  const dataFim = dataFimRaw ? String(dataFimRaw).slice(0, 10) : null;

  let diasSemana = normalizarDiasSemana(turma.diasSemana ?? turma.dias_semana);
  if (tipoRecorrencia === 'semanal' && diasSemana.length === 0) {
    const idx = diaSemanaIndice(dataInicio);
    if (idx !== null) diasSemana = [idx];
  }

  const horarioInicio = (turma.horarioInicio || turma.horario_inicio || '').toString().trim();
  if (!horarioInicio) {
    throw new Error('Informe o horário de início da turma.');
  }
  const horarioFimBruto = (turma.horarioFim || turma.horario_fim || '').toString().trim();
  const horarioFim = horarioFimBruto || calcularHorarioFimPadrao(horarioInicio);

  let usuarioId = turma.usuarioId ?? turma.usuario_id;
  if (!usuarioId) {
    const userId = getUserId();
    if (userId) usuarioId = userId;
  }

  const payload = {
    nome: (turma.nome || '').toString().trim(),
    usuario_id: usuarioId ? Number(usuarioId) : null,
    horario_inicio: horarioInicio,
    tipo_recorrencia: tipoRecorrencia,
    dias_semana: tipoRecorrencia === 'semanal' ? diasSemana : [],
    dia_mes: tipoRecorrencia === 'mensal'
      ? (Number(turma.diaMes ?? turma.dia_mes) || (dataLocal(dataInicio)?.getDate() ?? 1))
      : null,
    data_inicio: dataInicio,
    data_fim: tipoRecorrencia === 'pontual' ? (dataFim || dataInicio) : dataFim,
    capacidade_maxima: Number(turma.capacidadeMaxima ?? turma.capacidade_maxima) || CAPACIDADE_MAXIMA_AULA,
    ativo: turma.ativo !== false && turma.ativo !== 0,
  };

  if (horarioFim) {
    payload.horario_fim = horarioFim;
  }

  return payload;
}

export async function listar(apenasAtivas = true) {
  const params = apenasAtivas ? { ativo: true } : {};
  const response = await api.get('/turmas', { params });
  const data = response.data;
  const lista = Array.isArray(data) ? data : (data?.turmas || data?.dados || []);
  if (!Array.isArray(lista)) return [];
  return lista.map(parseAula).filter(Boolean);
}

export async function listarAgendaPorData(dataISO) {
  const response = await api.get('/turmas/agenda', { params: { data: dataISO } });
  const data = response.data;
  const bruta = Array.isArray(data?.turmas)
    ? data.turmas
    : Array.isArray(data?.dados)
      ? data.dados
      : Array.isArray(data)
        ? data
        : [];
  const turmas = bruta.map(parseAula).filter(Boolean);
  return {
    data: data?.data || dataISO,
    totalTurmas: Number(data?.total_turmas ?? turmas.length),
    turmas,
  };
}

export async function buscarPorId(id) {
  try {
    const response = await api.get(`/turmas/${id}`);
    const raw = response.data?.dados || response.data;
    return parseAula(raw);
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw new Error(extrairErro(error, 'Erro ao buscar turma'), { cause: error });
  }
}

export async function criar(turma) {
  try {
    const payload = montarPayloadTurma(turma);
    const response = await api.post('/turmas', payload);
    const dados = response.data?.dados || response.data || {};
    return parseAula({
      ...turma,
      ...payload,
      ...dados,
      id: dados.id ?? response.data?.id ?? turma.id,
    });
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao criar turma'), { cause: error });
  }
}

export async function atualizar(turma) {
  try {
    const id = parseInt(turma.id, 10);
    const payload = montarPayloadTurma(turma);
    const response = await api.put(`/turmas/${id}`, payload);
    const dados = response.data?.dados || response.data || {};
    return parseAula({
      ...turma,
      ...payload,
      ...dados,
      id,
    });
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao atualizar turma'), { cause: error });
  }
}

export async function remover(id) {
  try {
    await api.delete(`/turmas/${id}`);
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao remover turma'), { cause: error });
  }
}
