import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  agruparItensPorCategoria, chaveVersaoVista, compararVersoes, deveAbrirNovidadesAutomaticamente,
  CHAVE_POS_ATUALIZACAO, DURACAO_ATUALIZACAO_MS, ETAPAS_ATUALIZACAO, buildRemotaNova, deveAbrirAposAtualizacao, ehRotaPublica, filtrarHistoricoPorPerfil, filtrarReleasePorPerfil, gravarVersaoVista,
  lerVersaoVista, podeUsarControlesDevAtualizacao, versaoRemotaMaisNova, versaoValida,
} from '../src/utils/atualizacoes.js';
import { CHANGELOG } from '../src/data/changelog.js';

const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
const release = (itens) => ({ versao: '1.5.0', itens });
const aberto = { categoria: 'novidade', titulo: 'A' };
const gestao = { categoria: 'melhoria', titulo: 'B', perfis: ['admin', 'dev'] };

test('compararVersoes compara numericamente e trata inválidas como 0.0.0', () => {
  assert.equal(compararVersoes('1.10.0', '1.9.0'), 1);
  assert.equal(compararVersoes('1.5.0', 'v1.5.0'), 0);
  assert.equal(compararVersoes('1.4.9', '1.5.0'), -1);
  assert.equal(compararVersoes(null, '0.0.0'), 0);
  assert.equal(versaoValida('1.5'), false);
});

test('professor e perfil desconhecido não veem itens de gestão', () => {
  assert.deepEqual(filtrarReleasePorPerfil(release([aberto, gestao]), 'professor').itens, [aberto]);
  assert.deepEqual(filtrarReleasePorPerfil(release([aberto, gestao]), undefined).itens, [aberto]);
  assert.equal(filtrarReleasePorPerfil(release([aberto, gestao]), 'admin').itens.length, 2);
  assert.equal(filtrarReleasePorPerfil(release([aberto, gestao]), 'dev').itens.length, 2);
});

test('histórico vem do mais novo ao mais antigo e some release sem itens visíveis', () => {
  const changelog = [
    { versao: '1.4.0', itens: [gestao] },
    { versao: '1.5.0', itens: [aberto, gestao] },
  ];
  assert.deepEqual(filtrarHistoricoPorPerfil(changelog, 'admin').map((r) => r.versao), ['1.5.0', '1.4.0']);
  assert.deepEqual(filtrarHistoricoPorPerfil(changelog, 'professor').map((r) => r.versao), ['1.5.0']);
});

test('agrupa por categoria na ordem novidades, melhorias, correções e omite vazias', () => {
  const grupos = agruparItensPorCategoria([
    { categoria: 'correcao', titulo: 'c' }, { categoria: 'novidade', titulo: 'n' },
  ]);
  assert.deepEqual(grupos.map((g) => g.id), ['novidade', 'correcao']);
});

test('não abre sozinho só por versão nova: exige ter acabado de atualizar', () => {
  const base = { autenticado: true, pathname: '/dashboard', releaseVisivel: release([aberto]) };
  // primeira visita ou versão vista antiga, sem clicar em "Atualizar"
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, versaoAtual: '1.6.0', versaoVista: null }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, versaoAtual: '1.6.0', versaoVista: '1.5.0' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, posUpdate: false }), false);
  const depois = { ...base, posUpdate: true };
  assert.equal(deveAbrirNovidadesAutomaticamente(depois), true);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...depois, autenticado: false }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...depois, pathname: '/login' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...depois, pathname: '/reagendar/abc' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...depois, releaseVisivel: release([]) }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...depois, releaseVisivel: null }), false);
});

test('rotas públicas', () => {
  for (const rota of ['/login', '/reagendar', '/reagendar/x', '/r/abc', '/recuperar-senha']) assert.equal(ehRotaPublica(rota), true, rota);
  for (const rota of ['/dashboard', '/financeiro', '/alunos/1']) assert.equal(ehRotaPublica(rota), false, rota);
});

test('versão vista usa storage injetável, por usuário, e tolera falha', () => {
  const dados = new Map();
  const storage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v) };
  const chave = chaveVersaoVista('fluire_versao_vista', 7);
  assert.equal(chave, 'fluire_versao_vista:7');
  assert.equal(lerVersaoVista(storage, chave), null);
  assert.equal(gravarVersaoVista(storage, chave, '1.5.0'), true);
  assert.equal(lerVersaoVista(storage, chave), '1.5.0');
  assert.equal(lerVersaoVista(storage, chaveVersaoVista('fluire_versao_vista', 8)), null);
  const quebrado = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(lerVersaoVista(quebrado, chave), null);
  assert.equal(gravarVersaoVista(quebrado, chave, '1.5.0'), false);
});

test('detecção de versão remota', () => {
  assert.equal(versaoRemotaMaisNova('1.5.0', '1.5.1'), true);
  assert.equal(versaoRemotaMaisNova('1.5.0', '1.5.0'), false);
  assert.equal(versaoRemotaMaisNova('1.5.0', 'lixo'), false);
});

test('changelog: versão do package.json existe, é válida e itens têm categoria conhecida', () => {
  const { version } = JSON.parse(ler('package.json'));
  assert.equal(version, '1.6.0');
  assert.ok(CHANGELOG.some((r) => r.versao === version));
  for (const r of CHANGELOG) {
    assert.ok(versaoValida(r.versao));
    for (const item of r.itens) {
      assert.ok(['novidade', 'melhoria', 'correcao'].includes(item.categoria), item.titulo);
      assert.ok(item.titulo);
    }
  }
  // Professor vê a release atual (há itens abertos): o modal pode abrir para ele.
  assert.ok(filtrarReleasePorPerfil(CHANGELOG[0], 'professor').itens.length > 0);
  assert.equal(filtrarReleasePorPerfil(CHANGELOG[0], 'professor').itens.some((i) => i.perfis), false);
});

