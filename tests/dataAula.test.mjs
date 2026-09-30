import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aulaNaData,
  aulasNaData,
  camposDataAula,
  contagemAulasNaSemana,
  dataLocal,
  formatarDataAula,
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
