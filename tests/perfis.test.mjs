import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PERFIS,
  mensagemAcessoNegado,
  mensagemErroCadastro,
  normalizarPerfil,
  normalizarUsuarioSessao,
  rotuloPerfil,
  temAcesso,
} from '../src/services/authService.js';
import {
  EhElegivelComoProfessor,
  normalizarPerfilUsuario,
  perfisCriaveisPor,
  podeGerenciarConta,
  validarCadastroProfessor,
} from '../src/services/usuariosService.js';

test('normaliza os três perfis válidos (admin, professor e dev)', () => {
  assert.equal(normalizarPerfil('admin'), PERFIS.ADMIN);
  assert.equal(normalizarPerfil('PROFESSOR'), PERFIS.PROFESSOR);
  assert.equal(normalizarPerfil('  dev '), PERFIS.DEV);

  const sessao = normalizarUsuarioSessao({ id: 7, nome: 'Carla', email: 'carla@fluire.com', perfil: 'professor' });
  assert.equal(sessao.perfil, 'professor');
});

test('fail-closed: perfil ausente ou inválido vira null, nunca admin', () => {
  for (const valor of [null, undefined, '', '   ', 'desconhecido', 'root', 'administrador', 1, {}, ['admin2']]) {
    assert.equal(normalizarPerfil(valor), null, String(valor));
  }
  assert.equal(normalizarUsuarioSessao({ id: 7, nome: 'Sem perfil' }).perfil, null);
  assert.equal(normalizarUsuarioSessao({ id: 7, tipo_usuario: 1 }).perfil, null);
});

test('fail-closed: rotas e menus restritos são negados sem perfil válido', () => {
  const restrito = ['admin', 'dev'];
  for (const perfil of [null, undefined, '', 'desconhecido']) {
    assert.equal(temAcesso(perfil, restrito), false, String(perfil));
    assert.equal(temAcesso(perfil, ['dev']), false, String(perfil));
    assert.equal(temAcesso(perfil, undefined), true, 'rota livre');
  }
  assert.equal(temAcesso('professor', restrito), false);
  assert.equal(temAcesso('ADMIN', restrito), true);
  assert.equal(temAcesso('dev', restrito), true);
});

test('/cadastro é exclusiva do dev', () => {
  assert.equal(temAcesso('dev', ['dev']), true);
  assert.equal(temAcesso('admin', ['dev']), false);
  assert.equal(temAcesso('professor', ['dev']), false);
});

test('rótulo do perfil e mensagem de acesso negado', () => {
  assert.equal(rotuloPerfil('dev'), 'Desenvolvedor');
  assert.equal(rotuloPerfil('admin'), 'Administrador');
  assert.equal(rotuloPerfil('professor'), 'Professor');
  assert.equal(rotuloPerfil(null), 'Papel não informado');
  assert.equal(rotuloPerfil('x'), 'Papel não informado');
  assert.match(mensagemAcessoNegado('professor'), /perfil de Professor não tem acesso/);
  assert.match(mensagemAcessoNegado(null), /identificar o papel/);
});

test('cadastro: 403 vira mensagem amigável; outros erros mantêm o texto da API', () => {
  assert.match(mensagemErroCadastro(403, 'Forbidden'), /não tem permissão para criar administradores/);
  assert.equal(mensagemErroCadastro(400, 'Email já cadastrado'), 'Email já cadastrado');
  assert.equal(mensagemErroCadastro(undefined, ''), 'Erro ao criar conta');
});

test('elegibilidade de professor: admin e professor são elegíveis; dev nunca é elegível para aulas/turmas', () => {
  assert.equal(EhElegivelComoProfessor({ id: 1, nome: 'Ana', perfil: 'admin' }), true);
  assert.equal(EhElegivelComoProfessor({ id: 2, nome: 'Paulo', perfil: 'professor' }), true);
  assert.equal(EhElegivelComoProfessor({ id: 3, nome: 'Diego', perfil: 'dev' }), false);
  assert.equal(EhElegivelComoProfessor({ id: 4, nome: 'Dev Upper', perfil: 'DEV' }), false);
});

test('validação do cadastro dedicado de professor exige nome, e-mail válido e senha', () => {
  assert.equal(validarCadastroProfessor({ nome: '', email: 'a@b.com', senha: '123' }).valido, false);
  assert.equal(validarCadastroProfessor({ nome: 'Ana', email: 'invalido', senha: '123' }).valido, false);
  assert.equal(validarCadastroProfessor({ nome: 'Ana', email: 'ana@fluire.com', senha: '   ' }).valido, false);

  const curta = validarCadastroProfessor({ nome: 'Ana', email: 'ana@fluire.com', senha: '1234567' });
  assert.equal(curta.valido, false);
  assert.equal(curta.campo, 'senha');
  assert.match(curta.erro, /8 caracteres/);

  const ok = validarCadastroProfessor({ nome: '  Ana Prof ', email: ' ana@fluire.com ', senha: '12345678' });
  assert.equal(ok.valido, true);
  assert.equal(ok.nome, 'Ana Prof');
  assert.equal(ok.email, 'ana@fluire.com');
});

test('hierarquia: só dev pode criar admin; admin cria apenas professor', () => {
  assert.deepEqual(perfisCriaveisPor('dev'), ['admin', 'professor']);
  assert.deepEqual(perfisCriaveisPor('admin'), ['professor']);
  assert.deepEqual(perfisCriaveisPor('professor'), ['professor']);
  assert.deepEqual(perfisCriaveisPor(undefined), ['professor']);
});

test('hierarquia: quem pode alterar perfil ou acesso de uma conta (mesma regra do backend)', () => {
  const dev = { id: 3, perfil: 'dev' };
  const admin = { id: 1, perfil: 'admin' };
  const outroAdmin = { id: 5, perfil: 'admin' };
  const professor = { id: 2, perfil: 'professor' };

  assert.equal(podeGerenciarConta(admin, professor), true);
  assert.equal(podeGerenciarConta(admin, outroAdmin), false);
  assert.equal(podeGerenciarConta(admin, admin), false);
  assert.equal(podeGerenciarConta(admin, dev), false);
  assert.equal(podeGerenciarConta(dev, outroAdmin), true);
  assert.equal(podeGerenciarConta(dev, professor), true);
  assert.equal(podeGerenciarConta(professor, { id: 9, perfil: 'professor' }), false);
  assert.equal(podeGerenciarConta(null, professor), false);
});

test('normaliza perfil de usuário na listagem e preserva compatibilidade com tipo_usuario legado', () => {
  assert.equal(normalizarPerfilUsuario('admin', null), 'admin');
  assert.equal(normalizarPerfilUsuario('professor', null), 'professor');
  assert.equal(normalizarPerfilUsuario('dev', null), 'dev');
  assert.equal(normalizarPerfilUsuario(null, 2), 'professor');
  assert.equal(normalizarPerfilUsuario(null, '2'), 'professor');
  assert.equal(normalizarPerfilUsuario(null, 1), 'admin');
});

test('auditoria é só de admin e dev na rota, no menu lateral e na barra inferior', () => {
  for (const arquivo of ['navigation/AppNavigator.jsx', 'components/SideMenu/SideMenu.jsx', 'components/BottomNav/BottomNav.jsx']) {
    const linha = readFileSync(new URL(`../src/${arquivo}`, import.meta.url), 'utf8').split('\n').find((l) => l.includes("path: '/historico'"));
    const perfis = [...(linha.match(/perfis: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1]);
    assert.deepEqual(['professor', null, 'admin', 'dev'].map((perfil) => temAcesso(perfil, perfis)), [false, false, true, true], arquivo);
  }
});
