// Cache curto em memória para leituras, com deduplicação de pedidos em andamento.
// Puro (recebe a busca de fora) para rodar em `node --test`.

export function criarCacheLeitura({ ttl = 60_000, agora = Date.now } = {}) {
  const entradas = new Map();
  let versao = 0;

  return {
    /** Muda a cada invalidação: quem guarda cópia própria dos dados compara para saber se envelheceu. */
    versao: () => versao,

    obter(chave, buscar, { forcar = false } = {}) {
      const atual = entradas.get(chave);
      // `em === 0`: ainda em andamento, então os pedidos iguais compartilham a mesma promessa.
      if (!forcar && atual && (atual.em === 0 || agora() - atual.em < ttl)) return atual.promessa;
      const entrada = { em: 0, promessa: null };
      entradas.set(chave, entrada);
      entrada.promessa = Promise.resolve().then(buscar).then(
        (dados) => {
          // Invalidado ou substituído durante o voo: entrega a quem pediu, mas não guarda.
          if (entradas.get(chave) === entrada) entrada.em = agora();
          return dados;
        },
        (erro) => {
          // Falha nunca fica guardada.
          if (entradas.get(chave) === entrada) entradas.delete(chave);
          throw erro;
        },
      );
      return entrada.promessa;
    },

    /** Sem filtro apaga tudo; com filtro, só as chaves que passam. */
    invalidar(filtro) {
      versao += 1;
      if (!filtro) {
        entradas.clear();
        return;
      }
      [...entradas.keys()].filter(filtro).forEach((chave) => entradas.delete(chave));
    },
  };
}
