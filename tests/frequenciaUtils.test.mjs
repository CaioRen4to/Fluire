import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getIniciais,
  getAvatarColor,
  formatarHorarioCurto,
  calcularResumoFrequencia,
  calcularAlteracoesNaoSalvas,
  marcarTodosPresenca,
  verificarChamadaPrevia,
} from '../src/utils/frequenciaUtils.js';

test('getIniciais extrai iniciais compostas ou simples', () => {
  assert.equal(getIniciais('Mariana'), 'MA');
  assert.equal(getIniciais('Mariana Silva'), 'MS');
  assert.equal(getIniciais('Caio Renato dos Santos'), 'CS');
  assert.equal(getIniciais(''), '?');
  assert.equal(getIniciais(null), '?');
});

test('getAvatarColor retorna paleta consistente com cores e bordas', () => {
  const p1 = getAvatarColor('1');
  const p2 = getAvatarColor('1');
  assert.deepEqual(p1, p2);
  assert.ok(p1.bg && p1.text && p1.border);
});

test('formatarHorarioCurto remove segundos mantendo HH:mm', () => {
  assert.equal(formatarHorarioCurto('13:00:00'), '13:00');
  assert.equal(formatarHorarioCurto('09:30'), '09:30');
  assert.equal(formatarHorarioCurto(''), '');
});

test('calcularResumoFrequencia calcula presentes, ausentes e pendentes com exatidão', () => {
  const alunos = [
    { id: 1, nome: 'Mariana' },
    { id: 2, nome: 'Mariza' },
    { id: 3, nome: 'João' },
  ];
  const freqs = { '1': 1, '2': 0 }; // 1 presente, 1 ausente, 1 pendente

  const resumo = calcularResumoFrequencia(alunos, freqs);
  assert.equal(resumo.total, 3);
  assert.equal(resumo.presentes, 1);
  assert.equal(resumo.ausentes, 1);
  assert.equal(resumo.pendentes, 1);
  assert.equal(resumo.chamadaConcluida, false);
});

test('calcularAlteracoesNaoSalvas identifica diferenças entre temporárias e salvas', () => {
  const alunos = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const salvas = { '1': 1, '2': 1 };
  const temporarias = { '1': 1, '2': 0, '3': 1 }; // id 2 mudou, id 3 adicionado

  assert.equal(calcularAlteracoesNaoSalvas(alunos, temporarias, salvas), 2);
});

test('marcarTodosPresenca atribui status a todos os alunos da lista', () => {
  const alunos = [{ id: 10 }, { aluno_id: 20 }];
  const todosPresentes = marcarTodosPresenca(alunos, 1);
  assert.deepEqual(todosPresentes, { '10': 1, '20': 1 });
});

test('verificarChamadaPrevia detecta se existem dados prévios gravados', () => {
  assert.equal(verificarChamadaPrevia({}), false);
  assert.equal(verificarChamadaPrevia({ '1': undefined }), false);
  assert.equal(verificarChamadaPrevia({ '1': 1 }), true);
});
