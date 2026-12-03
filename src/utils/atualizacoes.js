// Regras puras de novidades e atualizações: versão, filtro por perfil e abertura automática.
// Sem React nem APIs do navegador, para rodar em `node --test`.
import { normalizarPerfil } from '../services/authService.js';

export const CATEGORIAS = [
  { id: 'novidade', titulo: 'Novidades', icone: 'auto_awesome' },
  { id: 'melhoria', titulo: 'Melhorias', icone: 'trending_up' },
  { id: 'correcao', titulo: 'Correções', icone: 'build' },
];

const ROTAS_PUBLICAS = ['/login', '/recuperar-senha', '/validar-codigo', '/reagendar', '/r/'];

function partesDaVersao(versao) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(versao ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function versaoValida(versao) {
  return partesDaVersao(versao) !== null;
}

// -1 | 0 | 1. Versão inválida conta como 0.0.0.
export function compararVersoes(a, b) {
  const pa = partesDaVersao(a) ?? [0, 0, 0];
  const pb = partesDaVersao(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

// Item sem `perfis` vale para todos; com `perfis`, só para esses. Perfil desconhecido só vê o aberto.
function itemVisivel(item, perfil) {
  if (!Array.isArray(item.perfis) || item.perfis.length === 0) return true;
  return item.perfis.includes(normalizarPerfil(perfil));
}

export function filtrarReleasePorPerfil(release, perfil) {
  if (!release) return null;
  const itens = (release.itens ?? []).filter((item) => itemVisivel(item, perfil));
  return { ...release, itens };
}

export function filtrarHistoricoPorPerfil(changelog, perfil) {
  return [...(changelog ?? [])]
    .sort((a, b) => compararVersoes(b.versao, a.versao))
    .map((release) => filtrarReleasePorPerfil(release, perfil))
    .filter((release) => release.itens.length > 0);
}

export function agruparItensPorCategoria(itens) {
  return CATEGORIAS
    .map((categoria) => ({ ...categoria, itens: (itens ?? []).filter((item) => item.categoria === categoria.id) }))
    .filter((grupo) => grupo.itens.length > 0);
}

export function ehRotaPublica(pathname) {
  const caminho = String(pathname ?? '');
  return ROTAS_PUBLICAS.some((rota) => (rota.endsWith('/') ? caminho.startsWith(rota) : caminho === rota || caminho.startsWith(`${rota}/`)));
}

// Abre sozinho uma vez: logado, rota privada, versão nova e algo a mostrar para o perfil.
export function deveAbrirNovidadesAutomaticamente({ autenticado, pathname, versaoAtual, versaoVista, releaseVisivel }) {
  if (!autenticado || ehRotaPublica(pathname)) return false;
  if (!releaseVisivel || releaseVisivel.itens.length === 0) return false;
  if (!versaoValida(versaoAtual)) return false;
  return !versaoValida(versaoVista) || compararVersoes(versaoAtual, versaoVista) > 0;
}

export function chaveVersaoVista(base, usuarioId) {
  return `${base}:${usuarioId ?? 'anonimo'}`;
}

export function lerVersaoVista(storage, chave) {
  try {
    return storage?.getItem(chave) ?? null;
  } catch {
    return null;
  }
}

export function gravarVersaoVista(storage, chave, versao) {
  try {
    storage?.setItem(chave, versao);
    return true;
  } catch {
    return false;
  }
}

export function versaoRemotaMaisNova(versaoAtual, remota) {
  return versaoValida(remota) && compararVersoes(remota, versaoAtual) > 0;
}

// "Prévia de atualização" e "Verificar atualizações": só no ambiente de desenvolvimento.
// Em produção ninguém vê, nem o perfil dev.
export function podeUsarControlesDevAtualizacao({ isDev }) {
  return isDev === true;
}

// Animação de "Atualizar agora": micro-etapas e duração (curta com movimento reduzido).
export const ETAPAS_ATUALIZACAO = ['Preparando atualização...', 'Aplicando novidades...', 'Reiniciando o Fluire...'];
export const DURACAO_ATUALIZACAO_MS = 2000;
export const DURACAO_ATUALIZACAO_REDUZIDA_MS = 700;

// Nova build publicada: versão mais nova ou, em produção, outro `builtAt` (redeploy).
// No dev o version.json é carimbado a cada início do servidor, então só a versão conta.
export function buildRemotaNova({ versaoAtual, builtAtAtual, remota, emProducao }) {
  if (!remota || !versaoValida(remota.version)) return false;
  if (versaoRemotaMaisNova(versaoAtual, remota.version)) return true;
  if (!emProducao || !builtAtAtual || typeof remota.builtAt !== 'string' || !remota.builtAt) return false;
  return remota.builtAt !== builtAtAtual;
}

// Flags de sessão: reabrir as novidades após atualizar e adiar o aviso.
export const CHAVE_POS_ATUALIZACAO = 'fluire_novidades_pos_update';
export const CHAVE_AVISO_DISPENSADO = 'fluire_aviso_atualizacao_dispensado';

export function consumirFlagPosAtualizacao(storage) {
  try {
    if (storage?.getItem(CHAVE_POS_ATUALIZACAO) !== '1') return false;
    storage.removeItem(CHAVE_POS_ATUALIZACAO);
    return true;
  } catch {
    return false;
  }
}

// Depois de atualizar, as novidades abrem mesmo que a versão já tenha sido vista.
// Rota pública ou sem login não consome a flag; perfil sem itens visíveis não abre.
export function deveAbrirAposAtualizacao({ autenticado, pathname, releaseVisivel, storage }) {
  if (!autenticado || ehRotaPublica(pathname)) return false;
  if (!consumirFlagPosAtualizacao(storage)) return false;
  return Boolean(releaseVisivel && releaseVisivel.itens.length > 0);
}
