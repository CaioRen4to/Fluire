// Regras puras de movimento: contagem animada, elegibilidade de View Transition e esqueletos.
export const DURACAO_CONTAGEM_MS = 420; // espelha --dur-slow

// Valor exibido no instante `progresso` (0 a 1), com desaceleração. No fim é exatamente `para`.
export function valorContagem(de, para, progresso) {
  if (progresso >= 1) return para;
  const p = Math.max(0, progresso);
  return Math.round(de + (para - de) * (1 - (1 - p) ** 3));
}

// Devolve o destino quando o clique num link interno deve virar transição; senão, null.
export function destinoComTransicao({ evento, link, origem, caminhoAtual }) {
  if (evento.defaultPrevented || evento.button !== 0) return null;
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return null;
  if (!link?.href || (link.target && link.target !== '_self') || link.hasAttribute?.('download') || Boolean(link.download)) return null;
  let url;
  try {
    url = new URL(link.href, origem);
  } catch {
    return null;
  }
  if (url.origin !== origem || url.pathname === caminhoAtual) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export const ESQUELETOS = {
  alunos: { linhas: 5 },
  aulas: { linhas: 4 },
  mensalidades: { linhas: 5 },
  lancamentos: { linhas: 5 },
  planos: { linhas: 3 },
  painel: { linhas: 2 },
};

// O sino só balança se surgiu, desde a última consulta completa, um aviso ainda não visto.
export function deveBalancarSino(anteriores, atuais, vistas = []) {
  if (!anteriores) return false;
  const conhecidas = new Set([...anteriores, ...vistas]);
  return atuais.some((chave) => !conhecidas.has(chave));
}

// Ids que passaram de não pago para pago entre duas listas de mensalidades.
export function idsRecemPagos(anteriores, atuais) {
  const abertas = new Set((anteriores ?? []).filter((m) => m.status_pagamento !== 'pago').map((m) => m.id));
  return new Set((atuais ?? []).filter((m) => m.status_pagamento === 'pago' && abertas.has(m.id)).map((m) => m.id));
}

// Fração ocupada da turma, entre 0 e 1.
export function fracaoLotacao(total, capacidade) {
  if (!(capacidade > 0) || !(total > 0)) return 0;
  return Math.min(1, total / capacidade);
}

// Sentido do slide ao trocar de dia (datas AAAA-MM-DD).
export function direcaoDoDia(anterior, atual) {
  if (!anterior || anterior === atual) return '';
  return atual > anterior ? 'proximo' : 'anterior';
}

// Tempo que resta de um toast depois de uma pausa.
export function tempoRestante(restante, inicio, agora) {
  return Math.max(0, restante - (agora - inicio));
}

export const ESPERA_CHECK_MS = 900;
