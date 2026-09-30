import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  iniciosJanelasFinanceiras,
  planoAtualDoAluno,
  removerMensalidadesDuplicadas,
  situacaoFinanceiraDoAluno,
} from '../src/utils/situacaoFinanceira.js';

test('consulta os doze meses até a competência atual em três janelas', () => {
  assert.deepEqual(
    iniciosJanelasFinanceiras('2026-09-30'),
    ['2025-10', '2026-02', '2026-06'],
  );
});

test('considera inadimplente somente quem possui saldo vencido', () => {
  const mensalidades = [
    { aluno_id: 3, status_pagamento: 'pago', saldo: '0.00', vencimento: '2026-07-10' },
    { aluno_id: 3, status_pagamento: 'vencido', saldo: '150.50', vencimento: '2026-08-10' },
    { aluno_id: 3, status_pagamento: 'vencido', saldo: '49.50', vencimento: '2026-09-10' },
  ];

  assert.deepEqual(
    situacaoFinanceiraDoAluno(mensalidades, 3, '2026-09-30'),
    {
      codigo: 'inadimplente',
      rotulo: 'Inadimplente',
      descricao: '2 mensalidades vencidas',
      quantidadeVencidas: 2,
      saldoVencidoCentavos: 20000,
    },
  );
});

test('mensalidade em aberto antes do vencimento mantém o aluno em dia', () => {
  const mensalidades = [
    { aluno_id: 7, status_pagamento: 'pendente', saldo: '200.00', vencimento: '2026-10-10' },
  ];

  assert.equal(
    situacaoFinanceiraDoAluno(mensalidades, 7, '2026-09-30').codigo,
    'em-dia',
  );
});

test('aluno sem mensalidade fica sem plano em vez de ser marcado como pago', () => {
  const situacao = situacaoFinanceiraDoAluno([], 9, '2026-09-30');
  assert.equal(situacao.codigo, 'sem-plano');
});

test('consolida respostas financeiras sem duplicar mensalidades', () => {
  const resultado = removerMensalidadesDuplicadas([
    { mensalidades: [{ id: 1 }, { id: 2 }] },
    { mensalidades: [{ id: 2 }, { id: 3 }] },
  ]);
  assert.deepEqual(resultado.map((item) => item.id), [1, 2, 3]);
});

test('identifica o plano do aluno pela mensalidade do mês atual', () => {
  const mensalidades = [
    { aluno_id: 3, competencia: '2026-08-01', plano_id: 1, plano_nome: 'Plano antigo', valor: '300.00' },
    { aluno_id: 3, competencia: '2026-09-01', plano_id: 2, plano_nome: 'Pilates 2x', valor: '420.00', vencimento: '2026-09-10', status_pagamento: 'pago' },
    { aluno_id: 4, competencia: '2026-09-01', plano_id: 3, plano_nome: 'Outro plano', valor: '500.00' },
  ];

  assert.deepEqual(planoAtualDoAluno(mensalidades, 3, '2026-09-30'), {
    id: 2,
    nome: 'Pilates 2x',
    valorCentavos: 42000,
    vencimento: '2026-09-10',
    competencia: '2026-09-01',
    statusPagamento: 'pago',
  });
});

test('não reaproveita plano antigo como plano atual', () => {
  const mensalidades = [
    { aluno_id: 3, competencia: '2026-08-01', plano_id: 1, plano_nome: 'Plano encerrado', valor: '300.00' },
  ];

  assert.equal(planoAtualDoAluno(mensalidades, 3, '2026-09-30'), null);
});
