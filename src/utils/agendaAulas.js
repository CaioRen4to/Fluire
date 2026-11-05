import { CAPACIDADE_MAXIMA_AULA, PERIODOS_AGENDA } from '../constants/agenda.js';
import { aulaNaData, dataLocal } from './dataAula.js';

const doisDigitos = (numero) => String(numero).padStart(2, '0');

// Os horários da grade são fixos e gerados uma única vez. A `chave` identifica o
// horário na tela e NUNCA é enviada ao backend como ID de aula.
export const HORARIOS_AGENDA = Object.freeze(PERIODOS_AGENDA.flatMap((periodo) => {
  const horarios = [];
  for (let hora = periodo.inicio; hora < periodo.fim; hora += 1) {
    const inicio = `${doisDigitos(hora)}:00`;
    horarios.push(Object.freeze({ chave: inicio, inicio, fim: `${doisDigitos(hora + 1)}:00`, periodo: periodo.id }));
  }
  return horarios;
}));

/** Converte "9:00", "09:00" ou "09:00:00" (formato do Flask) para "09:00". */
export function normalizarHorario(valor) {
  const partes = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(valor ?? '').trim());
  if (!partes) return '';
  const hora = Number(partes[1]);
  const minuto = Number(partes[2]);
  if (hora > 23 || minuto > 59) return '';
  return `${doisDigitos(hora)}:${partes[2]}`;
}

/** Horário da grade que corresponde exatamente ao início e fim da aula, ou null. */
export function horarioDaAula(aula) {
  const inicio = normalizarHorario(aula?.horarioInicio ?? aula?.horario_inicio);
  const fim = normalizarHorario(aula?.horarioFim ?? aula?.horario_fim);
  return HORARIOS_AGENDA.find((horario) => horario.inicio === inicio && horario.fim === fim) || null;
}

