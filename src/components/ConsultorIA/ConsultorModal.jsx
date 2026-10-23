import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import './ConsultorModal.css';
import ConsultorIcon from './ConsultorIcon';

/**
 * Interface de chat independente do transporte.
 * A futura integração fornece mensagens [{ id, autor: 'usuario' | 'consultor', texto }],
 * onEnviar(texto), enviando e erro. Sem onEnviar, mantém apenas o rascunho local.
 */
export default function ConsultorModal({
  aberto, onFechar, rascunho, onRascunhoChange,
  mensagens = [], onEnviar, enviando = false, erro = '',
}) {
  const tituloId = useId();
  const ref = useOverlay(aberto, onFechar);
  const conversaRef = useRef(null);
  const disponivel = typeof onEnviar === 'function';
  const podeEnviar = disponivel && !enviando && !!rascunho.trim();
  const ultimaMensagem = mensagens.at(-1)?.texto;

  useEffect(() => {
    if (aberto && conversaRef.current && (mensagens.length > 0 || enviando)) {
      conversaRef.current.scrollTop = conversaRef.current.scrollHeight;
    }
  }, [aberto, mensagens.length, ultimaMensagem, enviando]);

  const enviar = (event) => {
    event.preventDefault();
    if (podeEnviar) onEnviar(rascunho.trim());
  };

  if (!aberto) return null;

  return createPortal(
    <div className="consultor-overlay" onClick={onFechar}>
      <section ref={ref} className="consultor-modal" role="dialog" aria-modal="true" aria-labelledby={tituloId} tabIndex={-1} onClick={event => event.stopPropagation()}>
        <header className="consultor-header">
          <div className="consultor-avatar" aria-hidden="true"><ConsultorIcon nome="auto_awesome" /></div>
          <div className="consultor-header__texto">
            <h2 id={tituloId}>Consultor Fluire</h2>
          </div>
          <button type="button" className="consultor-fechar" aria-label="Fechar consultor" onClick={onFechar}>
            <ConsultorIcon className="material-icons" nome="close" />
          </button>
        </header>

        <div className="consultor-conteudo" ref={conversaRef}>
          {mensagens.length === 0 ? (
            <div className="consultor-boas-vindas">
              <div className="consultor-boas-vindas__icone" aria-hidden="true"><ConsultorIcon nome="auto_awesome" /></div>
              <h3>Consultor de Pilates</h3>
              <p className="consultor-intro">Um espaço para suas perguntas.</p>
            </div>
          ) : (
            <div className="consultor-conversa" role="log" aria-label="Conversa com o consultor" aria-live="polite" aria-relevant="additions text">
              {mensagens.map(mensagem => (
                <div key={mensagem.id} className={`consultor-mensagem consultor-mensagem--${mensagem.autor === 'usuario' ? 'usuario' : 'consultor'}`}>
                  <span className="consultor-mensagem__autor">{mensagem.autor === 'usuario' ? 'Você' : 'Consultor'}</span>
                  <p>{mensagem.texto}</p>
                </div>
              ))}
            </div>
          )}
          {enviando && <p className="consultor-pensando" role="status"><span aria-hidden="true" />O consultor está preparando uma resposta…</p>}
        </div>

        <footer className="consultor-rodape">
          {erro && <p className="form-error consultor-erro" role="alert">{erro}</p>}
          <form className="consultor-compositor" onSubmit={enviar}>
            <textarea
              aria-label="Sua mensagem para o consultor"
              placeholder="Escreva sua mensagem…"
              value={rascunho}
              onChange={event => onRascunhoChange(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && podeEnviar) enviar(event);
              }}
              disabled={enviando}
              rows={2}
            />
            <button className="consultor-enviar" type="submit" aria-label="Enviar mensagem" disabled={!podeEnviar} title={disponivel ? 'Enviar mensagem' : 'Envio disponível em breve'}>
              <ConsultorIcon className="material-icons" nome="arrow_upward" />
            </button>
          </form>
        </footer>
      </section>
    </div>, document.body,
  );
}
