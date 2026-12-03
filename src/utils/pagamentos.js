// Regras da baixa de mensalidade, da renovação de plano e dos avisos do contrato financeiro (espelham o backend).
import {
  adicionarMeses, centavosDe, hojeEmSaoPaulo, mesDaDataCivil, rotuloMes,
} from './financeiro.js';

export const DIAS_RETROATIVOS_RECEBIMENTO = 90;

const decimal = (centavos) => `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;

/** Saldo em aberto em centavos; `valor` só vale quando a API não informa `saldo`. */
export function saldoDe(item) {
  return centavosDe(item?.saldo ?? item?.valor) ?? 0;
}

/** Parcela legada já paga em parte (chega como `parcial` ou, se vencida, como `vencido`). */
export function temPagamentoAnterior(item) {
  return saldoDe(item) > 0
    && (item?.status_pagamento === 'parcial' || (centavosDe(item?.valor_pago) ?? 0) > 0);
}

export function somarSaldos(mensalidades = []) {
  return decimal(mensalidades.reduce((soma, item) => soma + saldoDe(item), 0));
}

/** Não existe pagamento parcial: cada alocação é o saldo e o total é a soma deles. */
export function montarPayloadPagamento({ meio, mensalidades = [], observacao, recebidoEm } = {}) {
  if (!mensalidades.length) throw new Error('Selecione ao menos uma mensalidade.');
  if (mensalidades.some((item) => saldoDe(item) <= 0)) {
    throw new Error('Há uma mensalidade sem saldo em aberto. Atualize a lista.');
  }
  return {
    meio: meio || 'pix',
    valor_informado: somarSaldos(mensalidades),
    mensalidades: mensalidades.map((item) => ({
      mensalidade_id: Number(item.id),
      valor_alocado: decimal(saldoDe(item)),
    })),
    observacao: String(observacao ?? '').trim() || null,
    ...(recebidoEm ? { recebido_em: recebidoEm } : {}),
  };
}

export function limitesRecebimento(hoje = hojeEmSaoPaulo()) {
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() - DIAS_RETROATIVOS_RECEBIMENTO);
  return { min: data.toISOString().slice(0, 10), max: hoje };
}

const MENSAGENS_PAGAMENTO = {
  RECEBIDO_EM_FUTURO: 'A data de recebimento não pode ser no futuro.',
  RECEBIDO_EM_MUITO_ANTIGO: `A data de recebimento não pode ter mais de ${DIAS_RETROATIVOS_RECEBIMENTO} dias.`,
  RECEBIDO_EM_INVALIDO: 'A data de recebimento é inválida. Escolha a data no calendário.',
  PAGAMENTO_PARCIAL_NAO_PERMITIDO: 'Não há pagamento parcial. O saldo mudou: feche, confira a mensalidade e registre o valor integral.',
  MENSALIDADE_JA_QUITADA: 'Esta mensalidade já está quitada. Confira a lista atualizada.',
  VALOR_EXCEDE_SALDO: 'O saldo desta mensalidade mudou. Feche, confira a lista atualizada e tente novamente.',
  IDEMPOTENCY_KEY_REUSADA: 'Uma tentativa anterior pode já ter sido registrada com outros dados. Feche e confira a mensalidade antes de tentar de novo.',
};

/** '' quando a data é aceitável (vazia é opcional: o servidor usa o momento atual). */
export function validarRecebidoEm(valor, hoje = hojeEmSaoPaulo()) {
  if (!valor) return '';
  const { min, max } = limitesRecebimento(hoje);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return MENSAGENS_PAGAMENTO.RECEBIDO_EM_INVALIDO;
  if (valor > max) return MENSAGENS_PAGAMENTO.RECEBIDO_EM_FUTURO;
  if (valor < min) return MENSAGENS_PAGAMENTO.RECEBIDO_EM_MUITO_ANTIGO;
  return '';
}

export function mensagemErroPagamento(erro) {
  return MENSAGENS_PAGAMENTO[erro?.codigo] || erro?.message || 'Não foi possível registrar o pagamento.';
}

/** '' só quando dá para afirmar sucesso; num reenvio exige `situacao: confirmado`. */
export function problemaNaRespostaDePagamento(resposta) {
  const situacao = resposta?.situacao;
  if (situacao === 'confirmado' || (!resposta?.replay && !situacao)) return '';
  return `Este pagamento já havia sido enviado e está com a situação "${situacao || 'desconhecida'}". Nenhum novo pagamento foi registrado. Confira a mensalidade.`;
}

export function gerarUuidV4(cripto = globalThis.crypto) {
  if (typeof cripto?.randomUUID === 'function') return cripto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof cripto?.getRandomValues === 'function') cripto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Uma chave estável por operação (card), liberada só depois do sucesso. */
export function criarChavesIdempotencia(gerar = gerarUuidV4) {
  const chaves = new Map();
  return {
    obter(id) {
      if (!chaves.has(id)) chaves.set(id, gerar());
      return chaves.get(id);
    },
    liberar(id) { chaves.delete(id); },
  };
}

/** Mesma conta do backend: mês seguinte ao fim, nunca antes do atual; pula se o vencimento já passou. */
export function inicioPrevistoRenovacao(fimEm, diaVencimento, hoje = hojeEmSaoPaulo()) {
  const mesFim = mesDaDataCivil(fimEm);
  if (!mesFim) return '';
  const diaSeguinte = new Date(`${String(fimEm).slice(0, 10)}T12:00:00Z`);
  diaSeguinte.setUTCDate(diaSeguinte.getUTCDate() + 1);
  let mes = diaSeguinte.getUTCDate() === 1
    ? diaSeguinte.toISOString().slice(0, 7)
    : adicionarMeses(diaSeguinte.toISOString().slice(0, 7), 1);
  const mesAtual = hoje.slice(0, 7);
  if (mes < mesAtual) mes = mesAtual;
  if (mes === mesAtual && Number(diaVencimento) < Number(hoje.slice(8, 10))) mes = adicionarMeses(mes, 1);
  return `${mes}-01`;
}

/** Aviso quando o servidor adiou a 1ª parcela para o mês seguinte. */
export function avisoInicioAjustado(contrato) {
  if (contrato?.inicio_ajustado !== true) return '';
  return `A 1ª parcela foi agendada para ${rotuloMes(mesDaDataCivil(contrato.inicio_em))} porque o vencimento deste mês já passou.`;
}

const MENSAGENS_RENOVACAO = {
  JA_RENOVADO: 'Este plano já foi renovado. A lista de alertas foi atualizada.',
  PLANO_INATIVO: 'O plano está inativo. Vincule o aluno a um plano ativo em "Planos e vínculos".',
  VINCULO_CANCELADO: 'Este vínculo foi cancelado e não pode ser renovado.',
  VINCULO_SEM_FIM: 'Este vínculo não tem data de término para renovar.',
  HA_PARCELAS_ABERTAS: 'Este aluno já tem parcelas em aberto. Quite-as antes de renovar com pagamento.',
  USAR_RENOVACAO: 'O plano atual termina antes do próximo ciclo. Em vez de trocar, use "Renovar" (alerta de plano ou "Registrar pagamento").',
};

export function mensagemErroRenovacao(erro) {
  return MENSAGENS_RENOVACAO[erro?.codigo] || erro?.message || 'Não foi possível renovar o plano.';
}

/** Renovação com pagamento aceita os códigos das duas operações. */
export function mensagemErroAdiantamento(erro) {
  return MENSAGENS_RENOVACAO[erro?.codigo] || MENSAGENS_PAGAMENTO[erro?.codigo]
    || erro?.message || 'Não foi possível renovar e quitar o plano.';
}

/** Falha de rede ou do servidor: não dá para saber se a operação foi gravada. */
export function resultadoIncerto(erro) {
  return Boolean(erro?.cause) && (!erro.status || erro.status >= 500);
}

/** '' quando o último vínculo pode ser renovado; senão, a orientação para a gestão. */
export function situacaoDoUltimoVinculo(vinculo) {
  const contratar = 'Contrate ou troque o plano em "Gerenciar plano" (ficha do aluno) ou em "Planos e vínculos".';
  if (!vinculo || (vinculo.aluno_plano_id ?? vinculo.id) == null) return `Não há plano para renovar. ${contratar}`;
  if (vinculo.plano_ativo === false) return `O plano "${vinculo.plano_nome}" está inativo. ${contratar}`;
  if (vinculo.situacao === 'cancelado') return `O último plano foi cancelado. ${contratar}`;
  if (!vinculo.fim_em) return `O plano atual não tem data de término para renovar. ${contratar}`;
  return '';
}

/** Prévia do próximo ciclo. Quem grava os valores é o servidor; o resto dos centavos fica na última parcela. */
export function previsaoProximoCiclo(vinculo, quitar = 'primeira', hoje = hojeEmSaoPaulo()) {
  const competencia = inicioPrevistoRenovacao(vinculo?.fim_em, vinculo?.dia_vencimento, hoje);
  const duracao = Number(vinculo?.duracao_meses) || 1;
  const opcao = duracao > 1 && quitar === 'todas' ? 'todas' : 'primeira';
  const ciclo = centavosDe(vinculo?.valor_ciclo) ?? 0;
  const dia = Number(vinculo?.dia_vencimento);
  return {
    competencia,
    vencimento: competencia && dia ? `${competencia.slice(0, 8)}${String(dia).padStart(2, '0')}` : '',
    duracao,
    quitar: opcao,
    valor: decimal(opcao === 'todas' ? ciclo : Math.floor(ciclo / duracao)),
  };
}

export function montarRenovacaoComPagamento({ meio, recebidoEm, observacao, quitar } = {}) {
  return {
    pagamento: {
      meio: meio || 'pix',
      quitar: quitar === 'todas' ? 'todas' : 'primeira',
      observacao: String(observacao ?? '').trim() || null,
      ...(recebidoEm ? { recebido_em: recebidoEm } : {}),
    },
  };
}

/** Com bloco `pagamento`, só há sucesso se o servidor confirmar o pagamento (inclusive em reenvio). */
export function problemaNaRenovacaoPaga(contrato) {
  const situacao = contrato?.pagamento?.situacao;
  if (situacao === 'confirmado') return '';
  return `O servidor não confirmou o pagamento (situação: ${situacao || 'não informada'}). Confira o plano e as mensalidades antes de repetir.`;
}

/** Parcela de mês futuro já paga. */
export function pagaAdiantada(item, hoje = hojeEmSaoPaulo()) {
  return item?.status_pagamento === 'pago'
    && (item.futura === true || mesDaDataCivil(item.competencia) > hoje.slice(0, 7));
}
