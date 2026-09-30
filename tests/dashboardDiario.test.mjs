import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relogioDoEstudio, montarAgenda, frequenciaDaSemana, vencidasDoMes } from '../src/utils/dashboardDiario.js';

test('o dia do estúdio respeita São Paulo na virada UTC', () => {
  assert.deepEqual(relogioDoEstudio(new Date('2026-10-01T01:30:00Z')), { hoje: '2026-09-30', hora: '22:30' });
});

const dados = {
  aulas: [
    { id: 1, data: '2026-09-30', horarioInicio: '09:00:00', horarioFim: '10:00:00', usuarioId: 8 },
    { id: 2, data: '2026-09-30', horarioInicio: '11:00', horarioFim: '12:00' },
    { id: 3, data: '2026-09-29', horarioInicio: '09:00', horarioFim: '10:00' },
  ],
  vinculos: [{ aulaId: 1, alunoId: 1 }, { aulaId: 1, alunoId: 1 }, { aulaId: 1, alunoId: 2 }, { aulaId: 2, alunoId: 1 }],
  frequencias: [
    { aulaId: 1, alunoId: 1, presente: 0, dataPresenca: '2026-09-30' },
    { aulaId: 1, alunoId: 2, presente: 1, dataPresenca: '2026-09-29' },
  ],
  professores: [{ id: 8, nome: 'Marina' }],
};

test('chamada parcial considera faltas registradas e não usa registros de outro dia', () => {
  const agenda = montarAgenda(dados, '2026-09-30', '09:30');
  assert.equal(agenda.length, 2);
  assert.equal(agenda[0].professor, 'Marina');
  assert.equal(agenda[0].alunoIds.length, 2);
  assert.equal(agenda[0].pendentes, 1);
  assert.equal(agenda[0].chamadaPendente, true);
  assert.equal(agenda[1].chamadaPendente, false);
  assert.equal(agenda[1].status, 'agendada');
});

test('aula encerrada continua pendente se a chamada não terminou', () => {
  const aula = montarAgenda(dados, '2026-09-30', '10:00')[0];
  assert.equal(aula.status, 'encerrada');
  assert.equal(aula.chamadaPendente, true);
});

test('falha de consulta não vira ausência de alunos nem chamada concluída', () => {
  assert.equal(montarAgenda({ ...dados, aulas: null }, '2026-09-30', '10:00'), null);
  const aula = montarAgenda({ ...dados, vinculos: null }, '2026-09-30', '10:00')[0];
  assert.equal(aula.alunoIds, null);
  assert.equal(aula.pendentes, null);
  assert.equal(frequenciaDaSemana(null, [], '2026-09-30'), null);
  assert.equal(vencidasDoMes(null, '2026-09-30'), null);
});

test('frequência usa marcações únicas da semana, exclui futuro e exige duas chamadas para atenção', () => {
  const frequencias = [
    { aulaId: 1, alunoId: 1, presente: 0, dataPresenca: '2026-09-28' },
    { aulaId: 1, alunoId: 1, presente: 0, dataPresenca: '2026-09-28' },
    { aulaId: 2, alunoId: 1, presente: 1, dataPresenca: '2026-09-30T12:00:00' },
    { aulaId: 3, alunoId: 1, presente: 0, dataPresenca: '2026-10-01' },
    { aulaId: 4, alunoId: 1, presente: 0, dataPresenca: '2026-09-27' },
    { aulaId: 5, alunoId: 2, presente: 0, dataPresenca: '2026-09-30' },
  ];
  const resumo = frequenciaDaSemana(frequencias, [{ id: 1 }, { id: 2 }], '2026-09-30');
  assert.equal(resumo.total, 3);
  assert.equal(resumo.percentual, 33);
  assert.deepEqual(resumo.atencao.map((a) => a.id), [1]);
  assert.equal(frequenciaDaSemana([], [], '2026-09-30').percentual, null);
});

test('vencidas do mês aceita datas Flask, soma saldo parcial e conta aluno uma vez', () => {
  const mensalidades = [
    { aluno_id: 1, competencia: 'Tue, 01 Sep 2026 00:00:00 GMT', vencimento: 'Thu, 10 Sep 2026 00:00:00 GMT', saldo: '100.50', status_pagamento: 'parcial' },
    { aluno_id: 1, competencia: '2026-09-01', vencimento: '2026-09-20', saldo: '25.00', status_pagamento: 'vencido' },
    { aluno_id: 2, competencia: '2026-09-01', vencimento: '2026-09-30', saldo: '100.00' },
    { aluno_id: 3, competencia: '2026-08-01', vencimento: '2026-08-10', saldo: '100.00' },
    { aluno_id: 4, competencia: '2026-09-01', vencimento: '2026-09-10', saldo: '0.00', status_pagamento: 'pago' },
  ];
  assert.deepEqual(vencidasDoMes(mensalidades, '2026-09-30'), { alunos: 1, saldo: 12550 });
});
