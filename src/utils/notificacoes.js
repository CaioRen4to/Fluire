// Avisos do sino: quem pode buscar o quê e para onde cada aviso leva. Sem rotas novas no backend.
import { centavosDe, formatarCentavos, formatarDataCivil } from './financeiro.js';
import { podeGerirPlanos } from './planoAluno.js';
import { rotaAgenda, rotaDetalheAula } from './agendaAulas.js';
import { STORAGE_KEYS } from '../constants/storageKeys.js';

const DESTINO_MENSALIDADES = '/financeiro?aba=mensalidades';
const dia = (valor) => String(valor || '').slice(0, 10);

/**
 * Busca só o que o perfil pode ver. Fail-closed: sem perfil válido de admin/dev,
 * nenhuma função financeira é chamada. `falhas` lista as consultas que não responderam.
 */
export async function carregarAvisos(usuario, hoje, servicos) {
  const gestao = podeGerirPlanos(usuario);
  const consultas = {
    aulas: () => servicos.listarAgenda(hoje),
    ...(gestao ? {
      // `meses: 1` + atrasados: o mês atual e tudo o que ficou vencido antes dele.
      mensalidades: () => servicos.listarMensalidades({ inicio: hoje.slice(0, 7), meses: 1, incluirAtrasados: true }),
      alertas: () => servicos.listarAlertasPlanos(30),
    } : {}),
  };
  const nomes = Object.keys(consultas);
  const resultados = await Promise.allSettled(nomes.map((nome) => Promise.resolve().then(consultas[nome])));
  const dados = Object.fromEntries(nomes.map((nome, i) => [nome, resultados[i].status === 'fulfilled' ? resultados[i].value : null]));
  return {
    gestao,
    aulas: dados.aulas?.turmas || [],
    mensalidades: dados.mensalidades?.mensalidades || [],
    alertas: dados.alertas?.alertas || [],
    falhas: nomes.filter((_, i) => resultados[i].status === 'rejected'),
  };
}

function avisosDeAtraso(mensalidades, hoje) {
  const porAluno = new Map();
  for (const item of mensalidades) {
    const saldo = centavosDe(item?.saldo) ?? 0;
    const vencida = item?.status_pagamento === 'vencido' || (dia(item?.vencimento) !== '' && dia(item.vencimento) < hoje);
    if (saldo <= 0 || item.status_pagamento === 'pago' || !vencida) continue;
    const atual = porAluno.get(item.aluno_id) || { alunoId: item.aluno_id, nome: item.aluno_nome, quantidade: 0, saldo: 0, desde: dia(item.vencimento) };
    atual.quantidade += 1;
    atual.saldo += saldo;
    if (dia(item.vencimento) < atual.desde) atual.desde = dia(item.vencimento);
    porAluno.set(item.aluno_id, atual);
  }
  return [...porAluno.values()]
    .sort((a, b) => a.desde.localeCompare(b.desde) || String(a.nome).localeCompare(String(b.nome)))
    .map((aluno) => ({
      id: `atraso-${aluno.alunoId}`,
      titulo: aluno.nome || 'Aluno',
      meta: formatarCentavos(aluno.saldo),
      detalhe: `${aluno.quantidade} ${aluno.quantidade === 1 ? 'mensalidade atrasada' : 'mensalidades atrasadas'} · desde ${formatarDataCivil(aluno.desde)}`,
      destino: `${DESTINO_MENSALIDADES}&alunoId=${encodeURIComponent(aluno.alunoId)}`,
    }));
}

