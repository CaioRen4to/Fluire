import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adicionarMeses,
  calcularComposicaoEntradas,
  calcularKpisResumo,
  calcularRankingSaidasRealizadas,
  centavosDe,
  formatarDataCivil,
  formatarMoeda,
  limitesVinculo,
  mesDaDataCivil,
  montarSerieFluxoCaixa,
  partesDataCivil,
  rotuloMes,
  rotuloMesCurto,
  valorParaApi,
  valorParaCampo,
} from '../src/utils/financeiro.js';

test('converte dinheiro brasileiro e decimal da API sem erro de ponto flutuante', () => {
  assert.equal(centavosDe('R$ 1.234,56'), 123456);
  assert.equal(centavosDe('1234,5'), 123450);
  assert.equal(centavosDe('1234.50'), 123450);
  assert.equal(centavosDe(0.29), 29);
  assert.equal(valorParaApi('R$ 1.234,56'), '1234.56');
  assert.equal(valorParaApi('0'), '0.00');
});

test('preserva o valor negativo quando abre um campo para edição', () => {
  assert.equal(valorParaCampo('-1.50'), '-1.50');
  assert.equal(valorParaCampo('-0.50'), '-0.50');
  assert.equal(valorParaApi('-0,50'), '-0.50');
  assert.equal(valorParaCampo('-0.00'), '0.00');
});

test('recusa formato monetário inválido ou precisão além de centavos', () => {
  for (const valor of [null, undefined, '', ' ', true, {}, 'NaN', Infinity, NaN, '1e3', '1.005', 1.005, '1,005', '12.34,56', '1 20', '1,2,3']) {
    assert.equal(centavosDe(valor), null, `Deveria recusar ${String(valor)}`);
    assert.equal(valorParaApi(valor), null);
  }
});

test('respeita o limite decimal do backend sem limitar saldos agregados', () => {
  assert.equal(valorParaApi('9999999999.99'), '9999999999.99');
  assert.equal(valorParaApi('10000000000.00'), null);
  assert.equal(valorParaApi('-10000000000.00'), null);
  assert.equal(centavosDe('10000000000.00'), 1000000000000);
  assert.equal(centavosDe('9007199254740991'), null);
});

test('formata moeda com centavos e trata campo vazio de modo previsível', () => {
  assert.equal(formatarMoeda('1234.50').replace(/\s/g, ' '), 'R$ 1.234,50');
  assert.equal(valorParaCampo(null), '');
  assert.equal(formatarMoeda(null).replace(/\s/g, ' '), 'R$ 0,00');
});

test('mantém a data civil em ISO mesmo quando o fuso atravessa o dia', () => {
  assert.deepEqual(partesDataCivil('2026-10-01T00:00:00+03:00'), { ano: '2026', mes: '10', dia: '01' });
  assert.equal(formatarDataCivil('2026-10-01T00:00:00Z'), '01/10/2026');
  assert.equal(mesDaDataCivil('2026-10-31'), '2026-10');
});

test('aceita datas RFC enviadas pelo Flask sem antecipar um dia no Brasil', () => {
  const dataFlask = 'Thu, 01 Oct 2026 00:00:00 GMT';
  assert.equal(formatarDataCivil(dataFlask), '01/10/2026');
  assert.equal(mesDaDataCivil(dataFlask), '2026-10');
});

test('valida datas civis incluindo ano bissexto', () => {
  assert.equal(formatarDataCivil('2024-02-29'), '29/02/2024');
  for (const valor of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-10-00', 'data inválida', null]) {
    assert.equal(partesDataCivil(valor), null);
    assert.equal(formatarDataCivil(valor), '—');
    assert.equal(mesDaDataCivil(valor), '');
  }
});

test('avança e retrocede competências corretamente na virada do ano', () => {
  assert.equal(adicionarMeses('2026-12', 1), '2027-01');
  assert.equal(adicionarMeses('2026-01', -1), '2025-12');
  assert.equal(adicionarMeses('2026-10', 16), '2028-02');
  assert.equal(rotuloMes('2026-10'), 'Outubro de 2026');
});

test('recusa competências inválidas e mudanças para fora do calendário aceito', () => {
  for (const valor of ['2026-00', '2026-13', '2026-1', '', null]) {
    assert.equal(adicionarMeses(valor, 1), '');
  }
  assert.equal(adicionarMeses('9999-12', 1), '');
  assert.equal(adicionarMeses('0001-01', -1), '');
  assert.equal(adicionarMeses('2026-10', 1.5), '');
});

test('permite alterar vínculo vigente somente desde o mês atual até o fim inclusivo', () => {
  assert.deepEqual(limitesVinculo({ inicio_em: '2026-01-01', fim_em: '2026-10-31', situacao: 'vigente' }, '2026-10'), {
    min: '2026-10', max: '2026-10', podeAlterar: true,
  });
  assert.deepEqual(limitesVinculo({ inicio_em: '2026-01-01', fim_em: null }, '2026-10'), {
    min: '2026-10', max: '', podeAlterar: true,
  });
});

