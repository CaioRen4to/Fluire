import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logoFluire from '../../assets/images/logo-icon.webp';
import {
  DURACAO_ATUALIZACAO_MS,
  DURACAO_ATUALIZACAO_REDUZIDA_MS,
  ETAPAS_ATUALIZACAO,
} from '../../utils/atualizacoes';
import './AtualizacaoOverlay.css';

const SAIDA_MS = 250;

export default function AtualizacaoOverlay({ versaoAtual, versaoNova, onConcluir }) {
  const titleId = useId();
  const ref = useRef(null);
  const [etapa, setEtapa] = useState(0);
  const [saindo, setSaindo] = useState(false);
  const [duracao] = useState(() => (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? DURACAO_ATUALIZACAO_REDUZIDA_MS : DURACAO_ATUALIZACAO_MS
  ));
  const concluir = useEffectEvent(() => onConcluir());

  useEffect(() => {
    const passo = duracao / ETAPAS_ATUALIZACAO.length;
    const timers = ETAPAS_ATUALIZACAO.slice(1).map((_, i) => setTimeout(() => setEtapa(i + 1), passo * (i + 1)));
    timers.push(setTimeout(() => setSaindo(true), duracao));
    timers.push(setTimeout(() => concluir(), duracao + SAIDA_MS));
    return () => timers.forEach(clearTimeout);
  }, [duracao]);

  // Durante a atualização, teclado não alcança o que está por baixo (Escape e Tab inclusive).
  useEffect(() => {
    ref.current?.focus();
    const bloquear = (event) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', bloquear, true);
    return () => window.removeEventListener('keydown', bloquear, true);
  }, []);

  return createPortal(
    <div className={`atualizacao ${saindo ? 'atualizacao--saindo' : ''}`} onClick={(e) => e.stopPropagation()}>
      <div ref={ref} className="atualizacao__painel" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy="true" tabIndex={-1}>
        <div className="atualizacao__orbita" aria-hidden="true">
          <span className="atualizacao__pulso" />
          <span className="atualizacao__anel atualizacao__anel--externo" />
          <span className="atualizacao__anel atualizacao__anel--interno" />
          {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className="atualizacao__particula" />)}
          <span className="atualizacao__emblema"><img src={logoFluire} alt="" /></span>
        </div>
        <h2 id={titleId} className="atualizacao__titulo">Atualizando o Fluire</h2>
        <p className="atualizacao__versao">
          <span>v{versaoAtual}</span>
          <span aria-hidden="true">→</span>
          <span className="atualizacao__versao-nova">{versaoNova ? `v${versaoNova}` : 'Nova versão'}</span>
        </p>
        <div
          className="atualizacao__barra"
          role="progressbar"
          aria-label="Progresso da atualização"
          aria-valuemin={0}
          aria-valuemax={ETAPAS_ATUALIZACAO.length}
          aria-valuenow={etapa + 1}
          aria-valuetext={ETAPAS_ATUALIZACAO[etapa]}
        >
          <span style={{ animationDuration: `${duracao}ms` }} />
        </div>
        <p className="atualizacao__etapa" role="status">{ETAPAS_ATUALIZACAO[etapa]}</p>
      </div>
    </div>,
    document.body,
  );
}
