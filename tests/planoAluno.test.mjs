import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PLANO_VAZIO,
  abasDoAluno,
  montarCorpoNovoAluno,
  montarPlano,
  podeGerirPlanos,
  validarPlano,
} from '../src/utils/planoAluno.js';

const FORM = { planoId: '3', mes: '2026-12', dia: '10' };
const ALUNO = { nome: 'Pessoa Fictícia', email: 'p@exemplo.test', telefone: '' };

test('sem plano selecionado: não há bloco nem erro, mesmo com mês e dia preenchidos', () => {
  for (const form of [PLANO_VAZIO, { ...FORM, planoId: '' }, { ...FORM, planoId: '  ' }, undefined]) {
    assert.deepEqual(montarPlano(form, '2026-11'), { plano: null, erro: '' });
  }
});

test('plano válido vira inteiros e inicio_em no dia 01; limites 1 e 28 são aceitos', () => {
  assert.deepEqual(montarPlano(FORM, '2026-11'), {
    plano: { plano_id: 3, inicio_em: '2026-12-01', dia_vencimento: 10 },
    erro: '',
  });
  for (const dia of ['1', '28']) {
    assert.equal(montarPlano({ ...FORM, dia }).plano.dia_vencimento, Number(dia));
  }
});

test('dia de vencimento inválido (0, 29, 31, vazio, decimal, texto) é barrado', () => {
  for (const dia of ['0', '29', '31', '', '10.5', '-1', '1e1', 'dez']) {
    const { plano, erro } = montarPlano({ ...FORM, dia });
    assert.equal(plano, null, dia);
    assert.match(erro, /entre os dias 1 e 28/, dia);
  }
});

test('inicio_em fora do dia 01 ou mal formado é barrado', () => {
  const base = { plano_id: 3, dia_vencimento: 10 };
  for (const inicio of ['2026-12-02', '2026-12-31', '2026-13-01', '2026-00-01', '0000-01-01', '2026-12', '01/12/2026', '', null]) {
    assert.match(validarPlano({ ...base, inicio_em: inicio }), /dia 01/, String(inicio));
  }
  assert.equal(validarPlano({ ...base, inicio_em: '2026-12-01' }), '');
  assert.match(montarPlano({ ...FORM, mes: '' }).erro, /dia 01/);
});

test('plano_id precisa ser inteiro positivo e não string', () => {
  for (const id of [0, -1, 1.5, '3', NaN, undefined]) {
    assert.match(validarPlano({ plano_id: id, inicio_em: '2026-12-01', dia_vencimento: 10 }), /plano ativo/, String(id));
  }
});

test('mês anterior ao mínimo é barrado; o próprio mês mínimo passa', () => {
  assert.match(montarPlano({ ...FORM, mes: '2026-10' }, '2026-11').erro, /atual ou um mês futuro/);
  assert.equal(montarPlano({ ...FORM, mes: '2026-11' }, '2026-11').erro, '');
});

test('corpo do POST /alunos só leva "plano" quando ele existe', () => {
  const sem = montarCorpoNovoAluno({ ...ALUNO, plano: null }, 7);
  assert.equal('plano' in sem, false);
  assert.deepEqual(sem, { ...ALUNO, usuario_logado_id: 7 });

  const plano = montarPlano(FORM).plano;
  assert.deepEqual(montarCorpoNovoAluno({ ...ALUNO, plano }, null), { ...ALUNO, plano });
});

test('abas de plano: só dev e admin, nos dois modais', () => {
  for (const perfil of ['dev', 'admin', ' ADMIN ']) {
    assert.deepEqual(abasDoAluno({ perfil }, 'criar').map((a) => a.rotulo), ['Dados do aluno', 'Plano (opcional)']);
    assert.deepEqual(abasDoAluno({ perfil }, 'editar').map((a) => a.rotulo), ['Dados do aluno', 'Planos']);
  }
});

test('fail-closed: professor, perfil nulo ou inválido e usuário ausente não veem plano', () => {
  for (const usuario of [{ perfil: 'professor' }, { perfil: null }, { perfil: 'root' }, {}, null, undefined]) {
    assert.equal(podeGerirPlanos(usuario), false, JSON.stringify(usuario));
    for (const modo of ['criar', 'editar']) {
      assert.deepEqual(abasDoAluno(usuario, modo).map((a) => a.id), ['dados']);
    }
  }
});
