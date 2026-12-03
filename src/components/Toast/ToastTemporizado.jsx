import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { tempoRestante } from '../../utils/movimento';
import './ToastTemporizado.css';

// Toast com barra regressiva; hover ou foco pausam o tempo e a barra.
// Monte com uma `key` por mensagem para reiniciar a contagem.
export default function ToastTemporizado({ duracao, onFim, className, children }) {
  const [sobre, setSobre] = useState(false);
  const [focado, setFocado] = useState(false);
  const pausado = sobre || focado;
  const restante = useRef(duracao);
  const terminar = useEffectEvent(() => onFim());

  useEffect(() => {
    if (pausado) return undefined;
    const inicio = Date.now();
    const timer = setTimeout(() => terminar(), restante.current);
    return () => {
      clearTimeout(timer);
      restante.current = tempoRestante(restante.current, inicio, Date.now());
    };
  }, [pausado]);

  return (
    <div
      className={`${className} toast-temporizado${pausado ? ' toast-temporizado--pausado' : ''}`}
      role="status"
      aria-live="polite"
      tabIndex={0}
      onMouseEnter={() => setSobre(true)}
      onMouseLeave={() => setSobre(false)}
      onFocus={() => setFocado(true)}
      onBlur={() => setFocado(false)}
    >
      {children}
      <span aria-hidden="true" className="toast-temporizado__barra" style={{ animationDuration: `${duracao}ms` }} />
    </div>
  );
}
