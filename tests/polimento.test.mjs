import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fotosComparaveis, limitarPercentual, percentualDaTecla, percentualDoPonteiro, progressoDoPlano } from '../src/utils/polimento.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

test('anel do plano: percentual do período, limites e datas inválidas', () => {
  assert.deepEqual(progressoDoPlano('2026-12-01', '2026-12-10', '2026-12-06'), { percentual: 50, diasRestantes: 4, situacao: 'Faltam 4 dias' });
  assert.equal(progressoDoPlano('2026-12-01', '2026-12-10', '2026-11-20').percentual, 0);
  assert.equal(progressoDoPlano('2026-12-01', '2026-12-10', '2026-11-20').situacao, 'Ainda não começou');
  assert.equal(progressoDoPlano('2026-12-01', '2026-12-10', '2026-12-09').situacao, 'Falta 1 dia');
  assert.equal(progressoDoPlano('2026-12-01', '2026-12-10', '2026-12-10').situacao, 'Termina hoje');
  assert.deepEqual(progressoDoPlano('2026-12-01', '2026-12-10', '2027-01-05'), { percentual: 100, diasRestantes: 0, situacao: 'Período encerrado' });
  for (const [i, f] of [[null, '2026-12-10'], ['2026-12-01', null], ['2026-12-10', '2026-12-01']]) assert.equal(progressoDoPlano(i, f, '2026-12-05'), null);
});

test('comparador: posição do ponteiro e do teclado sempre entre 0 e 100', () => {
  assert.equal(percentualDoPonteiro(150, 100, 200), 25);
  assert.equal(percentualDoPonteiro(0, 100, 200), 0);
  assert.equal(percentualDoPonteiro(999, 100, 200), 100);
  assert.equal(percentualDoPonteiro(10, 0, 0), 50);
  assert.equal(limitarPercentual(Number.NaN), 50);
  assert.equal(percentualDaTecla(50, 'ArrowLeft'), 45);
  assert.equal(percentualDaTecla(50, 'ArrowRight'), 55);
  assert.equal(percentualDaTecla(2, 'ArrowLeft'), 0);
  assert.equal(percentualDaTecla(50, 'Home'), 0);
  assert.equal(percentualDaTecla(50, 'End'), 100);
  assert.equal(percentualDaTecla(50, 'Tab'), null);
});

test('comparador: só fotos existentes, da mais antiga à mais nova', () => {
  const avaliacoes = [
    { id: 2, data_avaliacao: '2026-11-01', possui_foto_antes: true, possui_foto_depois: false },
    { id: 1, data_avaliacao: '2026-09-01', possui_foto_antes: true, possui_foto_depois: true, data_foto_depois: '2026-10-01' },
  ];
  assert.deepEqual(fotosComparaveis(avaliacoes).map((f) => f.chave), ['1:antes', '1:depois', '2:antes']);
  assert.deepEqual(fotosComparaveis([]), []);
  assert.equal(fotosComparaveis([{ id: 3, possui_foto_antes: true }]).length, 1);
});

test('integração: acessibilidade do slider, RBAC do anel, movimento reduzido e sem confete', () => {
  const comparador = ler('src/components/AvaliacoesAluno/ComparadorFotos.jsx');
  for (const trecho of [/role="slider"/, /aria-valuemin=\{0\}/, /aria-valuemax=\{100\}/, /aria-valuenow=\{posicao\}/, /setPointerCapture/, /fotos\.length < 2\) return null/]) {
    assert.match(comparador, trecho);
  }
  const ficha = ler('src/screens/DetalheAluno/DetalheAlunoScreen.jsx');
  assert.ok(ficha.indexOf('<AnelPlanoDoAluno') > ficha.indexOf('{podeFinanceiro && ('));
  for (const css of ['EstadoVisual/OndasVazio', 'ConsultorIA/ConsultorModal', 'PlanosAluno/AnelPlano', 'AvaliacoesAluno/ComparadorFotos']) {
    assert.match(ler(`src/components/${css}.css`), /prefers-reduced-motion: reduce/);
  }
  assert.doesNotMatch(ler('src/screens/ReagendamentoAluno/ReagendamentoAlunoScreen.jsx'), /confete|confetti/i);
});

test('fotos Antes/Depois: a resposta não é descartada pela reexecução do efeito', () => {
  const secao = ler('src/components/AvaliacoesAluno/SecaoAvaliacoesAluno.jsx');
  const depoisDaBusca = secao.slice(secao.indexOf('await Promise.all(['), secao.indexOf('antes: uriAntes'));
  assert.doesNotMatch(depoisDaBusca, /if \(!ativo\) return/);
});
