import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import api from '../src/services/api.js';
import * as financeiroService from '../src/services/financeiroService.js';
import { criar as criarAluno } from '../src/services/alunosService.js';
import {
  avisoInicioAjustado, criarChavesIdempotencia, gerarUuidV4, inicioPrevistoRenovacao, limitesRecebimento,
  mensagemErroPagamento, mensagemErroRenovacao, montarPayloadPagamento, problemaNaRespostaDePagamento,
  somarSaldos, temPagamentoAnterior, validarRecebidoEm,
} from '../src/utils/pagamentos.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PARCIAL = { id: 7, valor: '300.00', valor_pago: '100.00', saldo: '200.00', status_pagamento: 'parcial' };
const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

// Rede simulada no adaptador do axios: o serviço real monta URL, parâmetros, corpo e cabeçalhos.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let chamadas = [];
let respostas = [];
api.defaults.adapter = async (config) => {
  chamadas.push(config);
  const { status = 200, data = {}, headers = {} } = respostas.shift() || {};
  const response = { status, data, headers, config, statusText: '' };
  if (status >= 400) throw Object.assign(new Error('falha'), { response, config });
  return response;
};
beforeEach(() => { chamadas = []; respostas = []; });

test('baixa integral: o valor vem do saldo e o total é a soma, sem erro de ponto flutuante', () => {
  const itens = [PARCIAL, { id: '8', valor: '0.30', saldo: '0.10' }, { id: 9, valor: '0.20' }];
  const payload = montarPayloadPagamento({ meio: 'pix', mensalidades: itens, observacao: '  ', recebidoEm: '2026-11-30' });
  assert.deepEqual(payload, {
    meio: 'pix',
    valor_informado: '200.30',
    mensalidades: [
      { mensalidade_id: 7, valor_alocado: '200.00' },
      { mensalidade_id: 8, valor_alocado: '0.10' },
      { mensalidade_id: 9, valor_alocado: '0.20' },
    ],
    observacao: null,
    recebido_em: '2026-11-30',
  });
  assert.equal(somarSaldos([]), '0.00');
});

test('valor editado no card não vira pagamento parcial; sem saldo não há baixa', () => {
  const payload = montarPayloadPagamento({ mensalidades: [{ ...PARCIAL, valor: '50.00' }] });
  assert.equal(payload.valor_informado, '200.00');
  assert.equal('recebido_em' in payload, false);
  assert.throws(() => montarPayloadPagamento({ mensalidades: [{ id: 1, valor: '10.00', saldo: '0.00' }] }), /sem saldo/);
  assert.throws(() => montarPayloadPagamento({ mensalidades: [] }), /ao menos uma/);
});

test('parcela legada parcial é reconhecida mesmo quando chega como vencida', () => {
  assert.equal(temPagamentoAnterior(PARCIAL), true);
  assert.equal(temPagamentoAnterior({ ...PARCIAL, status_pagamento: 'vencido' }), true);
  assert.equal(temPagamentoAnterior({ valor: '10', valor_pago: '0.00', saldo: '10', status_pagamento: 'vencido' }), false);
});

