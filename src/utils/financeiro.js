const LIMITE_VALOR_API_CENTAVOS = 999999999999;
const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function hojeEmSaoPaulo() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valor = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valor.year}-${valor.month}-${valor.day}`;
}

export function mesAtualEmSaoPaulo() {
  return hojeEmSaoPaulo().slice(0, 7);
}

function mesValido(mes) {
  return typeof mes === 'string' && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}

export function adicionarMeses(mes, quantidade) {
  if (!mesValido(mes) || !Number.isSafeInteger(quantidade)) return '';
  const [ano, numeroMes] = mes.split('-').map(Number);
  const indice = ano * 12 + numeroMes - 1 + quantidade;
  const novoAno = Math.floor(indice / 12);
  if (novoAno < 1 || novoAno > 9999) return '';
  return `${String(novoAno).padStart(4, '0')}-${String(indice % 12 + 1).padStart(2, '0')}`;
}

export function rotuloMes(mes) {
  if (!mesValido(mes)) return mes || 'Mês';
  const data = new Date(`${mes}-01T12:00:00Z`);
  const texto = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(data);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function rotuloMesCurto(mes) {
  if (!mesValido(mes)) return mes || 'Mês';
  const data = new Date(`${mes}-01T12:00:00Z`);
  const mesAbreviado = new Intl.DateTimeFormat('pt-BR', {
    month: 'short',
    timeZone: 'UTC',
  }).format(data).replace('.', '');
  const anoCurto = mes.slice(2, 4);
  const capitalizado = mesAbreviado.charAt(0).toUpperCase() + mesAbreviado.slice(1);
  return `${capitalizado}/${anoCurto}`;
}

export function partesDataCivil(valor) {
  if (!valor) return null;
  const texto = String(valor).trim();
  const correspondencia = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (correspondencia) {
    const [, ano, mes, dia] = correspondencia;
    const dataCivil = new Date(`${ano}-${mes}-${dia}T00:00:00Z`);
    if (
      !mesValido(`${ano}-${mes}`)
      || Number.isNaN(dataCivil.getTime())
      || dataCivil.getUTCDate() !== Number(dia)
      || Number.isNaN(new Date(texto).getTime())
    ) return null;
    // Datas civis da API mantêm seu dia, mesmo quando chegam em ISO com fuso.
    return { ano, mes, dia };
  }

  // Flask também serializa colunas DATE como datas RFC em GMT.
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  return {
    ano: String(data.getUTCFullYear()).padStart(4, '0'),
    mes: String(data.getUTCMonth() + 1).padStart(2, '0'),
    dia: String(data.getUTCDate()).padStart(2, '0'),
  };
}

export function formatarDataCivil(valor) {
  const partes = partesDataCivil(valor);
  return partes ? `${partes.dia}/${partes.mes}/${partes.ano}` : '—';
}

export function mesDaDataCivil(valor) {
  const partes = partesDataCivil(valor);
  return partes ? `${partes.ano}-${partes.mes}` : '';
}

export function centavosDe(valor) {
  if (typeof valor !== 'number' && typeof valor !== 'string') return null;
  if (typeof valor === 'number' && !Number.isFinite(valor)) return null;

  let texto = String(valor).trim().replace(/^R\$\s*/, '');
  if (texto.includes(',')) {
    if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(texto)) return null;
    texto = texto.replace(/\./g, '').replace(',', '.');
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(texto)) return null;

  const negativo = texto.startsWith('-');
  const [inteiro, decimal = ''] = (negativo ? texto.slice(1) : texto).split('.');
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, '0'));
  if (!Number.isSafeInteger(centavos)) return null;
  return negativo && centavos !== 0 ? -centavos : centavos;
}

function decimalDeCentavos(centavos) {
  const sinal = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  return `${sinal}${Math.floor(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}

export function valorParaApi(valor) {
  const centavos = centavosDe(valor);
  if (centavos == null || Math.abs(centavos) > LIMITE_VALOR_API_CENTAVOS) return null;
  return decimalDeCentavos(centavos);
}

export function formatarMoeda(valor) {
  const centavos = centavosDe(valor);
  return formatadorMoeda.format((centavos ?? 0) / 100);
}

export function formatarCentavos(centavos) {
  const seguro = Number.isSafeInteger(centavos) ? centavos : 0;
  return formatadorMoeda.format(seguro / 100);
}

export function valorParaCampo(valor) {
  const centavos = centavosDe(valor);
  return centavos == null ? '' : decimalDeCentavos(centavos);
}

export function limitesVinculo(vinculo, mesAtual = mesAtualEmSaoPaulo()) {
  const inicio = mesDaDataCivil(vinculo?.inicio_em);
  const fim = mesDaDataCivil(vinculo?.fim_em);
  const min = inicio > mesAtual ? inicio : mesAtual;
  const max = fim;
  const podeAlterar = Boolean(
    inicio
    && mesValido(mesAtual)
    && (!vinculo?.fim_em || fim)
    && (!fim || min <= fim)
    && vinculo?.situacao !== 'encerrado'
    && vinculo?.situacao !== 'cancelado',
  );
  return { min, max, podeAlterar };
}

export function calcularKpisResumo(resumo = [], metadados = null) {
  const lista = Array.isArray(resumo) ? resumo : [];
  let entradasRealizadasCentavos = 0;
  let saidasRealizadasCentavos = 0;
  let saldoRealizadoCentavos = 0;
  let saldoProjetadoCentavos = 0;
  let mensalidadesEmAbertoCentavos = 0;
  let pagamentosRecebidosCentavos = 0;
  let entradasPrevistasCentavos = 0;
  let saidasPrevistasCentavos = 0;

  for (const item of lista) {
    entradasRealizadasCentavos += centavosDe(item?.entradas_realizadas) ?? 0;
    saidasRealizadasCentavos += centavosDe(item?.saidas_realizadas) ?? 0;
    saldoRealizadoCentavos += centavosDe(item?.saldo_realizado) ?? 0;
    saldoProjetadoCentavos += centavosDe(item?.saldo_projetado) ?? 0;
    mensalidadesEmAbertoCentavos += centavosDe(item?.mensalidades_em_aberto) ?? 0;
    pagamentosRecebidosCentavos += centavosDe(item?.pagamentos_recebidos) ?? 0;
    entradasPrevistasCentavos += centavosDe(item?.entradas_previstas) ?? 0;
    saidasPrevistasCentavos += centavosDe(item?.saidas_previstas) ?? 0;
  }

  const variacoes = metadados?.variacao_periodo_anterior && typeof metadados.variacao_periodo_anterior === 'object'
    ? metadados.variacao_periodo_anterior
    : null;

  const semMovimentacoes = (
    entradasRealizadasCentavos === 0
    && saidasRealizadasCentavos === 0
    && entradasPrevistasCentavos === 0
    && saidasPrevistasCentavos === 0
    && mensalidadesEmAbertoCentavos === 0
  );

  return {
    entradasRealizadasCentavos,
    saidasRealizadasCentavos,
    saldoRealizadoCentavos,
    saldoProjetadoCentavos,
    mensalidadesEmAbertoCentavos,
    pagamentosRecebidosCentavos,
    entradasPrevistasCentavos,
    saidasPrevistasCentavos,
    entradasRealizadasTexto: formatarCentavos(entradasRealizadasCentavos),
    saidasRealizadasTexto: formatarCentavos(saidasRealizadasCentavos),
    saldoRealizadoTexto: formatarCentavos(saldoRealizadoCentavos),
    saldoProjetadoTexto: formatarCentavos(saldoProjetadoCentavos),
    mensalidadesEmAbertoTexto: formatarCentavos(mensalidadesEmAbertoCentavos),
    variacoes,
    semMovimentacoes,
  };
}

export function montarSerieFluxoCaixa(resumo = []) {
  const lista = Array.isArray(resumo) ? resumo : [];
  return lista.map((item) => {
    const entradasRealizadasCentavos = centavosDe(item?.entradas_realizadas) ?? 0;
    const saidasRealizadasCentavos = centavosDe(item?.saidas_realizadas) ?? 0;
    const saldoRealizadoCentavos = centavosDe(item?.saldo_realizado) ?? 0;
    const entradasPrevistasCentavos = centavosDe(item?.entradas_previstas) ?? 0;
    const saidasPrevistasCentavos = centavosDe(item?.saidas_previstas) ?? 0;
    const saldoProjetadoCentavos = centavosDe(item?.saldo_projetado) ?? 0;
    const pagamentosRecebidosCentavos = centavosDe(item?.pagamentos_recebidos) ?? 0;
    const mensalidadesEmAbertoCentavos = centavosDe(item?.mensalidades_em_aberto) ?? 0;

    const entradasTotaisCentavos = entradasRealizadasCentavos + entradasPrevistasCentavos;
    const saidasTotaisCentavos = saidasRealizadasCentavos + saidasPrevistasCentavos;
    const diferencaSaldoCentavos = saldoProjetadoCentavos - saldoRealizadoCentavos;

    const temRealizado = entradasRealizadasCentavos > 0 || saidasRealizadasCentavos > 0;
    const temPrevisto = entradasPrevistasCentavos > 0 || saidasPrevistasCentavos > 0;

    let natureza = 'vazio';
    let naturezaLabel = 'Sem movimentação';
    if (temRealizado && !temPrevisto) {
      natureza = 'realizado';
      naturezaLabel = 'Realizado';
    } else if (!temRealizado && temPrevisto) {
      natureza = 'previsto';
      naturezaLabel = 'Projetado';
    } else if (temRealizado && temPrevisto) {
      natureza = 'misto';
      naturezaLabel = 'Realizado + projetado';
    }

    const percentualEntradasRealizadas = entradasTotaisCentavos > 0
      ? Math.round((entradasRealizadasCentavos / entradasTotaisCentavos) * 100)
      : 0;
    const percentualSaidasRealizadas = saidasTotaisCentavos > 0
      ? Math.round((saidasRealizadasCentavos / saidasTotaisCentavos) * 100)
      : 0;

    return {
      mes: item?.mes || '',
      mesRotulo: rotuloMes(item?.mes),
      mesCurto: rotuloMesCurto(item?.mes),
      natureza,
      naturezaLabel,
      entradasRealizadasCentavos,
      saidasRealizadasCentavos,
      saldoRealizadoCentavos,
      entradasPrevistasCentavos,
      saidasPrevistasCentavos,
      saldoProjetadoCentavos,
      pagamentosRecebidosCentavos,
      mensalidadesEmAbertoCentavos,
      entradasTotaisCentavos,
      saidasTotaisCentavos,
      diferencaSaldoCentavos,
      entradasRealizadas: entradasRealizadasCentavos / 100,
      saidasRealizadas: saidasRealizadasCentavos / 100,
      saldoRealizado: saldoRealizadoCentavos / 100,
      entradasPrevistas: entradasPrevistasCentavos / 100,
      saidasPrevistas: saidasPrevistasCentavos / 100,
      saldoProjetado: saldoProjetadoCentavos / 100,
      entradasTotais: entradasTotaisCentavos / 100,
      saidasTotais: saidasTotaisCentavos / 100,
      percentualEntradasRealizadas,
      percentualSaidasRealizadas,
    };
  });
}

export function calcularComposicaoEntradas(resumo = []) {
  const lista = Array.isArray(resumo) ? resumo : [];
  let mensalidadesCentavos = 0;
  let totalEntradasCentavos = 0;

  for (const item of lista) {
    mensalidadesCentavos += centavosDe(item?.pagamentos_recebidos) ?? 0;
    totalEntradasCentavos += centavosDe(item?.entradas_realizadas) ?? 0;
  }

  const avulsosCentavos = Math.max(0, totalEntradasCentavos - mensalidadesCentavos);
  const totalBase = mensalidadesCentavos + avulsosCentavos;

  const itens = [
    {
      id: 'mensalidades',
      nome: 'Mensalidades recebidas',
      centavos: mensalidadesCentavos,
      valor: mensalidadesCentavos / 100,
      valorTexto: formatarCentavos(mensalidadesCentavos),
      percentual: totalBase > 0 ? Math.round((mensalidadesCentavos / totalBase) * 100) : 0,
    },
    {
      id: 'avulsos',
      nome: 'Lançamentos avulsos',
      centavos: avulsosCentavos,
      valor: avulsosCentavos / 100,
      valorTexto: formatarCentavos(avulsosCentavos),
      percentual: totalBase > 0 ? Math.round((avulsosCentavos / totalBase) * 100) : 0,
    },
  ];

  return {
    totalCentavos: totalBase,
    totalTexto: formatarCentavos(totalBase),
    vazio: totalBase <= 0,
    itens,
  };
}

export function calcularRankingSaidasRealizadas(lancamentos = []) {
  const lista = Array.isArray(lancamentos) ? lancamentos : [];
  const agrupado = new Map();
  let totalCentavos = 0;

  for (const item of lista) {
    if (item?.tipo !== 'saida' || item?.situacao !== 'realizado') continue;
    const centavos = centavosDe(item?.valor) ?? 0;
    if (centavos <= 0) continue;

    const descricaoOriginal = String(item?.descricao || 'Saída sem descrição').trim() || 'Saída sem descrição';
    const chave = descricaoOriginal.toLocaleLowerCase('pt-BR');
    const dataRef = item?.realizado_em || item?.data_prevista || '';

    totalCentavos += centavos;
    const existente = agrupado.get(chave);
    if (existente) {
      existente.centavos += centavos;
      existente.quantidade += 1;
      if (dataRef && (!existente.ultimaData || dataRef > existente.ultimaData)) {
        existente.ultimaData = dataRef;
      }
    } else {
      agrupado.set(chave, {
        id: chave,
        descricao: descricaoOriginal,
        centavos,
        quantidade: 1,
        ultimaData: dataRef,
      });
    }
  }

  const itens = Array.from(agrupado.values())
    .sort((a, b) => b.centavos - a.centavos || a.descricao.localeCompare(b.descricao, 'pt-BR'))
    .map((item) => ({
      ...item,
      valor: item.centavos / 100,
      valorTexto: formatarCentavos(item.centavos),
      percentual: totalCentavos > 0 ? Math.round((item.centavos / totalCentavos) * 100) : 0,
    }));

  return {
    totalCentavos,
    totalTexto: formatarCentavos(totalCentavos),
    vazio: totalCentavos <= 0 || itens.length === 0,
    itens,
  };
}
