import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  agruparItensPorCategoria, chaveVersaoVista, compararVersoes, deveAbrirNovidadesAutomaticamente,
  ehRotaPublica, filtrarHistoricoPorPerfil, filtrarReleasePorPerfil, gravarVersaoVista,
  lerVersaoVista, podeSimularAtualizacao, versaoRemotaMaisNova, versaoValida,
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

test('abre automaticamente só logado, em rota privada, versão nova e com itens visíveis', () => {
  const base = {
    autenticado: true, pathname: '/dashboard', versaoAtual: '1.5.0', versaoVista: '1.4.0', releaseVisivel: release([aberto]),
  };
  assert.equal(deveAbrirNovidadesAutomaticamente(base), true);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, versaoVista: null }), true);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, versaoVista: '1.5.0' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, autenticado: false }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, pathname: '/login' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, pathname: '/reagendar/abc' }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, releaseVisivel: release([]) }), false);
  assert.equal(deveAbrirNovidadesAutomaticamente({ ...base, releaseVisivel: null }), false);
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

test('detecção de versão remota e prévia só para dev/ambiente local', () => {
  assert.equal(versaoRemotaMaisNova('1.5.0', '1.5.1'), true);
  assert.equal(versaoRemotaMaisNova('1.5.0', '1.5.0'), false);
  assert.equal(versaoRemotaMaisNova('1.5.0', 'lixo'), false);
  assert.equal(podeSimularAtualizacao({ emDesenvolvimento: false, perfil: 'admin' }), false);
  assert.equal(podeSimularAtualizacao({ emDesenvolvimento: false, perfil: 'professor' }), false);
  assert.equal(podeSimularAtualizacao({ emDesenvolvimento: false, perfil: 'dev' }), true);
  assert.equal(podeSimularAtualizacao({ emDesenvolvimento: true, perfil: 'admin' }), true);
});

test('changelog: versão do package.json existe, é válida e itens têm categoria conhecida', () => {
  const { version } = JSON.parse(ler('package.json'));
  assert.equal(version, '1.5.0');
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