test('ConsultorProvider usa a montagem por saldo e a chave por card', () => {
  const provider = ler('src/contexts/ConsultorProvider.jsx');
  assert.match(provider, /montarPayloadPagamento\(\{[\s\S]{0,80}mensalidades: \[item\]/);
  assert.match(provider, /idempotencyKey: chavesPagamento\.obter\(idCard\)/);
  assert.doesNotMatch(provider, /item\.valor \?\? item\.saldo/);
  assert.match(ler('src/components/ConsultorIA/ConsultorModal.jsx'), /readOnly\s+value=\{`\$\{temPagamentoAnterior/);
});

test('só o Financeiro pede atrasados e a parcela anterior ganha destaque', async () => {
  await financeiroService.listarMensalidades({ inicio: '2026-12', meses: 4, incluirAtrasados: true });
  await financeiroService.listarMensalidades({ inicio: '2026-12', meses: 1 });
  assert.equal(chamadas[0].params.incluir_atrasados, true);
  assert.equal(api.getUri(chamadas[0]).includes('incluir_atrasados=true'), true);
  assert.equal('incluir_atrasados' in chamadas[1].params, false);
  const tela = ler('src/screens/Financeiro/FinanceiroScreen.jsx');
  assert.equal(tela.match(/incluirAtrasados: true/g).length, 2);
  assert.match(tela, /atraso_anterior !== true\) return null;[\s\S]{0,120}Atrasado de/);
  for (const outro of ['src/screens/Alunos/AlunosScreen.jsx', 'src/screens/DetalheAluno/DetalheAlunoScreen.jsx', 'src/services/dashboardDiarioService.js']) {
    assert.doesNotMatch(ler(outro), /incluirAtrasados|incluir_atrasados/, outro);
  }
});

test('pagamento envia recebido_em e Idempotency-Key; a retentativa repete a chave e o corpo', async () => {
  const chave = gerarUuidV4();
  const payload = montarPayloadPagamento({ mensalidades: [PARCIAL], recebidoEm: '2026-11-30' });
  respostas = [{ status: 500 }, { status: 200, data: { situacao: 'confirmado' }, headers: { 'idempotent-replayed': 'true' } }];
  await assert.rejects(financeiroService.registrarPagamento(3, payload, { idempotencyKey: chave }));
  const recibo = await financeiroService.registrarPagamento(3, payload, { idempotencyKey: chave });
  assert.equal(recibo.replay, true);
  assert.equal(problemaNaRespostaDePagamento(recibo), '');
  assert.deepEqual(chamadas.map((c) => c.headers['Idempotency-Key']), [chave, chave]);
  assert.equal(chamadas[0].data, chamadas[1].data);
  assert.equal(JSON.parse(chamadas[0].data).recebido_em, '2026-11-30');
});

test('reenvio só é sucesso com situação confirmada', () => {
  assert.equal(problemaNaRespostaDePagamento({ replay: false, situacao: 'confirmado' }), '');
  assert.equal(problemaNaRespostaDePagamento({ replay: false }), '');
  assert.match(problemaNaRespostaDePagamento({ replay: true, situacao: 'estornado' }), /estornado/);
  assert.match(problemaNaRespostaDePagamento({ replay: true }), /desconhecida/);
});

test('chave por card é estável até o sucesso; UUID v4 tem alternativa sem randomUUID', () => {
  const chaves = criarChavesIdempotencia();
  const primeira = chaves.obter('m1:7');
  assert.equal(chaves.obter('m1:7'), primeira);
  assert.notEqual(chaves.obter('m1:8'), primeira);
  chaves.liberar('m1:7');
  assert.notEqual(chaves.obter('m1:7'), primeira);
  for (const cripto of [undefined, {}, { getRandomValues: (b) => b.fill(255) }]) {
    assert.match(gerarUuidV4(cripto === undefined ? null : cripto), UUID_V4);
  }
  assert.match(primeira, UUID_V4);
});

test('data de recebimento: hoje até 90 dias atrás; vazia é opcional', () => {
  assert.deepEqual(limitesRecebimento('2026-12-01'), { min: '2026-09-02', max: '2026-12-01' });
  for (const ok of ['', '2026-12-01', '2026-09-02']) assert.equal(validarRecebidoEm(ok, '2026-12-01'), '', ok);
  assert.match(validarRecebidoEm('2026-12-02', '2026-12-01'), /futuro/);
  assert.match(validarRecebidoEm('2026-09-01', '2026-12-01'), /90 dias/);
  assert.match(validarRecebidoEm('01/12/2026', '2026-12-01'), /inválida/);
});

test('códigos de erro da API viram mensagens amigáveis', async () => {
  for (const [codigo, trecho] of [['RECEBIDO_EM_FUTURO', /futuro/], ['RECEBIDO_EM_MUITO_ANTIGO', /90 dias/], ['RECEBIDO_EM_INVALIDO', /inválida/]]) {
    respostas = [{ status: 422, data: { erro: 'texto técnico', codigo } }];
    const erro = await financeiroService.registrarPagamento(3, {}).catch((e) => e);
    assert.equal(erro.codigo, codigo);
    assert.match(mensagemErroPagamento(erro), trecho);
  }
});

test('alertas e renovação usam as rotas do contrato, com corpo vazio', async () => {
  await financeiroService.listarAlertasPlanos();
  respostas = [{ status: 201, data: { inicio_em: '2027-01-01', inicio_ajustado: false } }];
  await financeiroService.renovarPlanoAluno(3, 9);
  assert.equal(chamadas[0].url, '/financeiro/planos/alertas');
  assert.deepEqual(chamadas[0].params, { dias: 30 });
  assert.equal(chamadas[1].method, 'post');
  assert.equal(chamadas[1].url, '/financeiro/alunos/3/planos/9/renovar');
  assert.equal(chamadas[1].data, '{}');
});

test('erros de renovação (409 e 422) têm mensagem própria', async () => {
  for (const [status, codigo] of [[409, 'JA_RENOVADO'], [422, 'PLANO_INATIVO'], [422, 'VINCULO_CANCELADO'], [422, 'VINCULO_SEM_FIM']]) {
    respostas = [{ status, data: { erro: 'x', codigo } }];
    const erro = await financeiroService.renovarPlanoAluno(3, 9).catch((e) => e);
    assert.equal(erro.codigo, codigo);
    assert.notEqual(mensagemErroRenovacao(erro), 'x', codigo);
  }
});

test('início previsto da renovação segue a conta do backend', () => {
  assert.equal(inicioPrevistoRenovacao('2026-12-31', 10, '2026-12-15'), '2027-01-01');
  assert.equal(inicioPrevistoRenovacao('2026-12-15', 10, '2026-12-01'), '2027-01-01');
  assert.equal(inicioPrevistoRenovacao('2026-10-31', 10, '2026-12-01'), '2026-12-01');
  assert.equal(inicioPrevistoRenovacao('2026-10-31', 10, '2026-12-15'), '2027-01-01');
  assert.equal(inicioPrevistoRenovacao('2026-10-31', 15, '2026-12-15'), '2026-12-01');
  assert.equal(inicioPrevistoRenovacao(null, 10), '');
});

test('aviso de início ajustado só aparece com inicio_ajustado === true, inclusive no cadastro', async () => {
  assert.match(avisoInicioAjustado({ inicio_ajustado: true, inicio_em: '2027-01-01' }), /Janeiro de 2027.*já passou/);
  for (const contrato of [null, {}, { inicio_ajustado: false }, { inicio_ajustado: 'true' }]) {
    assert.equal(avisoInicioAjustado(contrato), '');
  }
  respostas = [{ status: 201, data: { id: 5, plano: { inicio_em: '2027-01-01', inicio_ajustado: true } } }];
  const criado = await criarAluno({ nome: 'Pessoa Fictícia', email: '', telefone: '', plano: { plano_id: 1 } });
  assert.match(avisoInicioAjustado(criado.contrato), /Janeiro de 2027/);
  for (const tela of ['src/screens/Alunos/AlunosScreen.jsx', 'src/screens/Financeiro/FinanceiroScreen.jsx', 'src/components/PlanosAluno/PlanosAlunoModal.jsx', 'src/components/AlertasPlanos/AlertasPlanos.jsx', 'src/components/PagamentoModal/PagamentoModal.jsx']) {
    assert.match(ler(tela), /avisoInicioAjustado\(/, tela);
  }
});
