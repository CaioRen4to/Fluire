import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORICO_PADRAO,
  normalizarHistoricoFicha,
  criarEstadoInicialFicha,
  comprimirImagemParaBase64,
} from '../src/utils/avaliacoesUtils.js';

test('HISTORICO_PADRAO possui todas as chaves exigidas pela Ficha de Avaliação', () => {
  assert.deepEqual(HISTORICO_PADRAO, {
    doenca_cardiaca: false,
    has: false,
    diabetes: false,
    doenca_neurologica: false,
    qual_neurologica: '',
    outra: '',
  });
});

test('normalizarHistoricoFicha converte flags booleanas e textos com segurança', () => {
  const norm = normalizarHistoricoFicha({
    has: 1,
    doenca_neurologica: true,
    qual_neurologica: ' Enxaqueca ',
  });
  assert.equal(norm.has, true);
  assert.equal(norm.diabetes, false);
  assert.equal(norm.doenca_neurologica, true);
  assert.equal(norm.qual_neurologica, 'Enxaqueca');
});

test('criarEstadoInicialFicha popula todos os blocos da ficha oficial da Fluire', () => {
  const ficha = criarEstadoInicialFicha(
    {
      sexo: 'F',
      idade: 29,
      qp: 'Dor cervical',
      eva: 4,
      historico_familiar: { diabetes: true },
    },
    '2026-11-04'
  );
  assert.equal(ficha.data_avaliacao, '2026-11-04');
  assert.equal(ficha.sexo, 'F');
  assert.equal(ficha.idade, 29);
  assert.equal(ficha.qp, 'Dor cervical');
  assert.equal(ficha.eva, 4);
  assert.equal(ficha.historico_familiar.diabetes, true);
  assert.equal(ficha.historico_pessoal.has, false);
});

test('comprimirImagemParaBase64 retorna null quando nenhum arquivo é enviado', async () => {
  const resultado = await comprimirImagemParaBase64(null);
  assert.equal(resultado, null);
});
