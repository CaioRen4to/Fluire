import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aulaNaData,
  aulasNaData,
  calcularHorarioFimPadrao,
  camposDataAula,
  contagemAulasNaSemana,
  dataLocal,
  diaSemanaIndice,
  formatarDataAula,
  formatarDiasSemana,
  formatarRecorrenciaTurma,
  normalizarDiasSemana,
  turmaOcorreNaData,
  vinculoAtivoNaData,
} from '../src/utils/dataAula.js';

test('aula de 17/09 aparece somente nessa data, nunca nas outras quintas', () => {
  const aula = { data_aula: '2026-09-17', diaSemana: 'quinta-feira' };
  assert.equal(aulaNaData(aula, '2026-09-17'), true);
  for (const data of ['2026-09-03', '2026-09-07', '2026-09-10', '2026-09-24']) {
    assert.equal(aulaNaData(aula, data), false);
  }
  assert.equal(aulaNaData({ diaSemana: 'quinta-feira' }, '2026-09-17'), false);
});

test('a data escolhida determina o dia da semana enviado, mesmo com valor antigo divergente', () => {
  assert.deepEqual(camposDataAula({ data: '2026-09-04', diaSemana: 'segunda-feira' }), {
    data: '2026-09-04', data_aula: '2026-09-04', dia_semana: 'sexta-feira',
  });
});

test('preserva data recebida da API na edição, inclusive domingo e virada do ano', () => {
  assert.equal(camposDataAula({ dataAula: '2026-09-06' }).dia_semana, 'domingo');
  assert.equal(camposDataAula({ data_aula: '2027-01-01' }).dia_semana, 'sexta-feira');
});

test('não apaga a data nem permite salvar apenas um dia da semana', () => {
  for (const data of ['', null, '2026-02-30', '2026-13-01', 'invalida']) {
    assert.throws(() => camposDataAula({ data, diaSemana: 'segunda-feira' }), /data válida/);
  }
});

test('mantém a data civil sem conversão UTC e valida anos bissextos', () => {
  const data = dataLocal('2026-09-04');
  assert.equal(data.getDate(), 4);
  assert.equal(data.getMonth(), 8);
  assert.equal(formatarDataAula({ data: '2026-09-04' }), '04/09/2026');
  assert.ok(dataLocal('2028-02-29'));
  assert.equal(dataLocal('2026-02-29'), null);
  assert.equal(formatarDataAula({}), 'Data não informada');
});

test('dashboard e professores consideram a data exata, não apenas o dia da semana', () => {
  const aulas = [
    { id: 1, data_aula: '2026-09-24', diaSemana: 'quinta-feira' },
    { id: 2, data_aula: '2026-10-01', diaSemana: 'quinta-feira' },
  ];

  assert.deepEqual(aulasNaData(aulas, '2026-10-01').map((aula) => aula.id), [2]);
});

test('gráfico semanal ignora aulas de outras semanas', () => {
  const aulas = [
    { data_aula: '2026-09-28' },
    { data_aula: '2026-10-01' },
    { data_aula: '2026-10-05' },
    { diaSemana: 'quinta-feira' },
  ];

  assert.deepEqual(
    contagemAulasNaSemana(aulas, '2026-10-01'),
    [1, 0, 0, 1, 0, 0, 0],
  );
});

test('turmas recorrentes (semanal, diaria, mensal, pontual) ocorrem nas datas corretas', () => {
  const turmaSemanal = {
    id: 10,
    tipo_recorrencia: 'semanal',
    dias_semana: [0, 2, 4], // Seg, Qua, Sex
    data_inicio: '2026-04-01',
    data_fim: '2026-04-30',
  };

  // 2026-04-13 é Segunda (0), 2026-04-14 é Terça (1), 2026-04-15 é Quarta (2)
  assert.equal(diaSemanaIndice('2026-04-13'), 0);
  assert.equal(turmaOcorreNaData(turmaSemanal, '2026-04-13'), true);
  assert.equal(turmaOcorreNaData(turmaSemanal, '2026-04-14'), false);
  assert.equal(turmaOcorreNaData(turmaSemanal, '2026-04-15'), true);
  assert.equal(turmaOcorreNaData(turmaSemanal, '2026-03-30'), false); // Antes de data_inicio
  assert.equal(turmaOcorreNaData(turmaSemanal, '2026-05-04'), false); // Após data_fim

  const turmaDiaria = {
    id: 11,
    tipo_recorrencia: 'diaria',
    data_inicio: '2026-04-01',
    data_fim: '2026-04-17',
  };
  assert.equal(turmaOcorreNaData(turmaDiaria, '2026-04-16'), true);
  assert.equal(turmaOcorreNaData(turmaDiaria, '2026-04-17'), true);
  assert.equal(turmaOcorreNaData(turmaDiaria, '2026-04-18'), false); // Após data_fim

  const turmaMensal = {
    id: 12,
    tipo_recorrencia: 'mensal',
    data_inicio: '2026-04-15',
  };
  assert.equal(turmaOcorreNaData(turmaMensal, '2026-05-15'), true);
  assert.equal(turmaOcorreNaData(turmaMensal, '2026-05-16'), false);

  const turmaPontual = {
    id: 13,
    tipo_recorrencia: 'pontual',
    data_inicio: '2026-04-20',
  };
  assert.equal(turmaOcorreNaData(turmaPontual, '2026-04-20'), true);
  assert.equal(turmaOcorreNaData(turmaPontual, '2026-04-27'), false);
});

test('vinculoAtivoNaData respeita subconjunto de dias_semana do aluno e reposição/avulsa', () => {
  const vinculoSegQui = {
    aluno_id: 5,
    tipo_recorrencia: 'semanal',
    dias_semana: [0, 3], // Seg e Qui
    data_inicio: '2026-04-01',
  };
  assert.equal(vinculoAtivoNaData(vinculoSegQui, '2026-04-13'), true); // Seg
  assert.equal(vinculoAtivoNaData(vinculoSegQui, '2026-04-15'), false); // Qua
  assert.equal(vinculoAtivoNaData(vinculoSegQui, '2026-04-16'), true); // Qui

  const vinculoReposicao = {
    aluno_id: 8,
    tipo_recorrencia: 'reposicao',
    data_inicio: '2026-04-20',
    data_fim: '2026-04-20',
  };
  assert.equal(vinculoAtivoNaData(vinculoReposicao, '2026-04-20'), true);
  assert.equal(vinculoAtivoNaData(vinculoReposicao, '2026-04-27'), false);
});

test('calcula horário fim padrão (+1h) e formata recorrência da turma', () => {
  assert.equal(calcularHorarioFimPadrao('09:00'), '10:00');
  assert.equal(calcularHorarioFimPadrao('23:30'), '00:30');
  assert.equal(calcularHorarioFimPadrao('invalido'), '');

  assert.deepEqual(normalizarDiasSemana('[2, 0, 2, 4]'), [0, 2, 4]);
  assert.equal(formatarDiasSemana([0, 2, 4]), 'Seg, Qua, Sex');
  assert.equal(
    formatarRecorrenciaTurma({ tipo_recorrencia: 'semanal', dias_semana: [0, 3] }),
    'Semanal · Seg, Qui',
  );
});
