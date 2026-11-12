import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import './ConsultorModal.css';
import ConsultorIcon from './ConsultorIcon';
import { LIMITE_MENSAGEM, formatarDuracaoAudio, imprimirRelatorioConsultor } from '../../utils/consultor';

function formatarHoraSessao(timestamp) {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Interface de chat independente do transporte.
 * O provider mantém a conversa e as requisições durante a navegação.
 */
export default function ConsultorModal({
  aberto, onFechar, rascunho, onRascunhoChange,
  mensagens = [], onEnviar, enviando = false, erro = '',
  imagem, selecionarImagem, lendoImagem = false,
  gravandoAudio = false, transcrevendoAudio = false, segundosAudio = 0, alternarGravacaoAudio,
  proposta, editarAluno, removerAluno, cancelarProposta, confirmar,
  confirmando = false, confirmacaoPendente = false,
  sessaoId, sessoesRecentes = [], novaSessao, carregarSessao, registrarInteracao,
}) {
  const tituloId = useId();
  const ref = useOverlay(aberto, onFechar);
  const conversaRef = useRef(null);
  const disponivel = typeof onEnviar === 'function';
  const ocupado = enviando || confirmando || lendoImagem || transcrevendoAudio;
  const podeEnviar = disponivel && !ocupado && !gravandoAudio && !proposta && (!!rascunho.trim() || !!imagem);
  const tipoAcao = proposta?.tipo_acao || 'cadastrar_alunos';
  const podeConfirmar = !ocupado && (
    tipoAcao === 'cadastrar_alunos' ? (proposta?.alunos?.length > 0) : true
  );
  const ultimaMensagem = mensagens.at(-1)?.texto;

  useEffect(() => {
    if (aberto) registrarInteracao?.();
  }, [aberto, registrarInteracao]);

  useEffect(() => {
    if (aberto && conversaRef.current && (mensagens.length > 0 || enviando)) {
      conversaRef.current.scrollTop = conversaRef.current.scrollHeight;
    }
  }, [aberto, mensagens.length, ultimaMensagem, enviando, proposta?.id]);

  const enviar = (event) => {
    event.preventDefault();
    if (podeEnviar) onEnviar(rascunho.trim());
  };

  if (!aberto) return null;

  return createPortal(
    <div className="consultor-overlay" onClick={onFechar}>
      <section
        ref={ref}
        className="consultor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        onClick={event => { event.stopPropagation(); registrarInteracao?.(); }}
        onKeyDown={() => registrarInteracao?.()}
      >
        <header className="consultor-header">
          <div className="consultor-avatar" aria-hidden="true"><ConsultorIcon nome="auto_awesome" /></div>
          <div className="consultor-header__texto">
            <h2 id={tituloId}>FluirIA</h2>
            <span className="consultor-header__subtitulo">Memória ativa por 24h</span>
          </div>
          {typeof novaSessao === 'function' && (mensagens.length > 0 || proposta || erro) && (
            <button
              type="button"
              className="consultor-nova-sessao"
              onClick={() => novaSessao()}
              title="Cancelar conversa atual e iniciar uma nova sessão"
              aria-label="Nova conversa"
            >
              <ConsultorIcon nome="restart_alt" />
              <span>Nova conversa</span>
            </button>
          )}
          <button type="button" className="consultor-fechar" aria-label="Fechar FluirIA" onClick={onFechar}>
            <ConsultorIcon className="material-icons" nome="close" />
          </button>
        </header>

        {Array.isArray(sessoesRecentes) && sessoesRecentes.length > 0 && typeof carregarSessao === 'function' && (
          <nav className="consultor-sessoes-barra" aria-label="Conversas das últimas 24 horas">
            <span className="consultor-sessoes-barra__rotulo">Últimas 24h:</span>
            <div className="consultor-sessoes-barra__lista">
              {sessoesRecentes.map(sessao => {
                const ativa = sessao.id === sessaoId && (mensagens.length > 0 || Boolean(proposta));
                return (
                  <button
                    key={sessao.id}
                    type="button"
                    className={`consultor-sessao-chip ${ativa ? 'consultor-sessao-chip--ativa' : ''}`}
                    onClick={() => carregarSessao(sessao.id)}
                    title={`Retomar conversa: ${sessao.titulo}`}
                  >
                    <span className="consultor-sessao-chip__titulo">{sessao.titulo}</span>
                    {sessao.atualizadoEm && (
                      <span className="consultor-sessao-chip__hora">{formatarHoraSessao(sessao.atualizadoEm)}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        <div className="consultor-conteudo" ref={conversaRef}>
          {mensagens.length === 0 ? (
            <div className="consultor-boas-vindas">
              <div className="consultor-boas-vindas__icone" aria-hidden="true"><ConsultorIcon nome="auto_awesome" /></div>
              <h3>FluirIA • Assistente de Pilates</h3>
              <p className="consultor-intro">Peça ajuda com alunos (por texto ou foto), turmas, agenda de aulas, relatórios ou financeiro. Você revisa e autoriza cada ação antes de ser realizada.</p>
            </div>
          ) : (
            <div className="consultor-conversa" role="log" aria-label="Conversa com a FluirIA" aria-live="polite" aria-relevant="additions text">
              {mensagens.map(mensagem => (
                <div key={mensagem.id} className={`consultor-mensagem consultor-mensagem--${mensagem.autor === 'usuario' ? 'usuario' : 'consultor'}${mensagem.relatorio ? ' consultor-mensagem--relatorio' : ''}`}>
                  <span className="consultor-mensagem__autor">{mensagem.autor === 'usuario' ? 'Você' : 'FluirIA'}</span>
                  <p>{mensagem.texto}</p>
                  {mensagem.relatorio && (
                    <div className="consultor-relatorio" role="region" aria-label={mensagem.relatorio.titulo || 'Relatório do estúdio'}>
                      <div className="consultor-relatorio__cabecalho">
                        <div>
                          <h4>{mensagem.relatorio.titulo}</h4>
                          <span className="consultor-relatorio__meta">
                            {mensagem.relatorio.periodo_label} • Emitido em {mensagem.relatorio.gerado_em}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="consultor-relatorio__botao-imprimir"
                          onClick={() => imprimirRelatorioConsultor(mensagem.relatorio)}
                        >
                          Imprimir / Salvar em PDF
                        </button>
                      </div>

                      {Array.isArray(mensagem.relatorio.indicadores) && mensagem.relatorio.indicadores.length > 0 && (
                        <div className="consultor-relatorio__kpis">
                          {mensagem.relatorio.indicadores.map((ind, idx) => (
                            <div key={idx} className={`consultor-relatorio__kpi consultor-relatorio__kpi--${ind.destaque || 'neutro'}`}>
                              <span className="consultor-relatorio__kpi-rotulo">{ind.rotulo}</span>
                              <strong className="consultor-relatorio__kpi-valor">{ind.valor}</strong>
                              {ind.detalhe && <span className="consultor-relatorio__kpi-detalhe">{ind.detalhe}</span>}
                            </div>
                          ))}
                        </div>
                      )}

                      {Array.isArray(mensagem.relatorio.secoes) && mensagem.relatorio.secoes.map((sec, idx) => (
                        <div key={idx} className="consultor-relatorio__secao">
                          <h5>{sec.titulo}</h5>
                          {Array.isArray(sec.linhas) && sec.linhas.length > 0 ? (
                            <div className="consultor-relatorio__tabela-wrap">
                              <table className="consultor-relatorio__tabela">
                                <thead>
                                  <tr>
                                    {(sec.colunas || []).map((col, cIdx) => <th key={cIdx}>{col}</th>)}
                                  </tr>
                                </thead>
                                <tbody>
                                  {sec.linhas.map((linha, lIdx) => (
                                    <tr key={lIdx}>
                                      {(linha || []).map((cel, celIdx) => <td key={celIdx}>{cel}</td>)}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="consultor-relatorio__vazio">{sec.vazio || 'Nenhum registro encontrado.'}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {enviando && <p className="consultor-pensando" role="status"><span aria-hidden="true" />A FluirIA está preparando uma resposta…</p>}
          {proposta && (
            <form className="consultor-proposta" onSubmit={event => { event.preventDefault(); confirmar(); }}>
              <h3>
                {tipoAcao === 'cadastrar_alunos' ? 'Revisão de Cadastro'
                  : tipoAcao === 'remover_aluno' || tipoAcao === 'remover_turma' ? 'Confirmação de Exclusão'
                  : tipoAcao === 'atualizar_aluno' || tipoAcao === 'atualizar_turma' ? 'Confirmação de Alteração'
                  : tipoAcao === 'criar_turma' ? 'Confirmação de Nova Turma'
                  : tipoAcao === 'vincular_plano' ? 'Confirmação de Plano'
                  : tipoAcao === 'registrar_pagamento' ? 'Confirmação de Pagamento'
                  : tipoAcao === 'gerar_relatorio' ? 'Confirmação de Relatório'
                  : 'Confirmação de Consulta'}
              </h3>
              
              <p className="consultor-proposta__explicacao">
                {proposta.explicacao || 'Confira os dados abaixo antes de autorizar. Nenhuma alteração é feita no estúdio sem a sua confirmação.'}
              </p>

              {tipoAcao === 'cadastrar_alunos' && (
                <>
                  {proposta.alunos?.map((aluno, indice) => (
                    <fieldset key={`${proposta.id}-${indice}`} disabled={confirmando}>
                      <legend>Aluno {indice + 1}</legend>
                      <label>Nome
                        <input aria-label={`Nome do aluno ${indice + 1}`} autoComplete="off" required maxLength={200} value={aluno.nome} onChange={event => editarAluno(indice, 'nome', event.target.value)} />
                      </label>
                      <label>E-mail
                        <input aria-label={`E-mail do aluno ${indice + 1}`} autoComplete="off" type="email" required maxLength={254} value={aluno.email} onChange={event => editarAluno(indice, 'email', event.target.value)} />
                      </label>
                      <label>Telefone
                        <input aria-label={`Telefone do aluno ${indice + 1}`} autoComplete="off" type="tel" required maxLength={30} value={aluno.telefone} onChange={event => editarAluno(indice, 'telefone', event.target.value)} />
                      </label>
                      <button type="button" className="consultor-texto-botao" onClick={() => removerAluno(indice)} aria-label={`Remover aluno ${indice + 1} da revisão`}>Remover da lista</button>
                    </fieldset>
                  ))}
                  {(!proposta.alunos || proposta.alunos.length === 0) && <p>Todos os alunos foram removidos. Cancele para enviar uma nova solicitação.</p>}
                </>
              )}

              {tipoAcao === 'atualizar_aluno' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Aluno:</strong> {proposta.dados.nome_atual}</p>
                  {proposta.dados.novo_nome && <p><strong>Novo nome:</strong> {proposta.dados.novo_nome}</p>}
                  {proposta.dados.novo_telefone && <p><strong>Novo telefone:</strong> {proposta.dados.novo_telefone}</p>}
                  {proposta.dados.novo_email && <p><strong>Novo e-mail:</strong> {proposta.dados.novo_email}</p>}
                </div>
              )}

              {tipoAcao === 'remover_aluno' && proposta.dados && (
                <div className="consultor-alerta-card">
                  <p>O aluno <strong>{proposta.dados.aluno_nome}</strong> deixará de fazer parte da lista de alunos do estúdio.</p>
                </div>
              )}

              {tipoAcao === 'consultar_alunos' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p>Buscar informações sobre: <strong>{proposta.dados.termo || 'todos os alunos do estúdio'}</strong></p>
                </div>
              )}

              {tipoAcao === 'consultar_turmas' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p>Consultar turmas: <strong>{proposta.dados.termo || 'todas as turmas ativas'}</strong></p>
                </div>
              )}

              {tipoAcao === 'consultar_agenda' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Data da agenda:</strong> {proposta.dados.data_formatada || proposta.dados.data}</p>
                </div>
              )}

              {tipoAcao === 'criar_turma' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Nova turma:</strong> {proposta.dados.nome}</p>
                  <p><strong>Horário:</strong> {proposta.dados.horario_inicio} às {proposta.dados.horario_fim}</p>
                  {proposta.dados.dias_semana_nomes?.length > 0 && (
                    <p><strong>Dias:</strong> {proposta.dados.dias_semana_nomes.join(', ')}</p>
                  )}
                </div>
              )}

              {tipoAcao === 'atualizar_turma' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Turma:</strong> {proposta.dados.nome_atual} ({proposta.dados.horario_atual})</p>
                  {proposta.dados.novo_nome && <p><strong>Novo nome:</strong> {proposta.dados.novo_nome}</p>}
                  {proposta.dados.horario_inicio && <p><strong>Novo início:</strong> {proposta.dados.horario_inicio}</p>}
                  {proposta.dados.horario_fim && <p><strong>Novo término:</strong> {proposta.dados.horario_fim}</p>}
                  {proposta.dados.dias_semana_nomes?.length > 0 && (
                    <p><strong>Novos dias:</strong> {proposta.dados.dias_semana_nomes.join(', ')}</p>
                  )}
                </div>
              )}

              {tipoAcao === 'remover_turma' && proposta.dados && (
                <div className="consultor-alerta-card">
                  <p>A turma <strong>{proposta.dados.turma_nome}</strong> ({proposta.dados.horario}) será removida do estúdio.</p>
                </div>
              )}

              {tipoAcao === 'consultar_financeiro' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Consulta financeira:</strong> {proposta.dados.tipo_consulta === 'planos' ? 'Planos ativos' : proposta.dados.tipo_consulta === 'resumo' ? 'Resumo do mês' : 'Mensalidades'}</p>
                  {proposta.dados.aluno_nome && <p><strong>Aluno:</strong> {proposta.dados.aluno_nome}</p>}
                  {proposta.dados.status && <p><strong>Situação:</strong> {proposta.dados.status}</p>}
                </div>
              )}

              {tipoAcao === 'vincular_plano' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Aluno:</strong> {proposta.dados.aluno_nome}</p>
                  <p><strong>Plano:</strong> {proposta.dados.plano_nome} ({proposta.dados.valor_ciclo})</p>
                  <p><strong>Dia de vencimento:</strong> todo dia {proposta.dados.dia_vencimento}</p>
                </div>
              )}

              {tipoAcao === 'registrar_pagamento' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Aluno:</strong> {proposta.dados.aluno_nome}</p>
                  <p><strong>Mensalidade:</strong> {proposta.dados.plano_nome} (venc. {proposta.dados.vencimento})</p>
                  <p><strong>Valor:</strong> {proposta.dados.valor_formatado} ({String(proposta.dados.meio || 'pix').toUpperCase()})</p>
                </div>
              )}

              {tipoAcao === 'gerar_relatorio' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <p><strong>Relatório:</strong> {proposta.dados.titulo_relatorio || 'Relatório Geral do Estúdio'}</p>
                  <p><strong>Período analisado:</strong> {proposta.dados.periodo_descricao || 'Mês atual'}</p>
                </div>
              )}

              {confirmacaoPendente && !confirmando && <p role="status">Aguardando confirmação. Caso a conexão tenha oscilado, você pode tentar confirmar novamente ou cancelar.</p>}

              <div className="consultor-proposta__acoes">
                <button type="button" disabled={confirmando} onClick={cancelarProposta}>Cancelar</button>
                <button type="submit" disabled={!podeConfirmar}>
                  {confirmando ? 'Processando…'
                    : confirmacaoPendente ? 'Tentar novamente'
                    : tipoAcao === 'cadastrar_alunos' ? `Confirmar ${proposta.alunos?.length || 0} aluno(s)`
                    : tipoAcao === 'remover_aluno' || tipoAcao === 'remover_turma' ? 'Confirmar exclusão'
                    : tipoAcao === 'atualizar_aluno' || tipoAcao === 'atualizar_turma' ? 'Confirmar alteração'
                    : tipoAcao === 'criar_turma' ? 'Confirmar criação'
                    : tipoAcao === 'vincular_plano' ? 'Confirmar vínculo'
                    : tipoAcao === 'registrar_pagamento' ? 'Confirmar pagamento'
                    : tipoAcao === 'gerar_relatorio' ? 'Confirmar e gerar relatório'
                    : 'Confirmar consulta'}
                </button>
              </div>
            </form>
          )}
        </div>

        <footer className="consultor-rodape">
          {erro && <p className="form-error consultor-erro" role="alert">{erro}</p>}

          {!proposta && (imagem || lendoImagem || gravandoAudio || transcrevendoAudio) && (
            <div className="consultor-barra-status">
              {imagem && (
                <div className="consultor-anexo__selecionado">
                  <ConsultorIcon nome="image" />
                  <span>{imagem.nome}</span>
                  <button type="button" disabled={ocupado || gravandoAudio} onClick={() => selecionarImagem(null)} aria-label="Remover foto anexada">
                    Remover
                  </button>
                </div>
              )}
              {lendoImagem && <p className="consultor-status-pill" role="status">Lendo foto…</p>}
              {gravandoAudio && (
                <p className="consultor-status-pill consultor-status-pill--gravando" role="status">
                  <span className="consultor-ponto-gravacao" aria-hidden="true" />
                  Ouvindo ({formatarDuracaoAudio(segundosAudio)}) — {segundosAudio > 6 ? 'Modo Whisper (áudio longo)' : 'Modo rápido ao vivo'} • encerra após 5s em silêncio
                </p>
              )}
              {transcrevendoAudio && (
                <p className="consultor-status-pill" role="status">
                  Transcrevendo áudio com Whisper…
                </p>
              )}
            </div>
          )}

          {proposta && <p className="consultor-intro">Confirme ou cancele a revisão antes de enviar outra mensagem.</p>}

          <form className="consultor-compositor" onSubmit={enviar}>
            {!proposta && (
              <label
                className={`consultor-botao-mais ${(ocupado || gravandoAudio) ? 'consultor-botao-mais--disabled' : ''}`}
                title="Adicionar foto ou lista de alunos (até 5 MB)"
              >
                <input
                  type="file"
                  className="consultor-input-oculto"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Adicionar foto da lista de alunos"
                  disabled={ocupado || gravandoAudio}
                  onChange={event => { selecionarImagem?.(event.target.files?.[0] || null); event.target.value = ''; }}
                />
                <ConsultorIcon nome="add" />
              </label>
            )}

            <textarea
              aria-label="Sua mensagem para a FluirIA"
              placeholder={gravandoAudio ? 'Fale agora com a FluirIA…' : 'Escreva sua mensagem ou toque no microfone…'}
              value={rascunho}
              onChange={event => onRascunhoChange(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && podeEnviar) enviar(event);
              }}
              disabled={ocupado || !!proposta}
              maxLength={LIMITE_MENSAGEM}
              rows={2}
            />

            {!proposta && typeof alternarGravacaoAudio === 'function' && (
              <button
                type="button"
                className={`consultor-botao-audio ${gravandoAudio ? 'consultor-botao-audio--gravando' : ''}`}
                aria-label={gravandoAudio ? 'Parar gravação de áudio' : 'Falar por áudio com a FluirIA'}
                title={gravandoAudio ? 'Concluir áudio' : 'Falar por áudio (curto: ao vivo | longo: Whisper)'}
                disabled={ocupado}
                onClick={alternarGravacaoAudio}
              >
                <ConsultorIcon nome={gravandoAudio ? 'stop' : 'mic'} />
              </button>
            )}

            <button className="consultor-enviar" type="submit" aria-label="Enviar mensagem" disabled={!podeEnviar} title={disponivel ? 'Enviar mensagem' : 'Envio disponível em breve'}>
              <ConsultorIcon className="material-icons" nome="arrow_upward" />
            </button>
          </form>

          {!proposta && (
            <p className="consultor-aviso-rodape">
              Use o <strong>+</strong> para anexar foto ou o <strong>microfone</strong> para falar. Toda ação passa pela sua confirmação.
            </p>
          )}
        </footer>
      </section>
    </div>, document.body,
  );
}
