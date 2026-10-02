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