export function idAulaValido(id) {
  if (id === null || id === undefined || id === '') return null;
  const numero = Number(id);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export function isoDeData(data) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return '';
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

/**
 * Distribui as aulas/turmas persistidas da data nos 12 horários fixos.
 * Aceita argumentos em qualquer ordem (aulas, data) ou (data, aulas),
 * e a data pode ser string ISO ('YYYY-MM-DD') ou objeto Date.
 * Retorna os horários preenchidos, aulas fora da grade e métricas consolidadas.
 */
export function montarAgendaDoDia(argA, argB, capacidade = CAPACIDADE_MAXIMA_AULA) {
  let aulas = [];
  let dataRef = null;

  if (Array.isArray(argA)) {
    aulas = argA;
    dataRef = argB;
  } else if (Array.isArray(argB)) {
    aulas = argB;
    dataRef = argA;
  }

  const iso = dataRef instanceof Date ? isoDeData(dataRef) : String(dataRef ?? '').trim();
  const doDia = Array.isArray(aulas) && dataLocal(iso)
    ? aulas.filter((aula) => aulaNaData(aula, iso))
    : [];

  const porHorario = new Map(HORARIOS_AGENDA.map((horario) => [horario.chave, []]));
  const outras = [];

  for (const aula of doDia) {
    const horario = horarioDaAula(aula);
    if (horario && idAulaValido(aula.id)) {
      porHorario.get(horario.chave).push(aula);
    } else {
      outras.push(aula);
    }
  }

  const inicio = (aula) => normalizarHorario(aula?.horarioInicio ?? aula?.horario_inicio);
  const horarios = HORARIOS_AGENDA.map((horario) => ({
    ...horario,
    ocorrencias: porHorario.get(horario.chave) || [],
  }));

  const totalTurmas = doDia.length;
  const totalAlunosMatriculados = doDia.reduce((acc, aula) => {
    const contagem = Number.isInteger(aula?.vagasOcupadas)
      ? aula.vagasOcupadas
      : Array.isArray(aula.alunoIds)
        ? aula.alunoIds.length
        : Array.isArray(aula.alunos)
          ? aula.alunos.length
          : 0;
    return acc + contagem;
  }, 0);

  return {
    horarios,
    outras: outras.sort((a, b) => inicio(a).localeCompare(inicio(b))),
    totalTurmas,
    totalAlunosMatriculados,
    capacidade,
  };
}

/** Mapa turmaId/aulaId → Set(alunoId) a partir de GET /turmas-aluno. */
export function matriculasPorAula(associacoes) {
  const mapa = new Map();
  for (const item of Array.isArray(associacoes) ? associacoes : []) {
    const aulaId = idAulaValido(item?.turmaId ?? item?.turma_id ?? item?.aulaId ?? item?.aula_id);
    const alunoId = idAulaValido(item?.alunoId ?? item?.aluno_id);
    if (!aulaId || !alunoId) continue;
    if (!mapa.has(String(aulaId))) mapa.set(String(aulaId), new Set());
    mapa.get(String(aulaId)).add(String(alunoId));
  }
  return mapa;
}

/** Resumo de ocupação. `total` nulo significa contagem indisponível (nunca vira 0). */
export function resumoCapacidade(total, capacidade = CAPACIDADE_MAXIMA_AULA) {
  if (!Number.isInteger(total) || total < 0) {
    return { total: null, capacidade, vagas: null, lotada: false, texto: `—/${capacidade}` };
  }
  return {
    total,
    capacidade,
    vagas: Math.max(0, capacidade - total),
    lotada: total >= capacidade,
    texto: `${total}/${capacidade}`,
  };
}

/** ID do aluno em um item de GET /turmas/:id/alunos (o campo `id` pode ser o da matrícula). */
export function idAlunoDaMatricula(registro) {
  const id = idAulaValido(registro?.aluno_id ?? registro?.alunoId);
  return id ? String(id) : null;
}

export function validarMatricula({ alunoId, matriculados, capacidade = CAPACIDADE_MAXIMA_AULA }) {
  const id = idAulaValido(alunoId);
  if (!id) return { permitido: false, motivo: 'Selecione um aluno válido.' };
  const ids = new Set((Array.isArray(matriculados) ? matriculados : []).map(String));
  if (ids.has(String(id))) return { permitido: false, motivo: 'Este aluno já está matriculado nesta aula.' };
  if (ids.size >= capacidade) return { permitido: false, motivo: `Aula lotada: o limite é de ${capacidade} alunos.` };
  return { permitido: true, motivo: '' };
}

export function validarFormularioTurma({
  nome,
  horarioInicio,
  usuarioId,
  tipoRecorrencia,
  diasSemana = [],
  alunosSelecionados = [],
  capacidadeMaxima = CAPACIDADE_MAXIMA_AULA,
}) {
  if (!String(nome || '').trim()) return 'Informe o nome da turma.';
  if (!String(horarioInicio || '').trim()) return 'Informe o horário de início.';
  if (!String(usuarioId || '').trim()) return 'Selecione o professor responsável.';
  if (tipoRecorrencia === 'semanal' && diasSemana.length === 0) {
    return 'Selecione pelo menos um dia da semana para a turma.';
  }
  if (alunosSelecionados.length > capacidadeMaxima) {
    return `Capacidade máxima excedida: limite de ${capacidadeMaxima} alunos por horário.`;
  }
  return '';
}

/** Aluno excluído no sistema fica com `ativo = false` (exclusão lógica do backend). */
export function alunoAtivo(aluno) {
  return Boolean(aluno) && aluno.ativo !== false && aluno.ativo !== 0;
}

const normalizarBusca = (texto) => String(texto ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

export function alunosDisponiveisParaMatricula(alunos, matriculados, busca = '') {
  const ids = new Set((Array.isArray(matriculados) ? matriculados : []).map(String));
  const termo = normalizarBusca(busca);
  return (Array.isArray(alunos) ? alunos : [])
    .filter((aluno) => alunoAtivo(aluno) && idAulaValido(aluno.id) && !ids.has(String(aluno.id)))
    .filter((aluno) => !termo || normalizarBusca(`${aluno.nome ?? ''} ${aluno.email ?? ''} ${aluno.telefone ?? ''}`).includes(termo))
    .sort((a, b) => String(a.nome ?? '').localeCompare(String(b.nome ?? ''), 'pt-BR'));
}

/** Data vinda da URL (?data=AAAA-MM-DD); inválida retorna null. */
export function dataDoParametro(valor) {
  return dataLocal(valor) ? valor : null;
}

export function rotaAgenda(iso) {
  return dataLocal(iso) ? `/aulas?data=${iso}` : '/aulas';
}

export function rotaDetalheAula(id, iso = null) {
  const valido = idAulaValido(id);
  if (!valido) return null;
  return dataLocal(iso) ? `/aulas/${valido}?data=${iso}` : `/aulas/${valido}`;
}

export function rotaFrequenciaAula(id, iso = null) {
  const valido = idAulaValido(id);
  if (!valido) return null;
  return dataLocal(iso) ? `/frequencia/${valido}?data=${iso}` : `/frequencia/${valido}`;
}

export function nomeProfessor(aula, professores, disponivel = true) {
  const id = String(aula?.usuarioId ?? '');
  const professor = (Array.isArray(professores) ? professores : []).find((usuario) => String(usuario?.id) === id);
  if (professor?.nome) return professor.nome;
  if (!disponivel) return 'Professor indisponível';
  return id ? `Professor #${id}` : 'Professor não atribuído';
}
