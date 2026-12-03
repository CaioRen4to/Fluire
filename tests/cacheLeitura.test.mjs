import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { criarCacheLeitura } from '../src/services/cacheLeitura.js';

const dados = new Map();
globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: (k) => dados.delete(k) };
const { default: api, clearSession, getCacheado, invalidarCache, setSession } = await import('../src/services/api.js');

let pedidos = [];
let falhar = false;
api.defaults.adapter = async (config) => {
  pedidos.push(`${config.method} ${config.url} ${JSON.stringify(config.params || {})}`);
  await new Promise((resolve) => setImmediate(resolve));
  if (falhar) throw Object.assign(new Error('rede'), { config });
  return { data: [{ n: pedidos.length }], status: 200, headers: {}, config };
};
const gets = () => pedidos.filter((p) => p.startsWith('get ')).length;
const zerar = () => { invalidarCache(); pedidos = []; falhar = false; };

test('pedidos iguais em voo viram um só; depois vem do cache, em cópia', async () => {
  zerar();
  const [a, b] = await Promise.all([getCacheado('/alunos'), getCacheado('/alunos')]);
  assert.equal(gets(), 1);
  a.data[0].n = 999;
  assert.equal(b.data[0].n, 1);
  assert.equal((await getCacheado('/alunos')).data[0].n, 1);
  assert.equal(gets(), 1);
  await getCacheado('/alunos', { params: { x: 1 } });
  assert.equal(gets(), 2);
});

test('forcar ignora o cache; falha não é guardada', async () => {
  zerar();
  await getCacheado('/alunos');
  await getCacheado('/alunos', { forcar: true });
  assert.equal(gets(), 2);
  invalidarCache(['/alunos']);
  falhar = true;
  await assert.rejects(getCacheado('/alunos'));
  falhar = false;
  await getCacheado('/alunos');
  assert.equal(gets(), 4);
});

test('toda mutação invalida, com sucesso ou erro', async () => {
  for (const metodo of ['post', 'put', 'patch', 'delete']) {
    for (const erro of [false, true]) {
      zerar();
      await getCacheado('/alunos');
      falhar = erro;
      await api[metodo]('/qualquer').catch(() => {});
      falhar = false;
      await getCacheado('/alunos');
      assert.equal(gets(), 2, `${metodo} erro=${erro}`);
    }
  }
});

test('leitura em voo durante a mutação não fica guardada', async () => {
  zerar();
  const antiga = getCacheado('/alunos');
  await api.post('/pagamento');
  await antiga;
  await getCacheado('/alunos');
  assert.equal(gets(), 2);
});

test('logout e troca de usuário apagam o cache', async () => {
  zerar();
  setSession('token-a', 1);
  await getCacheado('/alunos');
  clearSession();
  await getCacheado('/alunos');
  setSession('token-b', 2);
  await getCacheado('/alunos');
  assert.equal(gets(), 3);
});

test('o cache expira pelo TTL', async () => {
  let agora = 1000;
  let buscas = 0;
  const cache = criarCacheLeitura({ ttl: 60_000, agora: () => agora });
  const buscar = () => { buscas += 1; return buscas; };
  assert.equal(await cache.obter('k', buscar), 1);
  agora += 59_000;
  assert.equal(await cache.obter('k', buscar), 1);
  agora += 2_000;
  assert.equal(await cache.obter('k', buscar), 2);
});

test('telas sob demanda, ficha filtrando por aluno e só as fontes usadas', () => {
  const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');
  const rotas = ler('src/navigation/AppNavigator.jsx');
  assert.equal(rotas.match(/telaSobDemanda\(\(\) => import\(/g).length, 11);
  assert.doesNotMatch(rotas, /import \w+Screen from/);
  assert.match(ler('src/screens/DetalheAluno/DetalheAlunoScreen.jsx'), /frequenciaService\.listar\(\{ alunoId: alunoIdInt \}\)/);
  assert.doesNotMatch(ler('index.html'), /Material\+Icons\+Round/);
});
