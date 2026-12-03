// Markdown leve das respostas da FluirIA, só em dados: quem desenha é o React, que escapa todo texto.

const TRECHO = /`([^`\n]+)`|\*\*(?=\S)([\s\S]*?\S)\*\*|(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?![\w*])/g;

/** Texto → [{ tipo: 'texto'|'codigo'|'negrito'|'italico', texto | filhos }] */
export function formatarTrechos(texto) {
  const partes = [];
  // Um ** sem par não aparece cru na tela.
  const solto = (pedaco) => { const limpo = pedaco.replaceAll('**', ''); if (limpo) partes.push({ tipo: 'texto', texto: limpo }); };
  let fim = 0;
  for (const achado of texto.matchAll(TRECHO)) {
    solto(texto.slice(fim, achado.index));
    const [tudo, codigo, negrito, italico] = achado;
    if (codigo !== undefined) partes.push({ tipo: 'codigo', texto: codigo });
    else partes.push({ tipo: negrito !== undefined ? 'negrito' : 'italico', filhos: formatarTrechos(negrito ?? italico) });
    fim = achado.index + tudo.length;
  }
  solto(texto.slice(fim));
  return partes;
}

const TITULO = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
const MARCADOR = /^(\s*)[-*•]\s+(.*)$/;
const NUMERO = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;

/** Texto → blocos: titulo, paragrafo (com linhas), lista (marcadores ou numerada) e codigo. */
export function formatarRespostaIA(texto) {
  const blocos = [];
  let aberto = null;
  let cerca = null;
  const abrir = (bloco) => { blocos.push(bloco); aberto = bloco; return bloco; };

  for (const linha of String(texto ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(linha)) {
      if (cerca) cerca = null;
      else { cerca = abrir({ tipo: 'codigo', linhas: [] }); }
      aberto = null;
      continue;
    }
    if (cerca) { cerca.linhas.push(linha); continue; }
    if (!linha.trim() || /^\s*([-*_])\1{2,}\s*$/.test(linha)) { aberto = null; continue; }

    const titulo = linha.match(TITULO);
    if (titulo) { abrir({ tipo: 'titulo', trechos: formatarTrechos(titulo[1]) }); aberto = null; continue; }

    const numero = linha.match(NUMERO);
    const marcador = numero ? null : linha.match(MARCADOR);
    if (numero || marcador) {
      const [recuo, conteudo] = numero ? [numero[1], numero[3]] : [marcador[1], marcador[2]];
      const sub = recuo.length >= 2;
      const ordenada = Boolean(numero);
      // Um subitem fica dentro da lista que já está aberta, mesmo que o marcador mude.
      if (aberto?.tipo !== 'lista' || (!sub && aberto.ordenada !== ordenada)) {
        abrir({ tipo: 'lista', ordenada, inicio: numero ? Number(numero[2]) : 1, itens: [] });
      }
      aberto.itens.push({ sub, linhas: [formatarTrechos(conteudo)] });
      continue;
    }

    if (aberto?.tipo === 'lista' && /^\s{2,}/.test(linha)) { aberto.itens.at(-1).linhas.push(formatarTrechos(linha.trim())); continue; }
    if (aberto?.tipo !== 'paragrafo') abrir({ tipo: 'paragrafo', linhas: [] });
    aberto.linhas.push(formatarTrechos(linha.trim()));
  }
  return blocos;
}

/** Versão sem marcas, para copiar e colar em qualquer lugar. */
export function textoSimples(texto) {
  const juntar = (trechos) => trechos.map((t) => (t.filhos ? juntar(t.filhos) : t.texto)).join('');
  return formatarRespostaIA(texto).map((bloco) => {
    if (bloco.tipo === 'titulo') return juntar(bloco.trechos);
    if (bloco.tipo === 'codigo') return bloco.linhas.join('\n');
    if (bloco.tipo === 'paragrafo') return bloco.linhas.map(juntar).join('\n');
    let numero = bloco.inicio;
    return bloco.itens.map((item) => {
      const prefixo = item.sub ? '  - ' : bloco.ordenada ? `${numero++}. ` : '- ';
      return prefixo + item.linhas.map(juntar).join('\n  ');
    }).join('\n');
  }).join('\n\n');
}
