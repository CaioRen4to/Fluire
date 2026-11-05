import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LOCAL_API_URL,
  PRODUCTION_API_URL,
  resolveApiUrl,
} from '../src/utils/resolveApiUrl.js';

test('usa o proxy local no desenvolvimento sem configuracao', () => {
  assert.equal(resolveApiUrl(undefined), LOCAL_API_URL);
});

test('preserva caminho relativo configurado para o proxy local', () => {
  assert.equal(resolveApiUrl('/api'), '/api');
  assert.equal(resolveApiUrl('/api/'), '/api');
});

test('usa o dominio estavel em producao sem configuracao', () => {
  assert.equal(
    resolveApiUrl(undefined, { isProduction: true }),
    PRODUCTION_API_URL,
  );
});

test('troca a URL temporaria protegida pelo dominio estavel', () => {
  assert.equal(
    resolveApiUrl(
      'https://backendfluireteste-k15pnkve0-caiorenato083-1387.vercel.app',
      { isProduction: true },
    ),
    PRODUCTION_API_URL,
  );
});

test('normaliza protocolo e barra final de uma URL configurada', () => {
  assert.equal(
    resolveApiUrl('api.exemplo.com/'),
    'https://api.exemplo.com',
  );
});
