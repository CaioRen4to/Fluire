import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import api from '../src/services/api.js';
import * as financeiroService from '../src/services/financeiroService.js';
import {
  mensagemErroAdiantamento, mensagemErroRenovacao, montarRenovacaoComPagamento, pagaAdiantada,
  previsaoProximoCiclo, problemaNaRenovacaoPaga, resultadoIncerto, situacaoDoUltimoVinculo,
} from '../src/utils/pagamentos.js';
import { proximaParcelaEPlanoFuturo } from '../src/utils/situacaoFinanceira.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const VINCULO = {
  aluno_plano_id: 9, plano_nome: 'Trimestral', plano_ativo: true, situacao: 'ativo',
  inicio_em: '2026-10-01', fim_em: '2026-12-31', dia_vencimento: 3, valor_ciclo: '1000.00', duracao_meses: 3,
};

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

test('listarMensalidadesAbertasAluno consulta a rota do aluno e devolve o corpo', async () => {
  const corpo = { aluno_id: 3, total: 1, mensalidades: [{ id: 1, futura: true }], ultimo_vinculo: VINCULO };
  respostas = [{ data: corpo }];
  assert.deepEqual(await financeiroService.listarMensalidadesAbertasAluno(3), corpo);
  assert.equal(chamadas[0].method, 'get');
  assert.equal(chamadas[0].url, '/financeiro/alunos/3/mensalidades/abertas');
});

test('renovar com pagamento (primeira e todas) envia o bloco e a Idempotency-Key', async () => {
  for (const quitar of ['primeira', 'todas']) {
    respostas = [{ status: 201, data: { pagamento: { situacao: 'confirmado' } } }];
    const corpo = montarRenovacaoComPagamento({ meio: 'pix', recebidoEm: '2026-12-01', observacao: ' ', quitar });
    const contrato = await financeiroService.renovarPlanoAluno(3, 9, corpo, { idempotencyKey: `chave-${quitar}` });
    const chamada = chamadas.at(-1);
    assert.equal(chamada.url, '/financeiro/alunos/3/planos/9/renovar');
    assert.equal(chamada.headers['Idempotency-Key'], `chave-${quitar}`);
    assert.deepEqual(JSON.parse(chamada.data), { pagamento: { meio: 'pix', quitar, observacao: null, recebido_em: '2026-12-01' } });
    assert.equal(contrato.replay, false);
    assert.equal(problemaNaRenovacaoPaga(contrato), '');
  }
});

test('replay (200 ou cabeçalho) é detectado e só vale com pagamento confirmado', async () => {
  respostas = [
    { status: 200, data: { pagamento: { situacao: 'confirmado' } }, headers: { 'idempotent-replayed': 'true' } },
    { status: 200, data: { pagamento: { situacao: 'estornado' } } },
  ];
  const ok = await financeiroService.renovarPlanoAluno(3, 9, {}, { idempotencyKey: 'k' });
  const ruim = await financeiroService.renovarPlanoAluno(3, 9, {}, { idempotencyKey: 'k' });
  assert.equal(ok.replay, true);
  assert.equal(problemaNaRenovacaoPaga(ok), '');
  assert.equal(ruim.replay, true);
  assert.match(problemaNaRenovacaoPaga(ruim), /estornado/);
  assert.match(problemaNaRenovacaoPaga({}), /não informada/);
});

