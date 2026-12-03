// Envio otimista da FluirIA, sem React, para poder ser testado no Node.

/** Mensagens que o servidor já recebeu: só elas entram no histórico enviado à IA. */
export const mensagensEnviadas = (mensagens) => mensagens.filter((item) => !item.pendente && !item.falhou);

/** Sessão reaberta: um envio interrompido não pode ficar "pensando" para sempre. */
export const restaurarPendentes = (mensagens) => mensagens.map(({ pendente, ...item }) => (pendente ? { ...item, falhou: true } : item));

const marcar = (mensagens, id, marcas) => mensagens.map((item) => {
  if (item.id !== id) return item;
  const limpo = { ...item };
  delete limpo.pendente;
  delete limpo.falhou;
  return { ...limpo, ...marcas };
});

/**
 * Mostra a mensagem na hora e só depois espera a API.
 * `novaTentativa` é o que a falha anterior devolveu: reaproveita a mesma bolha, sem duplicar.
 * Devolve `{ resposta }`, `{ falha, erro }` ou `{ cancelado }`.
 */
export async function enviarOtimista({ bolha, texto, foto, mensagens, novaTentativa, chamarApi, atualizar, limparCompositor, cancelado }) {
  const mensagem = novaTentativa ? novaTentativa.mensagem : texto;
  const anexo = novaTentativa ? novaTentativa.foto : foto;
  const id = novaTentativa ? novaTentativa.id : bolha.id;
  const historico = mensagensEnviadas(mensagens.filter((item) => item.id !== id));

  if (novaTentativa) atualizar((atuais) => marcar(atuais, id, { pendente: true }));
  else {
    atualizar((atuais) => [...atuais, { ...bolha, pendente: true }]);
    limparCompositor();
  }

  try {
    const resposta = await chamarApi({ mensagem, foto: anexo, historico });
    if (cancelado()) return { cancelado: true };
    atualizar((atuais) => marcar(atuais, id, {}));
    return { resposta };
  } catch (erro) {
    if (cancelado()) return { cancelado: true };
    atualizar((atuais) => marcar(atuais, id, { falhou: true }));
    return { erro, falha: { id, mensagem, foto: anexo } };
  }
}