function avisosDePlano(alertas) {
  return alertas.map((item) => {
    const dias = Number(item.dias_restantes);
    const prazo = item.alerta === 'encerrado'
      ? 'encerrado'
      : dias === 0 ? 'vence hoje' : `vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
    return {
      id: `plano-${item.aluno_plano_id}`,
      titulo: item.aluno_nome || 'Aluno',
      meta: formatarDataCivil(item.fim_em),
      detalhe: `${item.plano_nome}: ${prazo}`,
      destino: `/alunos/${encodeURIComponent(item.aluno_id)}`,
    };
  });
}

/** Só as aulas de hoje que ainda não terminaram. */
function avisosDeAula(aulas, hoje, hora) {
  return aulas
    .filter((aula) => aula.ativo !== false && (!aula.horarioFim || aula.horarioFim.slice(0, 5) > hora))
    .sort((a, b) => String(a.horarioInicio).localeCompare(String(b.horarioInicio)))
    .map((aula) => ({
      id: `aula-${aula.id}-${aula.horarioInicio}`,
      // A mesma turma em outro dia é um aviso novo.
      chaveVista: `aula-${aula.id}-${aula.horarioInicio}@${hoje}`,
      titulo: aula.nome || 'Aula',
      meta: String(aula.horarioInicio).slice(0, 5),
      detalhe: `${aula.horarioInicio?.slice(0, 5) <= hora ? 'Em andamento' : 'Hoje'}${aula.horarioFim ? ` · até ${aula.horarioFim.slice(0, 5)}` : ''}`,
      destino: rotaDetalheAula(aula.id, hoje) || '/aulas',
    }));
}

/** Grupos com itens, já filtrados por perfil; `total` é o número do selo no sino. */
export function montarNotificacoes({ gestao = false, mensalidades = [], alertas = [], aulas = [] } = {}, hoje, hora) {
  const grupos = [
    ...(gestao ? [
      { id: 'atrasos', titulo: 'Mensalidades atrasadas', itens: avisosDeAtraso(mensalidades, hoje) },
      { id: 'planos', titulo: 'Planos vencendo ou encerrados', itens: avisosDePlano(alertas) },
    ] : []),
    { id: 'aulas', titulo: 'Aulas de hoje', itens: avisosDeAula(aulas, hoje, hora) },
  ].filter((grupo) => grupo.itens.length > 0);
  return { grupos, total: grupos.reduce((soma, grupo) => soma + grupo.itens.length, 0) };
}

export const ITENS_POR_CATEGORIA_EM_TODAS = 3;

// `fonte` é a consulta de carregarAvisos que alimenta a categoria (para não dizer "tudo em dia" após falha).
export const CATEGORIAS = {
  atrasos: { rotulo: 'Atrasos', titulo: 'Mensalidades atrasadas', icone: 'error_outline', fonte: 'mensalidades' },
  planos: { rotulo: 'Planos', titulo: 'Planos vencendo ou encerrados', icone: 'event_repeat', fonte: 'alertas' },
  aulas: { rotulo: 'Aulas', titulo: 'Aulas de hoje', icone: 'event_available', fonte: 'aulas' },
};

/** Fail-closed: só `gestao === true` tem as abas financeiras; os demais veem apenas Aulas. */
export function montarAbas({ gestao, grupos = [], falhas = [] } = {}) {
  const ids = gestao === true ? ['atrasos', 'planos', 'aulas'] : ['aulas'];
  const abas = ids.map((id) => ({
    id,
    rotulo: CATEGORIAS[id].rotulo,
    total: grupos.find((grupo) => grupo.id === id)?.itens.length || 0,
    falhou: falhas.includes(CATEGORIAS[id].fonte),
  }));
  if (gestao !== true) return abas;
  return [{
    id: 'todas',
    rotulo: 'Todas',
    total: abas.reduce((soma, aba) => soma + aba.total, 0),
    falhou: abas.some((aba) => aba.falhou),
  }, ...abas];
}

/** Aba pedida, se o perfil a tem; senão a primeira permitida. */
export function abaPermitida(abas, pedida) {
  return abas.some((aba) => aba.id === pedida) ? pedida : abas[0].id;
}

/** "Todas" mostra um resumo curto por categoria; cada aba mostra a lista inteira só dela. */
export function secoesDaAba(grupos, abas, abaId) {
  const permitidas = new Set(abas.map((aba) => aba.id));
  return grupos
    .filter((grupo) => permitidas.has(grupo.id) && (abaId === 'todas' || grupo.id === abaId))
    .map((grupo) => ({
      ...grupo,
      total: grupo.itens.length,
      itens: abaId === 'todas' ? grupo.itens.slice(0, ITENS_POR_CATEGORIA_EM_TODAS) : grupo.itens,
    }));
}

/** Link fixo do rodapé. Sem gestão, nunca aponta para o financeiro. */
export function rodapeDaAba(abaId, gestao, hoje) {
  if (gestao !== true || abaId === 'aulas') return { rotulo: 'Ver Agenda de hoje', destino: rotaAgenda(hoje) };
  if (abaId === 'atrasos' || abaId === 'planos') return { rotulo: 'Abrir Mensalidades', destino: DESTINO_MENSALIDADES };
  return { rotulo: 'Ir para Financeiro', destino: '/financeiro' };
}

// ===== Avisos já vistos (só neste aparelho, por usuário) =====
export const chaveVista = (item) => item.chaveVista || item.id;
export const chaveDasVistas = (usuarioId) => `${STORAGE_KEYS.SINO_VISTAS}:${usuarioId ?? 'anonimo'}`;
export const chavesDosAvisos = (grupos = []) => grupos.flatMap((grupo) => grupo.itens.map(chaveVista));
export const contarNaoVistas = (grupos, vistas = []) => {
  const conjunto = new Set(vistas);
  return chavesDosAvisos(grupos).filter((chave) => !conjunto.has(chave)).length;
};
export const marcarVistas = (vistas = [], novas = []) => [...new Set([...vistas, ...novas])];

// Prefixo da chave -> consulta de carregarAvisos que a alimenta.
const FONTE_DO_PREFIXO = { atraso: 'mensalidades', plano: 'alertas', aula: 'aulas' };

/** Esquece o que saiu da lista. Consulta que falhou não apaga nada: a ausência não é confiável. */
export function podarVistas(vistas = [], grupos = [], falhas = []) {
  const atuais = new Set(chavesDosAvisos(grupos));
  return vistas.filter((chave) => atuais.has(chave) || falhas.includes(FONTE_DO_PREFIXO[chave.split('-')[0]]));
}

// Se o storage falhar (modo privado, cota cheia), o estado vale em memória durante a sessão.
const vistasEmMemoria = new Map();

export function lerVistas(storage, chave) {
  if (vistasEmMemoria.has(chave)) return vistasEmMemoria.get(chave);
  try {
    const lista = JSON.parse(storage?.getItem(chave) ?? '[]');
    return Array.isArray(lista) ? lista.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function gravarVistas(storage, chave, vistas) {
  try {
    storage.setItem(chave, JSON.stringify(vistas));
    vistasEmMemoria.delete(chave);
  } catch {
    vistasEmMemoria.set(chave, vistas);
  }
}