test('um vínculo futuro começa no próprio mês e histórico encerrado não permite alteração', () => {
  assert.deepEqual(limitesVinculo({ inicio_em: 'Tue, 01 Dec 2026 00:00:00 GMT', fim_em: null, situacao: 'futuro' }, '2026-10'), {
    min: '2026-12', max: '', podeAlterar: true,
  });
  assert.equal(limitesVinculo({ inicio_em: '2026-01-01', fim_em: '2026-09-30' }, '2026-10').podeAlterar, false);
  assert.equal(limitesVinculo({ inicio_em: '2026-01-01', fim_em: null, situacao: 'encerrado' }, '2026-10').podeAlterar, false);
  assert.equal(limitesVinculo({ inicio_em: '2026-01-01', fim_em: 'data inválida' }, '2026-10').podeAlterar, false);
  assert.equal(limitesVinculo(null, '2026-10').podeAlterar, false);
});

test('calcula KPIs, série de fluxo e composição de entradas da Visão Geral com exatidão', () => {
  const resumoMock = [
    {
      mes: '2026-10',
      pagamentos_recebidos: '1200.00',
      mensalidades_em_aberto: '0.00',
      entradas_realizadas: '1500.00',
      saidas_realizadas: '500.00',
      entradas_previstas: '0.00',
      saidas_previstas: '0.00',
      saldo_realizado: '1000.00',
      saldo_projetado: '1000.00',
    },
    {
      mes: '2026-11',
      pagamentos_recebidos: '800.00',
      mensalidades_em_aberto: '400.00',
      entradas_realizadas: '800.00',
      saidas_realizadas: '200.00',
      entradas_previstas: '600.00',
      saidas_previstas: '100.00',
      saldo_realizado: '600.00',
      saldo_projetado: '1100.00',
    },
    {
      mes: '2026-12',
      pagamentos_recebidos: '0.00',
      mensalidades_em_aberto: '900.00',
      entradas_realizadas: '0.00',
      saidas_realizadas: '0.00',
      entradas_previstas: '900.00',
      saidas_previstas: '300.00',
      saldo_realizado: '0.00',
      saldo_projetado: '600.00',
    },
    {
      mes: '2027-01',
      pagamentos_recebidos: '0.00',
      mensalidades_em_aberto: '0.00',
      entradas_realizadas: '0.00',
      saidas_realizadas: '0.00',
      entradas_previstas: '0.00',
      saidas_previstas: '0.00',
      saldo_realizado: '0.00',
      saldo_projetado: '0.00',
    },
  ];

  assert.equal(rotuloMesCurto('2026-10'), 'Out/26');

  const kpis = calcularKpisResumo(resumoMock);
  assert.equal(kpis.entradasRealizadasCentavos, 230000);
  assert.equal(kpis.saidasRealizadasCentavos, 70000);
  assert.equal(kpis.saldoRealizadoCentavos, 160000);
  assert.equal(kpis.saldoProjetadoCentavos, 270000);
  assert.equal(kpis.mensalidadesEmAbertoCentavos, 130000);
  assert.equal(kpis.variacoes, null);
  assert.equal(kpis.semMovimentacoes, false);

  const serie = montarSerieFluxoCaixa(resumoMock);
  assert.equal(serie[0].natureza, 'realizado');
  assert.equal(serie[1].natureza, 'misto');
  assert.equal(serie[2].natureza, 'previsto');
  assert.equal(serie[3].natureza, 'vazio');
  assert.equal(serie[0].percentualEntradasRealizadas, 100);
  assert.equal(serie[2].percentualEntradasRealizadas, 0);

  const composicao = calcularComposicaoEntradas(resumoMock);
  assert.equal(composicao.vazio, false);
  assert.equal(composicao.totalCentavos, 230000);
  assert.equal(composicao.itens[0].centavos, 200000); // Mensalidades recebidas (1200 + 800)
  assert.equal(composicao.itens[1].centavos, 30000);  // Lançamentos avulsos (300)
});

test('ordena ranking de saídas realizadas e trata períodos vazios sem erro', () => {
  const kpisVazio = calcularKpisResumo([]);
  assert.equal(kpisVazio.semMovimentacoes, true);
  assert.equal(calcularComposicaoEntradas([]).vazio, true);
  assert.equal(calcularRankingSaidasRealizadas([]).vazio, true);

  const lancamentosMock = [
    { id: 1, tipo: 'saida', situacao: 'realizado', descricao: 'Manutenção Reformer', valor: '350.00', realizado_em: '2026-10-05' },
    { id: 2, tipo: 'saida', situacao: 'realizado', descricao: 'Aluguel do estúdio', valor: '2000.00', realizado_em: '2026-10-10' },
    { id: 3, tipo: 'saida', situacao: 'previsto', descricao: 'Conta de luz', valor: '400.00', data_prevista: '2026-10-20' },
    { id: 4, tipo: 'entrada', situacao: 'realizado', descricao: 'Aula experimental', valor: '150.00', realizado_em: '2026-10-12' },
    { id: 5, tipo: 'saida', situacao: 'realizado', descricao: 'Manutenção Reformer', valor: '150.00', realizado_em: '2026-10-18' },
  ];

  const ranking = calcularRankingSaidasRealizadas(lancamentosMock);
  assert.equal(ranking.vazio, false);
  assert.equal(ranking.totalCentavos, 250000);
  assert.equal(ranking.itens.length, 2);
  assert.equal(ranking.itens[0].descricao, 'Aluguel do estúdio');
  assert.equal(ranking.itens[0].centavos, 200000);
  assert.equal(ranking.itens[0].percentual, 80);
  assert.equal(ranking.itens[1].descricao, 'Manutenção Reformer');
  assert.equal(ranking.itens[1].centavos, 50000);
  assert.equal(ranking.itens[1].quantidade, 2);
  assert.equal(ranking.itens[1].percentual, 20);
});
