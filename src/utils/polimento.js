// Cálculos puros da Onda 3 (anel do plano e comparador Antes/Depois). Testáveis com `node --test`.

const DIA_MS = 86_400_000;

function diaUtc(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DIA_MS : null;
}

/** Avanço do período do plano (datas civis, `fim` incluso). `null` sem datas coerentes. */
export function progressoDoPlano(inicio, fim, hoje) {
  const [i, f, h] = [diaUtc(inicio), diaUtc(fim), diaUtc(hoje)];
  if (i === null || f === null || h === null || f < i) return null;
  const total = f - i + 1;
  const decorridos = Math.min(total, Math.max(0, h - i));
  const diasRestantes = Math.max(0, f - h);
  const situacao = h < i ? 'Ainda não começou' : h > f ? 'Período encerrado'
    : diasRestantes === 0 ? 'Termina hoje' : `${diasRestantes === 1 ? 'Falta 1 dia' : `Faltam ${diasRestantes} dias`}`;
  return { percentual: Math.round((decorridos / total) * 100), diasRestantes, situacao };
}

export const limitarPercentual = (valor) => (Number.isFinite(valor) ? Math.min(100, Math.max(0, Math.round(valor))) : 50);

/** Posição do ponteiro dentro da moldura, em %. */
export function percentualDoPonteiro(clientX, esquerda, largura) {
  return largura > 0 ? limitarPercentual(((clientX - esquerda) / largura) * 100) : 50;
}

/** Nova posição pela tecla (padrão de slider), ou `null` para teclas que não são do controle. */
export function percentualDaTecla(atual, tecla, passo = 5) {
  const destino = {
    ArrowLeft: atual - passo,
    ArrowDown: atual - passo,
    ArrowRight: atual + passo,
    ArrowUp: atual + passo,
    PageDown: atual - passo * 4,
    PageUp: atual + passo * 4,
    Home: 0,
    End: 100,
  }[tecla];
  return destino === undefined ? null : limitarPercentual(destino);
}

/** Fotos existentes em todas as avaliações, da mais antiga para a mais nova. */
export function fotosComparaveis(avaliacoes = []) {
  return avaliacoes
    .flatMap((av) => [
      av.possui_foto_antes && { chave: `${av.id}:antes`, avaliacaoId: av.id, tipo: 'antes', data: av.data_foto_antes || av.data_avaliacao },
      av.possui_foto_depois && { chave: `${av.id}:depois`, avaliacaoId: av.id, tipo: 'depois', data: av.data_foto_depois || av.data_avaliacao },
    ].filter(Boolean))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || a.avaliacaoId - b.avaliacaoId || a.tipo.localeCompare(b.tipo));
}
