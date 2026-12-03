import { useEffect, useRef } from 'react';
import './ConfirmacaoSucesso.css';

// Check desenhado em SVG. Monte somente depois da resposta de sucesso da API.
// `decorativo`: só o desenho, quando a tela já anuncia o resultado e cuida do foco.
export default function ConfirmacaoSucesso({ mensagem, decorativo = false }) {
  const ref = useRef(null);
  useEffect(() => { if (!decorativo) ref.current?.focus(); }, [decorativo]);
  return (
    <div ref={ref} className="confirmacao-sucesso" role={decorativo ? undefined : 'status'} tabIndex={decorativo ? undefined : -1}>
      <svg viewBox="0 0 52 52" aria-hidden="true" focusable="false">
        <circle cx="26" cy="26" r="24" pathLength="1" />
        <path d="M15 27l8 8 15-17" pathLength="1" />
      </svg>
      {mensagem && <p>{mensagem}</p>}
    </div>
  );
}
