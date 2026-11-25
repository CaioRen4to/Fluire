import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPACIDADE_MAXIMA_AULA, PERIODOS_AGENDA } from '../src/constants/agenda.js';
import {
  HORARIOS_AGENDA,
  alunoAtivo,
  alunosDisponiveisParaMatricula,
  horarioDaAula,
  idAlunoDaMatricula,
  idAulaValido,
  montarAgendaDoDia,
  normalizarHorario,
  resumoCapacidade,
  rotaAgenda,
  rotaDetalheAula,
  rotaFrequenciaAula,
  validarFormularioTurma,
  validarMatricula,
} from '../src/utils/agendaAulas.js';

test('grade fixa possui exatamente 12 horários de uma hora, das 09:00 às 21:00', () => {
  assert.equal(HORARIOS_AGENDA.length, 12);

  const esperados = [
    { inicio: '09:00', fim: '10:00', periodo: 'manha' },
    { inicio: '10:00', fim: '11:00', periodo: 'manha' },
    { inicio: '11:00', fim: '12:00', periodo: 'manha' },
    { inicio: '12:00', fim: '13:00', periodo: 'tarde' },
    { inicio: '13:00', fim: '14:00', periodo: 'tarde' },
    { inicio: '14:00', fim: '15:00', periodo: 'tarde' },
    { inicio: '15:00', fim: '16:00', periodo: 'tarde' },
    { inicio: '16:00', fim: '17:00', periodo: 'tarde' },
    { inicio: '17:00', fim: '18:00', periodo: 'tarde' },
    { inicio: '18:00', fim: '19:00', periodo: 'noite' },
    { inicio: '19:00', fim: '20:00', periodo: 'noite' },
    { inicio: '20:00', fim: '21:00', periodo: 'noite' },
  ];

  for (let i = 0; i < esperados.length; i += 1) {
    assert.equal(HORARIOS_AGENDA[i].inicio, esperados[i].inicio);
    assert.equal(HORARIOS_AGENDA[i].fim, esperados[i].fim);
    assert.equal(HORARIOS_AGENDA[i].periodo, esperados[i].periodo);
  }
});

test('agrupamento visual por períodos: 3 manhã, 6 tarde e 3 noite', () => {
  assert.equal(PERIODOS_AGENDA.length, 3);
  const contagem = { manha: 0, tarde: 0, noite: 0 };
  for (const h of HORARIOS_AGENDA) {
    contagem[h.periodo] += 1;
  }
  assert.deepEqual(contagem, { manha: 3, tarde: 6, noite: 3 });
});

test('capacidade máxima é 5 por constante centralizada', () => {
  assert.equal(CAPACIDADE_MAXIMA_AULA, 5);

  const vazio = resumoCapacidade(0);
  assert.equal(vazio.vagas, 5);
  assert.equal(vazio.lotada, false);
  assert.equal(vazio.texto, '0/5');

  const parcial = resumoCapacidade(4);
  assert.equal(parcial.vagas, 1);
  assert.equal(parcial.lotada, false);
  assert.equal(parcial.texto, '4/5');

  const lotada = resumoCapacidade(5);
  assert.equal(lotada.vagas, 0);
  assert.equal(lotada.lotada, true);
  assert.equal(lotada.texto, '5/5');

  const excedente = resumoCapacidade(6);
  assert.equal(excedente.vagas, 0);
  assert.equal(excedente.lotada, true);
});

test('normaliza horários em formatos diversos enviados pelo backend', () => {
  assert.equal(normalizarHorario('9:00'), '09:00');
  assert.equal(normalizarHorario('09:00'), '09:00');
  assert.equal(normalizarHorario('09:00:00'), '09:00');
  assert.equal(normalizarHorario('20:00:00.000'), '20:00');
  assert.equal(normalizarHorario('invalido'), '');
  assert.equal(normalizarHorario(null), '');
});

test('encaixa aula nos horários fixos apenas se início e fim baterem', () => {
  const padrao = { horarioInicio: '09:00', horarioFim: '10:00' };
  assert.equal(horarioDaAula(padrao)?.chave, '09:00');

  const comSegundos = { horario_inicio: '14:00:00', horario_fim: '15:00:00' };
  assert.equal(horarioDaAula(comSegundos)?.chave, '14:00');

  const foraDaGrade = { horarioInicio: '09:30', horarioFim: '10:30' };
  assert.equal(horarioDaAula(foraDaGrade), null);
});

