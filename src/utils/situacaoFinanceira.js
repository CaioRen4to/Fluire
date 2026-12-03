const MESES_POR_JANELA = 4;
const JANELAS_RETROSPECTIVAS = 3;

function mesISOComDeslocamento(referenciaISO, deslocamento) {
  const match = String(referenciaISO || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return null;

  const data = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + deslocamento, 1));
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function iniciosJanelasFinanceiras(referenciaISO) {
  const primeiroInicio = -(MESES_POR_JANELA * JANELAS_RETROSPECTIVAS - 1);
  return Array.from(
    { length: JANELAS_RETROSPECTIVAS },
    (_, indice) => mesISOComDeslocamento(
      referenciaISO,
      primeiroInicio + indice * MESES_POR_JANELA,
    ),
  ).filter(Boolean);
}

export function valorEmCentavos(valor) {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? Math.round(valor * 100) : 0;
  }

  const texto = String(valor ?? '').trim().replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(texto)) return 0;
  return Math.round(Number(texto) * 100);
}

export function situacaoFinanceiraDoAluno(mensalidades, alunoId, hojeISO) {
  const doAluno = (Array.isArray(mensalidades) ? mensalidades : []).filter(
    (mensalidade) => String(mensalidade?.aluno_id) === String(alunoId),
  );

  if (doAluno.length === 0) {
    return {
      codigo: 'sem-plano',
      rotulo: 'Sem plano',
      descricao: 'Nenhuma mensalidade gerada',
      quantidadeVencidas: 0,
      saldoVencidoCentavos: 0,
    };
  }

  const vencidas = doAluno.filter((mensalidade) => {
    const saldo = valorEmCentavos(mensalidade.saldo);
    if (saldo <= 0 || mensalidade.status_pagamento === 'pago') return false;
    return mensalidade.status_pagamento === 'vencido'
      || Boolean(hojeISO && mensalidade.vencimento && mensalidade.vencimento < hojeISO);
  });

  if (vencidas.length > 0) {
    const saldoVencidoCentavos = vencidas.reduce(
      (total, mensalidade) => total + valorEmCentavos(mensalidade.saldo),
      0,
    );
    return {
      codigo: 'inadimplente',
      rotulo: 'Inadimplente',
      descricao: `${vencidas.length} ${vencidas.length === 1 ? 'mensalidade vencida' : 'mensalidades vencidas'}`,
      quantidadeVencidas: vencidas.length,
      saldoVencidoCentavos,
    };
  }

  const proximaEmAberto = doAluno
    .filter((mensalidade) => valorEmCentavos(mensalidade.saldo) > 0)
    .sort((a, b) => String(a.vencimento || '').localeCompare(String(b.vencimento || '')))[0];

  return {
    codigo: 'em-dia',
    rotulo: 'Em dia',
    descricao: proximaEmAberto ? 'Sem pagamentos vencidos' : 'Mensalidades quitadas',
    quantidadeVencidas: 0,
    saldoVencidoCentavos: 0,
  };
}

export function planoAtualDoAluno(mensalidades, alunoId, hojeISO) {
  const mesAtual = String(hojeISO || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(mesAtual)) return null;

  const mensalidadeAtual = (Array.isArray(mensalidades) ? mensalidades : [])
    .filter((mensalidade) => (
      String(mensalidade?.aluno_id) === String(alunoId)
      && String(mensalidade?.competencia || '').slice(0, 7) === mesAtual
      && mensalidade?.plano_nome
    ))
    .sort((a, b) => String(b.vencimento || '').localeCompare(String(a.vencimento || '')))[0];

  if (!mensalidadeAtual) return null;

  return {
    id: mensalidadeAtual.plano_id,
    nome: mensalidadeAtual.plano_nome,
    valorCentavos: valorEmCentavos(mensalidadeAtual.valor),
    vencimento: mensalidadeAtual.vencimento || null,
    competencia: mensalidadeAtual.competencia || mesAtual,
    statusPagamento: mensalidadeAtual.status_pagamento || 'pendente',
  };
}

export function removerMensalidadesDuplicadas(respostas) {
  const unicas = new Map();
  for (const resposta of Array.isArray(respostas) ? respostas : []) {
    const mensalidades = Array.isArray(resposta?.mensalidades) ? resposta.mensalidades : [];
    for (const mensalidade of mensalidades) {
      if (mensalidade?.id != null) unicas.set(String(mensalidade.id), mensalidade);
    }
  }
  return [...unicas.values()];
}

/**
 * Para a ficha do aluno, a partir de GET .../mensalidades/abertas:
 * `proxima` = parcela futura quando o mês atual não tem cobrança em aberto;
 * `planoFuturo` = plano a mostrar quando não há mensalidade no mês atual.
 */
export function proximaParcelaEPlanoFuturo(mensalidadesRecentes, resposta, alunoId, hojeISO) {
  const atual = planoAtualDoAluno(mensalidadesRecentes, alunoId, hojeISO);
  const futuras = (Array.isArray(resposta?.mensalidades) ? resposta.mensalidades : [])
    .filter((item) => item?.futura === true && valorEmCentavos(item.saldo) > 0)
    .sort((a, b) => String(a.vencimento || '').localeCompare(String(b.vencimento || '')));
  const proxima = (!atual || atual.statusPagamento === 'pago') ? futuras[0] || null : null;

  let planoFuturo = null;
  if (!atual) {
    const vinculo = resposta?.ultimo_vinculo;
    const vigente = Boolean(vinculo)
      && !['cancelado', 'encerrado'].includes(vinculo.situacao)
      && (!vinculo.fim_em || String(vinculo.fim_em).slice(0, 10) >= String(hojeISO));
    if (futuras[0] || vigente) {
      planoFuturo = {
        nome: futuras[0]?.plano_nome || vinculo?.plano_nome || 'Plano contratado',
        inicio: futuras[0]?.competencia || vinculo?.inicio_em || null,
      };
    }
  }
  return { proxima, planoFuturo };
}