test('HA_PARCELAS_ABERTAS e USAR_RENOVACAO têm mensagem amigável', async () => {
  for (const [codigo, trecho] of [['HA_PARCELAS_ABERTAS', /parcelas em aberto/], ['USAR_RENOVACAO', /use "Renovar"/]]) {
    respostas = [{ status: 409, data: { erro: 'técnico', codigo } }];
    const erro = await financeiroService.renovarPlanoAluno(3, 9, {}).catch((e) => e);
    assert.equal(erro.status, 409);
    assert.match(mensagemErroAdiantamento(erro), trecho);
    assert.match(mensagemErroRenovacao(erro), trecho);
    assert.equal(resultadoIncerto(erro), false);
  }
  assert.match(mensagemErroAdiantamento({ codigo: 'RECEBIDO_EM_FUTURO' }), /futuro/);
  assert.match(ler('src/components/PlanosAluno/PlanosAlunoModal.jsx'), /USAR_RENOVACAO' \? mensagemErroRenovacao/);
  respostas = [{ status: 500 }];
  assert.equal(resultadoIncerto(await financeiroService.renovarPlanoAluno(3, 9, {}).catch((e) => e)), true);
});

test('prévia do próximo ciclo: primeira parcela, ciclo inteiro e plano mensal', () => {
  assert.deepEqual(previsaoProximoCiclo(VINCULO, 'primeira', '2026-12-01'), {
    competencia: '2027-01-01', vencimento: '2027-01-03', duracao: 3, quitar: 'primeira', valor: '333.33',
  });
  assert.equal(previsaoProximoCiclo(VINCULO, 'todas', '2026-12-01').valor, '1000.00');
  const mensal = previsaoProximoCiclo({ ...VINCULO, duracao_meses: 1, valor_ciclo: '200.00' }, 'todas', '2026-12-01');
  assert.deepEqual([mensal.quitar, mensal.valor], ['primeira', '200.00']);
});

test('sem vínculo, plano inativo ou cancelado: orienta em vez de oferecer renovação', () => {
  assert.equal(situacaoDoUltimoVinculo(VINCULO), '');
  const casos = [
    [null, /Não há plano/],
    [{ ...VINCULO, plano_ativo: false }, /inativo/],
    [{ ...VINCULO, situacao: 'cancelado' }, /cancelado/],
    [{ ...VINCULO, fim_em: null }, /término/],
  ];
  for (const [vinculo, trecho] of casos) assert.match(situacaoDoUltimoVinculo(vinculo), trecho);
});

test('ficha: mês atual pago mostra a próxima parcela futura; com cobrança atual aberta, não', () => {
  const atual = { id: 1, aluno_id: 3, competencia: '2026-12-01', vencimento: '2026-12-03', plano_nome: 'Trimestral', valor: '333.33', saldo: '0.00', status_pagamento: 'pago' };
  const futura = (id, mes) => ({ id, futura: true, competencia: `${mes}-01`, vencimento: `${mes}-03`, saldo: '333.33', plano_nome: 'Trimestral' });
  const resposta = { mensalidades: [futura(3, '2027-02'), futura(2, '2027-01')], ultimo_vinculo: VINCULO };
  const pago = proximaParcelaEPlanoFuturo([atual], resposta, 3, '2026-12-01');
  assert.equal(pago.proxima.id, 2);
  assert.equal(pago.planoFuturo, null);
  const aberta = { ...atual, saldo: '333.33', status_pagamento: 'pendente' };
  assert.equal(proximaParcelaEPlanoFuturo([aberta], resposta, 3, '2026-12-01').proxima, null);
});

test('ficha: plano que começa depois não aparece como "Nenhum plano ativo"', () => {
  const futura = { id: 2, futura: true, competencia: '2027-01-01', vencimento: '2027-01-03', saldo: '200.00', plano_nome: 'Mensal' };
  assert.deepEqual(proximaParcelaEPlanoFuturo([], { mensalidades: [futura] }, 3, '2026-12-01').planoFuturo, { nome: 'Mensal', inicio: '2027-01-01' });
  const adiantado = { mensalidades: [], ultimo_vinculo: { ...VINCULO, inicio_em: '2027-01-01', fim_em: '2027-03-31' } };
  assert.equal(proximaParcelaEPlanoFuturo([], adiantado, 3, '2026-12-01').planoFuturo.nome, 'Trimestral');
  const semPlano = [
    null,
    { mensalidades: [] },
    { mensalidades: [], ultimo_vinculo: { ...VINCULO, situacao: 'cancelado' } },
    { mensalidades: [], ultimo_vinculo: { ...VINCULO, fim_em: '2026-11-30' } },
  ];
  for (const resposta of semPlano) {
    assert.deepEqual(proximaParcelaEPlanoFuturo([], resposta, 3, '2026-12-01'), { proxima: null, planoFuturo: null });
  }
});

test('selo "Adiantado" só em parcela futura já paga; telas ligadas ao modal compartilhado', () => {
  assert.equal(pagaAdiantada({ status_pagamento: 'pago', competencia: '2027-01-01' }, '2026-12-01'), true);
  assert.equal(pagaAdiantada({ status_pagamento: 'pago', competencia: '2026-12-01' }, '2026-12-01'), false);
  assert.equal(pagaAdiantada({ status_pagamento: 'pendente', competencia: '2027-01-01' }, '2026-12-01'), false);
  for (const tela of ['src/screens/Financeiro/FinanceiroScreen.jsx', 'src/screens/DetalheAluno/DetalheAlunoScreen.jsx']) {
    assert.match(ler(tela), /<PagamentoModal/, tela);
  }
  assert.match(ler('src/screens/DetalheAluno/DetalheAlunoScreen.jsx'), /\{podeFinanceiro && pagamentoOpen && \(/);
  assert.match(ler('src/components/PagamentoModal/PagamentoModal.jsx'), /if \(emEnvio\.current\) return;/);
  assert.doesNotMatch(ler('src/screens/Financeiro/FinanceiroScreen.css'), /financeiro-alocacao input\[type="text"\]/);
});
