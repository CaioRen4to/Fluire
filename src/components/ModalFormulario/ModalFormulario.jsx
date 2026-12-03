import { useId, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import animarSaida from '../../utils/animarSaida';
import './ModalFormulario.css';

/**
 * ModalFormulario
 * 
 * Props:
 *  - titulo: string
 *  - aberto: boolean
 *  - onFechar: () => void
 *  - children: conteúdo rolável do formulário (sem o botão de submit)
 *  - rodape: ReactNode — botão de submit ou ações fixas no rodapé (SEMPRE visíveis)
 */
export default function ModalFormulario({ titulo, aberto, onFechar, children, rodape, ocupado = false, iconeFechar }) {
  const titleId = useId();
  const fechar = () => { if (!ocupado) onFechar(); };
  const ref = useOverlay(aberto, fechar);

  useLayoutEffect(() => {
    if (!aberto) return undefined;
    const overlay = ref.current?.parentElement;
    return () => animarSaida(overlay);
  }, [aberto, ref]);

  if (!aberto) return null;

  return createPortal(
    <div className="modal-overlay" onClick={fechar}>
      <div ref={ref} className="modal-content" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={ocupado} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id={titleId} className="modal-titulo">{titulo}</h2>
          <button type="button" className="modal-fechar" aria-label="Fechar janela" onClick={fechar} disabled={ocupado}>
            {iconeFechar || <span aria-hidden="true" className="material-icons">close</span>}
          </button>
        </div>

        {/* Região rolável — apenas o body */}
        <div className="modal-body">
          {children}
        </div>

        {/* Footer fixo — botão de submit sempre visível */}
        {rodape && (
          <div className="modal-footer">
            {rodape}
          </div>
        )}
      </div>
    </div>, document.body
  );
}
