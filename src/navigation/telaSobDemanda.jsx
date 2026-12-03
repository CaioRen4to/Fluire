import { lazy, useState } from 'react';

/**
 * Tela carregada sob demanda. `precarregar()` baixa o chunk antes de navegar; já baixado,
 * a tela monta sem passar pelo fallback (a View Transition captura o conteúdo certo).
 */
export default function telaSobDemanda(importar) {
  let pronta = null;
  let promessa = null;
  const precarregar = () => {
    promessa ??= importar().then(
      (modulo) => { pronta = modulo.default; return modulo; },
      (erro) => { promessa = null; throw erro; },
    );
    return promessa;
  };
  const Preguicosa = lazy(precarregar);

  function Tela(props) {
    // Escolhido uma vez por montagem: trocar de tipo depois remontaria a tela e perderia o estado.
    const [Escolhida] = useState(() => pronta || Preguicosa);
    return <Escolhida {...props} />;
  }
  Tela.precarregar = precarregar;
  return Tela;
}
