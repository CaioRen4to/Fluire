import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montarRegistros } from '../src/services/historicoRegistros.js';

const criacao = '2026-09-17T15:20:48.525691';
const edicao = '2026-09-17T15:20:49.525691';
const usuarios = { 16: 'Caio', 27: 'Ana' };

for (const entidade of ['aluno', 'aula']) {
  function listar(metadados = {}, mapa = usuarios) {
    const dados = {
      id: 9, nome: 'Teste', created_at: criacao, created_by: 16,
      updated_at: criacao, updated_by: null, ...metadados,
    };
    if (entidade === 'aluno') return montarRegistros([dados], [], mapa);
    return montarRegistros([], [{
      id: dados.id, nome: dados.nome,
      horarioInicio: '08:00:00', horarioFim: '09:00:00',
      createdAt: dados.created_at, createdBy: dados.created_by,
      updatedAt: dados.updated_at, updatedBy: dados.updated_by,
    }], mapa);
  }

  test(`${entidade}: cadastro com updated_at inicial gera somente criação`, () => {
    const registros = listar();
    assert.equal(registros.length, 1);
    assert.equal(registros[0].acao, 'criacao');
    assert.equal(registros[0].criadoPor, 'Caio');
    assert.equal(registros[0].entidade, entidade);
  });

  test(`${entidade}: edição preserva criação original e mostra o autor da alteração`, () => {
    const antes = listar()[0];
    const depois = listar({ updated_at: edicao, updated_by: '27' });
    assert.deepEqual(depois.map((r) => r.acao), ['atualizacao', 'criacao']);
    assert.equal(depois[0].atualizadoPor, 'Ana');
    assert.equal(depois[0].dataAtualizacao.getTime(), new Date(edicao).getTime());
    assert.deepEqual(depois[1], antes);
  });

  test(`${entidade}: updated_by preserva edição com a mesma data da criação`, () => {
    const registros = listar({ updated_by: 16 });
    assert.equal(registros.length, 2);
    assert.equal(registros.find((r) => r.acao === 'atualizacao').atualizadoPor, 'Caio');
  });

  test(`${entidade}: edição posterior sem autor não atribui ação ao usuário logado`, () => {
    const registros = listar({ updated_at: edicao });
    assert.equal(registros.length, 2);
    assert.equal(registros[0].atualizadoPor, 'Não informado');
  });

  test(`${entidade}: timestamp anterior ou inválido não cria alteração fictícia`, () => {
    for (const data of ['2026-09-16T10:00:00', 'invalida', null]) {
      assert.deepEqual(listar({ updated_at: data }).map((r) => r.acao), ['criacao']);
    }
  });

  test(`${entidade}: somente id não inventa criação ou data atual`, () => {
    assert.deepEqual(listar({
      created_at: null, created_by: null, updated_at: null, updated_by: null,
    }), []);
  });

  test(`${entidade}: metadados incompletos mantêm autor e deixam data desconhecida`, () => {
    const registros = listar({ created_at: 'invalida', updated_at: null, updated_by: 27 });
    assert.equal(registros.length, 2);
    assert.equal(registros[0].dataCriacao, null);
    const atualizacao = registros.find((r) => r.acao === 'atualizacao');
    assert.equal(atualizacao.dataAtualizacao, null);
    assert.equal(atualizacao.atualizadoPor, 'Ana');
    assert.equal(listar({}, {})[0].criadoPor, 'Não informado');
  });
}

test('ordena alunos e aulas pela data da ação antes de aplicar o limite', () => {
  const registros = montarRegistros(
    [{ nome: 'Aluno', created_at: criacao, created_by: 16, updated_at: criacao }],
    [{ nome: 'Aula', createdAt: edicao, createdBy: 27, updatedAt: edicao }],
    usuarios, 1,
  );
  assert.equal(registros.length, 1);
  assert.equal(registros[0].entidade, 'aula');
  assert.equal(registros[0].acao, 'criacao');
});

test('inclui registros de exclusão da auditoria para alunos e aulas com usuário e data', () => {
  const dataExclusao = '2026-09-18T10:00:00.000Z';
  const auditoria = [
    {
      id: 1,
      entidade: 'aluno',
      acao: 'exclusao',
      entidade_id: 10,
      titulo: 'Aluno Removido',
      subtitulo: 'aluno@fluire.com',
      usuario_id: 16,
      usuario_nome: 'Caio',
      criado_em: dataExclusao,
    },
    {
      id: 2,
      entidade: 'aula',
      acao: 'exclusao',
      entidade_id: 20,
      titulo: 'Pilates Sexta',
      subtitulo: '14:00 - 15:00',
      usuario_id: null,
      usuario_nome: null,
      criado_em: '2026-09-18T11:00:00.000Z',
    },
  ];

  const registros = montarRegistros([], [], usuarios, 10, auditoria);
  assert.equal(registros.length, 2);
  assert.equal(registros[0].acao, 'exclusao');
  assert.equal(registros[0].titulo, 'Pilates Sexta');
  assert.equal(registros[0].deletadoPor, 'Não informado');
  assert.equal(registros[1].acao, 'exclusao');
  assert.equal(registros[1].titulo, 'Aluno Removido');
  assert.equal(registros[1].deletadoPor, 'Caio');
  assert.equal(registros[1].dataExclusao.toISOString(), dataExclusao);
});

test('ordena exclusões cronologicamente junto com criações e edições', () => {
  const exclusaoRecente = '2026-09-19T10:00:00.000Z';
  const auditoria = [
    {
      id: 3,
      entidade: 'aluno',
      acao: 'exclusao',
      titulo: 'Aluno Mais Recente',
      criado_em: exclusaoRecente,
      usuario_nome: 'Caio',
    },
  ];
  const registros = montarRegistros(
    [{ nome: 'Aluno Antigo', created_at: criacao, created_by: 16, updated_at: criacao }],
    [],
    usuarios,
    5,
    auditoria,
  );
  assert.equal(registros.length, 2);
  assert.equal(registros[0].acao, 'exclusao');
  assert.equal(registros[0].titulo, 'Aluno Mais Recente');
  assert.equal(registros[1].acao, 'criacao');
});
