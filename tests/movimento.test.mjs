import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import {
  deveBalancarSino, destinoComTransicao, direcaoDoDia, ESQUELETOS, fracaoLotacao, idsRecemPagos, tempoRestante, valorContagem,
} from '../src/utils/movimento.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

test('contagem começa na origem, desacelera e termina exata, também descendo e com negativos', () => {
  assert.equal(valorContagem(0, 1000, 0), 0);
  assert.ok(valorContagem(0, 1000, 0.5) > 500);
  assert.equal(valorContagem(0, 123457, 1), 123457);
  assert.equal(valorContagem(0, -5000, 3), -5000);
  assert.ok(valorContagem(100, 40, 0.5) < 100);
  assert.equal(valorContagem(0, 7, -1), 0);
});

test('transição só em clique simples num link interno para outra tela', () => {
  const origem = 'https://fluire.test';
  const base = { evento: { button: 0 }, link: { href: `${origem}/alunos?x=1` }, origem, caminhoAtual: '/dashboard' };
  assert.equal(destinoComTransicao(base), '/alunos?x=1');
  assert.equal(destinoComTransicao({ ...base, evento: { button: 0, ctrlKey: true } }), null);
  assert.equal(destinoComTransicao({ ...base, evento: { button: 1 } }), null);
  assert.equal(destinoComTransicao({ ...base, evento: { button: 0, defaultPrevented: true } }), null);
  assert.equal(destinoComTransicao({ ...base, link: { href: 'https://outro.test/alunos' } }), null);
  assert.equal(destinoComTransicao({ ...base, link: { ...base.link, target: '_blank' } }), null);
  assert.equal(destinoComTransicao({ ...base, link: { ...base.link, download: 'a.csv' } }), null);
  assert.equal(destinoComTransicao({ ...base, caminhoAtual: '/alunos' }), null);
  // <a download> sem valor: a propriedade é "", mas o atributo existe.
  assert.equal(destinoComTransicao({ ...base, link: { ...base.link, download: '', hasAttribute: (n) => n === 'download' } }), null);
  assert.equal(destinoComTransicao({ ...base, link: { ...base.link, download: '', hasAttribute: () => false } }), '/alunos?x=1');
});

test('esqueletos usados pelas telas existem', () => {
  for (const tela of ['Alunos', 'Aulas', 'Financeiro', 'Dashboard']) {
    const usados = [...ler(`src/screens/${tela}/${tela}Screen.jsx`).matchAll(/<Esqueleto tipo="(\w+)"/g)];
    assert.ok(usados.length > 0, tela);
    for (const [, tipo] of usados) assert.ok(ESQUELETOS[tipo], tipo);
  }
});

test('base de movimento: tokens, movimento reduzido global e nenhum transition: all', () => {
  const base = ler('src/index.css');
  for (const token of ['--dur-fast: 150ms', '--dur-base: 240ms', '--dur-slow: 420ms', '--ease-fluir:']) assert.ok(base.includes(token), token);
  assert.match(base, /prefers-reduced-motion: reduce[\s\S]*animation-iteration-count: 1 !important/);
  const raiz = new URL('../src/', import.meta.url);
  for (const arquivo of readdirSync(raiz, { recursive: true }).filter((a) => String(a).endsWith('.css'))) {
    assert.doesNotMatch(readFileSync(new URL(String(arquivo).replaceAll('\\', '/'), raiz), 'utf8'), /transition:\s*all/, String(arquivo));
  }
});

test('falha da View Transition não aborta a navegação e NaN não gera laço', () => {
  assert.match(ler('src/components/TransicaoDeTelas/TransicaoDeTelas.jsx'), /catch \{[\s\S]*?limpar\(\);\s*navigate\(destino\);/);
  assert.match(ler('src/components/NumeroAnimado/NumeroAnimado.jsx'), /if \(!Number\.isFinite\(valor\)\) return undefined;/);
});

test('sino só balança quando surge aviso novo e não visto', () => {
  assert.equal(deveBalancarSino(undefined, ['a']), false);
  assert.equal(deveBalancarSino(['a'], ['a', 'b']), true);
  assert.equal(deveBalancarSino(['a'], ['b']), true);
  assert.equal(deveBalancarSino(['a', 'b'], ['a']), false);
  assert.equal(deveBalancarSino(['a'], ['a', 'b'], ['b']), false);
});

test('linha recém-paga, lotação, direção do dia e tempo do toast', () => {
  const antes = [{ id: 1, status_pagamento: 'vencido' }, { id: 2, status_pagamento: 'pago' }, { id: 3, status_pagamento: 'pendente' }];
  const depois = [{ id: 1, status_pagamento: 'pago' }, { id: 2, status_pagamento: 'pago' }, { id: 3, status_pagamento: 'pendente' }, { id: 4, status_pagamento: 'pago' }];
  assert.deepEqual([...idsRecemPagos(antes, depois)], [1]);
  assert.equal(idsRecemPagos([], depois).size, 0);
  assert.equal(fracaoLotacao(3, 5), 0.6);
  assert.equal(fracaoLotacao(9, 5), 1);
  assert.equal(fracaoLotacao(null, 5), 0);
  assert.equal(direcaoDoDia('2026-12-31', '2027-01-01'), 'proximo');
  assert.equal(direcaoDoDia('2026-12-03', '2026-12-02'), 'anterior');
  assert.equal(direcaoDoDia('2026-12-03', '2026-12-03'), '');
  assert.equal(tempoRestante(3000, 1000, 2200), 1800);
  assert.equal(tempoRestante(100, 0, 500), 0);
});

test('check de pagamento só depois da resposta da API; sem pulso infinito na Frequência', () => {
  const modal = ler('src/components/PagamentoModal/PagamentoModal.jsx');
  assert.ok(modal.indexOf('await operacao()') > 0);
  assert.ok(modal.indexOf('setSucesso(resultado.mensagem)') > modal.indexOf('await operacao()'));
  assert.equal(modal.match(/setSucesso\(/g).length, 2);
  assert.doesNotMatch(ler('src/screens/Frequencia/FrequenciaScreen.css'), /freqPulse|1\.8s infinite/);
});

test('o slide de troca de dia não reutiliza a classe dos botões de dia', () => {
  const tela = readFileSync(new URL('../src/screens/Aulas/AulasScreen.jsx', import.meta.url), 'utf8');
  assert.match(tela, /aulas-troca aulas-troca--/);
  assert.doesNotMatch(tela, /aulas-dia aulas-dia--\$\{direcaoDia\}/);
});
