import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { destinoComTransicao } from '../../utils/movimento';

// Cliques em links internos trocam de tela com a View Transitions API.
// Sem suporte ou com movimento reduzido, o link segue normal (fallback: animação do conteúdo em CSS).
export default function TransicaoDeTelas() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    const aoClicar = (evento) => {
      if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const link = evento.target.closest?.('a[href]');
      const destino = link && destinoComTransicao({ evento, link, origem: window.location.origin, caminhoAtual: pathname });
      if (!destino) return;
      evento.preventDefault();
      const raiz = document.documentElement;
      const limpar = () => raiz.classList.remove('vt-ativa');
      try {
        raiz.classList.add('vt-ativa');
        const transicao = document.startViewTransition(() => flushSync(() => { navigate(destino); }));
        transicao.ready.catch(() => {});
        transicao.finished.then(limpar, limpar);
      } catch {
        // Erro síncrono da API: o clique já foi interceptado, então navega sem transição.
        limpar();
        navigate(destino);
      }
    };
    document.addEventListener('click', aoClicar, true);
    return () => document.removeEventListener('click', aoClicar, true);
  }, [navigate, pathname]);

  return null;
}
