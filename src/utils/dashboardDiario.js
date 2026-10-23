import { aulasNaData, vinculoAtivoNaData } from './dataAula.js';
import { valorEmCentavos } from './situacaoFinanceira.js';

export function relogioDoEstudio(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora).map(({ type, value }) => [type, value]));
  return { hoje: `${partes.year}-${partes.month}-${partes.day}`, hora: `${partes.hour}:${partes.minute}` };
}

export function dataCivil(valor) {
  const texto = String(valor || '');
  if (/^\d{4}-\d{2}(-\d{2})?($|T)/.test(texto)) return texto.slice(0, 10);
  const data = new Date(texto);
  return Number.isNaN(data.getTime()) ? '' : data.toISOString().slice(0, 10);
}

const presente = (f) => f.presente === true || f.presente === 1;
const marcado = (f) => presente(f) || f.presente === false || f.presente === 0;
const horario = (valor) => /^([01]\d|2[0-3]):[0-5]\d/.test(valor || '') ? valor.slice(0, 5) : '';

export function montarAgenda({ aulas, vinculos, frequencias, professores }, hoje, hora) {
  if (!Array.isArray(aulas)) return null;
  return aulasNaData(aulas, hoje).map((aula) => {
    const ids = Array.isArray(vinculos) ? new Set(vinculos
      .filter((v) => String(v.turmaId ?? v.aulaId) === String(aula.id) && vinculoAtivoNaData(v, hoje))
      .map((v) => String(v.alunoId))) : null;
    const registros = Array.isArray(frequencias) ? new Map(frequencias
      .filter((f) => String(f.turmaId ?? f.aulaId) === String(aula.id) && dataCivil(f.dataPresenca) === hoje && marcado(f))
      .map((f) => [String(f.alunoId), f])) : null;
    const inicio = horario(aula.horarioInicio);
    const fim = horario(aula.horarioFim);
    const status = !inicio || !fim ? 'sem-horario' : hora < inicio ? 'agendada' : hora < fim ? 'andamento' : 'encerrada';
    const pendentes = ids && registros ? [...ids].filter((id) => !registros.has(id)).length : null;
    return {
      ...aula, inicio, fim, status, alunoIds: ids ? [...ids] : null, pendentes,
      professor: professores?.find((p) => String(p.id) === String(aula.usuarioId))?.nome || aula.professorNome || 'Professor não informado',
      chamadaPendente: (status === 'andamento' || status === 'encerrada') && pendentes > 0,
    };
  }).sort((a, b) => (a.inicio || '99').localeCompare(b.inicio || '99'));
}

export function frequenciaDaSemana(frequencias, alunos, hoje) {
  if (!Array.isArray(frequencias)) return null;
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() - (data.getUTCDay() + 6) % 7);
  const inicio = data.toISOString().slice(0, 10);
  const registros = [...new Map(frequencias
    .filter((f) => dataCivil(f.dataPresenca) >= inicio && dataCivil(f.dataPresenca) <= hoje && marcado(f))
    .map((f) => [`${f.turmaId ?? f.aulaId}:${f.alunoId}:${dataCivil(f.dataPresenca)}`, f])).values()];
  const presencas = registros.filter(presente).length;
  const porAluno = new Map();
  for (const registro of registros) {
    const id = String(registro.alunoId);
    const item = porAluno.get(id) || { total: 0, presencas: 0 };
    item.total += 1;
    item.presencas += presente(registro) ? 1 : 0;
    porAluno.set(id, item);
  }
  const atencao = Array.isArray(alunos) ? alunos.flatMap((aluno) => {
    const metricas = porAluno.get(String(aluno.id));
    if (!metricas || metricas.total < 2 || metricas.presencas / metricas.total > 0.5) return [];
    return [{ ...aluno, faltas: metricas.total - metricas.presencas, total: metricas.total }];
  }).sort((a, b) => b.faltas - a.faltas) : null;
  return { inicio, presencas, faltas: registros.length - presencas, total: registros.length,
    percentual: registros.length ? Math.round(presencas / registros.length * 100) : null, atencao };
}

export function vencidasDoMes(mensalidades, hoje) {
  if (!Array.isArray(mensalidades)) return null;
  const vencidas = mensalidades.filter((m) => dataCivil(m.competencia).slice(0, 7) === hoje.slice(0, 7)
    && dataCivil(m.vencimento) && dataCivil(m.vencimento) < hoje
    && m.status_pagamento !== 'pago' && valorEmCentavos(m.saldo) > 0);
  return { alunos: new Set(vencidas.map((m) => String(m.aluno_id))).size,
    saldo: vencidas.reduce((soma, m) => soma + valorEmCentavos(m.saldo), 0) };
}