test('distribui aulas reais na data selecionada e separa aulas fora da grade', () => {
  const aulas = [
    { id: 10, nome: 'Turma A', data_aula: '2026-10-12', horarioInicio: '09:00', horarioFim: '10:00' },
    { id: 20, nome: 'Turma B', data_aula: '2026-10-12', horarioInicio: '14:00', horarioFim: '15:00' },
    { id: 30, nome: 'Turma Outro Dia', data_aula: '2026-10-13', horarioInicio: '09:00', horarioFim: '10:00' },
    { id: 40, nome: 'Especial 45m', data_aula: '2026-10-12', horarioInicio: '18:15', horarioFim: '19:00' },
  ];

  const agenda = montarAgendaDoDia(aulas, '2026-10-12');
  assert.equal(agenda.horarios.length, 12);

  const slot09 = agenda.horarios.find((h) => h.chave === '09:00');
  assert.equal(slot09.ocorrencias.length, 1);
  assert.equal(slot09.ocorrencias[0].id, 10);

  const slot14 = agenda.horarios.find((h) => h.chave === '14:00');
  assert.equal(slot14.ocorrencias.length, 1);
  assert.equal(slot14.ocorrencias[0].id, 20);

  const slot10 = agenda.horarios.find((h) => h.chave === '10:00');
  assert.equal(slot10.ocorrencias.length, 0);

  // A aula do dia 13 não aparece no dia 12
  const idsPresentes = agenda.horarios.flatMap((h) => h.ocorrencias.map((o) => o.id));
  assert.ok(!idsPresentes.includes(30));

  // Aula fora da grade fica em `outras`
  assert.equal(agenda.outras.length, 1);
  assert.equal(agenda.outras[0].id, 40);
});

test('previne matrícula duplicada do mesmo aluno na aula', () => {
  const validacao = validarMatricula({
    alunoId: 5,
    matriculados: [1, 2, '5'],
    capacidade: 7,
  });
  assert.equal(validacao.permitido, false);
  assert.match(validacao.motivo, /já está matriculado/);
});

test('previne matrícula quando a turma atingiu a capacidade máxima de 7', () => {
  const validacao = validarMatricula({
    alunoId: 99,
    matriculados: [1, 2, 3, 4, 5, 6, 7],
    capacidade: 7,
  });
  assert.equal(validacao.permitido, false);
  assert.match(validacao.motivo, /lotada/);

  const permitida = validarMatricula({
    alunoId: 99,
    matriculados: [1, 2, 3, 4, 5, 6],
    capacidade: 7,
  });
  assert.equal(permitida.permitido, true);
});

test('filtra apenas alunos ativos e não matriculados na busca', () => {
  const todos = [
    { id: 1, nome: 'Ana Silva', ativo: true },
    { id: 2, nome: 'Bruno Costa', ativo: true },
    { id: 3, nome: 'Carlos Excluído', ativo: false },
    { id: 4, nome: 'Débora Lima', ativo: 1 },
  ];

  assert.equal(alunoAtivo(todos[0]), true);
  assert.equal(alunoAtivo(todos[2]), false);

  const disponiveis = alunosDisponiveisParaMatricula(todos, [1]);
  const idsDisponiveis = disponiveis.map((a) => a.id);

  assert.ok(!idsDisponiveis.includes(1), 'Aluno 1 já está matriculado');
  assert.ok(!idsDisponiveis.includes(3), 'Aluno 3 está excluído (inativo)');
  assert.deepEqual(idsDisponiveis, [2, 4]);

  const busca = alunosDisponiveisParaMatricula(todos, [], 'bruno');
  assert.equal(busca.length, 1);
  assert.equal(busca[0].id, 2);
});

test('extrai identificadores de aluno e aula de forma segura', () => {
  assert.equal(idAulaValido('15'), 15);
  assert.equal(idAulaValido(15), 15);
  assert.equal(idAulaValido('0'), null);
  assert.equal(idAulaValido('09:00'), null);
  assert.equal(idAulaValido(null), null);

  assert.equal(idAlunoDaMatricula({ aluno_id: 8 }), '8');
  assert.equal(idAlunoDaMatricula({ alunoId: 9 }), '9');
  assert.equal(idAlunoDaMatricula({}), null);
});

test('gera rotas seguras apenas para datas e IDs válidos', () => {
  assert.equal(rotaAgenda('2026-10-12'), '/aulas?data=2026-10-12');
  assert.equal(rotaAgenda('invalido'), '/aulas');

  assert.equal(rotaDetalheAula(12), '/aulas/12');
  assert.equal(rotaDetalheAula('12'), '/aulas/12');
  assert.equal(rotaDetalheAula(12, '2026-10-12'), '/aulas/12?data=2026-10-12');
  assert.equal(rotaDetalheAula('09:00'), null);

  assert.equal(rotaFrequenciaAula(12), '/frequencia/12');
  assert.equal(rotaFrequenciaAula(12, '2026-10-12'), '/frequencia/12?data=2026-10-12');
  assert.equal(rotaFrequenciaAula('09:00'), null);
});

test('valida o formulário antes de tentar criar a turma', () => {
  const base = {
    nome: 'Pilates 09h',
    horarioInicio: '09:00',
    usuarioId: '2',
    tipoRecorrencia: 'semanal',
    diasSemana: [0],
    alunosSelecionados: ['1', '2'],
    capacidadeMaxima: 5,
  };

  assert.equal(validarFormularioTurma(base), '');
  assert.equal(validarFormularioTurma({ ...base, usuarioId: '' }), 'Selecione o professor responsável.');
  assert.match(
    validarFormularioTurma({ ...base, alunosSelecionados: Array.from({ length: 6 }, (_, i) => String(i + 1)) }),
    /Capacidade máxima excedida/,
  );
});

