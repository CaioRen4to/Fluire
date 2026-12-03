import { useEffect, useRef, useState } from 'react';
import { DURACAO_CONTAGEM_MS, valorContagem } from '../../utils/movimento';

const semMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Conta até o valor uma vez; re-render com o mesmo valor não recomeça.
// O leitor de tela recebe só o valor final. <bdi> evita herdar os estilos de `span` dos cartões.
export default function NumeroAnimado({ valor, formatar = String }) {
  const [exibido, setExibido] = useState(() => (semMovimento() ? valor : 0));
  const atual = useRef(exibido);

  useEffect(() => {
    // NaN nunca é igual a si mesmo: sem esta guarda a contagem não terminaria.
    if (!Number.isFinite(valor)) return undefined;
    const de = Number.isFinite(atual.current) ? atual.current : 0;
    if (atual.current === valor) return undefined;
    const duracao = semMovimento() ? 0 : DURACAO_CONTAGEM_MS;
    let inicio;
    let quadro = requestAnimationFrame(function passo(agora) {
      inicio ??= agora;
      const proximo = valorContagem(de, valor, duracao ? (agora - inicio) / duracao : 1);
      atual.current = proximo;
      setExibido(proximo);
      if (proximo !== valor) quadro = requestAnimationFrame(passo);
    });
    return () => cancelAnimationFrame(quadro);
  }, [valor]);

  if (!Number.isFinite(valor)) return '—';

  return (
    <>
      <bdi aria-hidden="true">{formatar(exibido)}</bdi>
      <bdi className="leitor-apenas">{formatar(valor)}</bdi>
    </>
  );
}
