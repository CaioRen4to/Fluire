import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import './ConsultorModal.css';
import ConsultorIcon from './ConsultorIcon';

const SUGESTOES = [
  { icone: 'self_improvement', titulo: 'Conhecer o Pilates', texto: 'Quero conhecer melhor o Pilates. Por onde começar?' },
  { icone: 'event_available', titulo: 'Organizar minha prática', texto: 'Como posso organizar minha rotina de Pilates?' },
  { icone: 'accessibility_new', titulo: 'Entender os movimentos', texto: 'Quero entender os movimentos e os princípios do Pilates.' },
  { icone: 'air', titulo: 'Explorar a respiração', texto: 'Qual é o papel da respiração na prática de Pilates?' },
];

/**
 * Interface de chat independente do transporte.
 * A futura integração fornece mensagens [{ id, autor: 'usuario' | 'consultor', texto }],
 * onEnviar(texto), enviando e erro. Sem onEnviar, mantém apenas o rascunho local.
 */
export default function ConsultorModal({
  aberto, onFechar, rascunho, onRascunhoChange,
  mensagens = [], onEnviar, enviando = false, erro = '',
  onReiniciar, demonstracao = false,
}) {
  const tituloId = useId();
  const avisoId = useId();
  const ref = useOverlay(aberto, onFechar);
  const campoRef = useRef(null);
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

  const escolherSugestao = (texto) => {
    onRascunhoChange(texto);
    campoRef.current?.focus();
  };

  if (!aberto) return null;

  return createPortal(
    <div className="consultor-overlay" onClick={onFechar}>
      <section ref={ref} className="consultor-modal" role="dialog" aria-modal="true" aria-labelledby={tituloId} tabIndex={-1} onClick={event => event.stopPropagation()}>
        <header className="consultor-header">
          <div className="consultor-avatar" aria-hidden="true"><ConsultorIcon className="material-icons-outlined" nome="self_improvement" /></div>
          <div className="consultor-header__texto">
            <h2 id={tituloId}>Consultor de Pilates</h2>
            <p>{demonstracao ? 'Conversa demonstrativa' : 'Um espaço para a sua prática'}</p>
          </div>
          {onReiniciar && mensagens.length > 0 && (
            <button type="button" className="consultor-fechar" aria-label="Recomeçar demonstração" onClick={onReiniciar}>
              <ConsultorIcon className="material-icons" nome="restart_alt" />
            </button>
          )}
          <button type="button" className="consultor-fechar" aria-label="Fechar consultor" onClick={onFechar}>
            <ConsultorIcon className="material-icons" nome="close" />
          </button>
        </header>

        <div className="consultor-conteudo" ref={conversaRef}>
          {mensagens.length === 0 ? (
            <div className="consultor-boas-vindas">
              <div className="consultor-emblema" aria-hidden="true">
                <ConsultorIcon className="material-icons-outlined" nome="self_improvement" />
                <ConsultorIcon className="material-icons consultor-emblema__brilho" nome="auto_awesome" />
              </div>
              <span className="consultor-eyebrow">MOVIMENTO · EQUILÍBRIO · BEM-ESTAR</span>
              <h3>Vamos falar<br />de Pilates?</h3>
              <p className="consultor-intro">Um lugar para suas dúvidas, novas ideias<br className="consultor-quebra" /> e descobertas sobre a prática.</p>

              <div className="consultor-sugestoes" aria-label="Sugestões de perguntas">
                {SUGESTOES.map(sugestao => (
                  <button key={sugestao.icone} type="button" className="consultor-sugestao" onClick={() => escolherSugestao(sugestao.texto)} disabled={enviando}>
                    <ConsultorIcon className="material-icons-outlined" nome={sugestao.icone} />
                    <span>{sugestao.titulo}</span>
                    <ConsultorIcon className="material-icons consultor-sugestao__seta" nome="north_east" />
                  </button>
                ))}
              </div>
              <span className="consultor-dica">Escolha um tema para começar.</span>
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
          {demonstracao ? (
            <div className="consultor-disponibilidade" id={avisoId}>
              <span className="consultor-selo">Demonstração</span>
              <p>Respostas de exemplo. Nenhuma mensagem é enviada para IA.</p>
            </div>
          ) : !disponivel && (
            <div className="consultor-disponibilidade" id={avisoId}>
              <span className="consultor-selo">Em breve</span>
              <p>Prepare sua pergunta. O envio estará disponível em breve.</p>
            </div>
          )}
          {erro && <p className="form-error consultor-erro" role="alert">{erro}</p>}
          <form className="consultor-compositor" onSubmit={enviar}>
            <textarea
              ref={campoRef}
              aria-label="Sua mensagem para o consultor"
              aria-describedby={demonstracao || !disponivel ? avisoId : undefined}
              placeholder="O que você gostaria de saber?"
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
          <p className="consultor-assinatura"><ConsultorIcon className="material-icons-outlined" nome="auto_awesome" />Seu consultor de Pilates com IA · Fluirê</p>
        </footer>
      </section>
    </div>, document.body,
  );
}