test('integração: PWA em prompt, version.json no build e modal só em layout autenticado', () => {
  const vite = ler('vite.config.js');
  assert.match(vite, /registerType: 'prompt'/);
  assert.match(vite, /fileName: 'version\.json'/);
  assert.match(vite, /__APP_VERSION__/);
  assert.match(ler('src/contexts/AtualizacoesContext.jsx'), /useRegisterSW/);
  assert.match(ler('src/components/AppLayout/AppLayout.jsx'), /<NovidadesModal \/>/);
  assert.match(ler('src/components/SideMenu/SideMenu.jsx'), /Novidades/);
  assert.match(ler('src/components/NovidadesModal/NovidadesModal.jsx'), /role="dialog"/);
});

test('animação de atualização: três etapas em ~2s e atualização real só ao terminar', () => {
  assert.equal(ETAPAS_ATUALIZACAO.length, 3);
  assert.ok(DURACAO_ATUALIZACAO_MS >= 1800 && DURACAO_ATUALIZACAO_MS <= 2200);
  const contexto = ler('src/contexts/AtualizacoesContext.jsx');
  assert.match(contexto, /onConcluir=\{aplicarAtualizacao\}/);
  assert.match(contexto, /registroRef\.current\?\.waiting/);
  assert.match(contexto, /dispensadoSessaoRef/);
  assert.match(ler('src/components/NovidadesModal/AtualizacaoOverlay.css'), /prefers-reduced-motion: reduce/);
});

test('modal usa azul, verde e laranja por categoria', () => {
  const css = ler('src/components/NovidadesModal/NovidadesModal.css');
  for (const [categoria, cor] of [['novidade', '#2563eb'], ['melhoria', '#15803d'], ['correcao', '#c2410c']]) {
    assert.match(css, new RegExp(`--${categoria}[^}]*${cor}`));
  }
});

test('redeploy: builtAt diferente conta só em produção; versão mais nova sempre', () => {
  const base = { versaoAtual: '1.5.0', builtAtAtual: 'a', emProducao: true };
  assert.equal(buildRemotaNova({ ...base, remota: { version: '1.5.0', builtAt: 'b' } }), true);
  assert.equal(buildRemotaNova({ ...base, remota: { version: '1.5.0', builtAt: 'a' } }), false);
  assert.equal(buildRemotaNova({ ...base, remota: { version: '1.5.0' } }), false);
  assert.equal(buildRemotaNova({ ...base, emProducao: false, remota: { version: '1.5.0', builtAt: 'b' } }), false);
  assert.equal(buildRemotaNova({ ...base, emProducao: false, remota: { version: '1.6.0' } }), true);
  assert.equal(buildRemotaNova({ ...base, remota: null }), false);
});

test('pós-atualização abre uma vez, sem consumir em rota pública nem abrir sem itens', () => {
  const dados = new Map([[CHAVE_POS_ATUALIZACAO, '1']]);
  const storage = { getItem: (k) => dados.get(k) ?? null, removeItem: (k) => dados.delete(k) };
  const base = { autenticado: true, pathname: '/dashboard', releaseVisivel: release([aberto]), storage };
  assert.equal(deveAbrirAposAtualizacao({ ...base, pathname: '/login' }), false);
  assert.equal(deveAbrirAposAtualizacao({ ...base, autenticado: false }), false);
  assert.equal(dados.get(CHAVE_POS_ATUALIZACAO), '1');
  assert.equal(deveAbrirAposAtualizacao(base), true);
  assert.equal(deveAbrirAposAtualizacao(base), false);
  dados.set(CHAVE_POS_ATUALIZACAO, '1');
  assert.equal(deveAbrirAposAtualizacao({ ...base, releaseVisivel: release([]) }), false);
});

test('aviso de atualização montado no layout, com paleta quente', () => {
  assert.match(ler('src/components/AppLayout/AppLayout.jsx'), /<AtualizacaoBanner \/>/);
  assert.match(ler('src/components/NovidadesModal/AtualizacaoBanner.jsx'), /!atualizacaoDisponivel \|\| atualizando \|\| avisoDispensado/);
  for (const arquivo of ['NovidadesModal.css', 'AtualizacaoOverlay.css']) {
    assert.doesNotMatch(ler(`src/components/NovidadesModal/${arquivo}`), /#312e81|#1e293b|rgba\(129, 140, 248/);
  }
});

test('produção não mostra prévia nem verificação manual, nem para o perfil dev', () => {
  assert.equal(podeUsarControlesDevAtualizacao({ isDev: false, perfil: 'dev' }), false);
  assert.equal(podeUsarControlesDevAtualizacao({ isDev: false, perfil: 'admin' }), false);
  assert.equal(podeUsarControlesDevAtualizacao({ isDev: undefined }), false);
  assert.equal(podeUsarControlesDevAtualizacao({ isDev: true }), true);
  assert.match(ler('src/contexts/AtualizacoesContext.jsx'), /podeUsarControlesDevAtualizacao\(\{ isDev: import\.meta\.env\.DEV \}\)/);
  // Os dois botões ficam dentro de blocos condicionados ao controle de desenvolvimento.
  const modal = ler('src/components/NovidadesModal/NovidadesModal.jsx');
  assert.match(modal, /\{podeSimular && \(\s*<div className="novidades__verificar">/);
  assert.match(modal, /\{podeSimular && \(\s*<button[^>]*novidades__botao--discreto/);
});
