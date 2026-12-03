import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import './ConsultorModal.css';
import ConsultorIcon from './ConsultorIcon';
import { formatarRespostaIA, textoSimples } from './formatarRespostaIA';
import { LIMITE_MENSAGEM, contarItensLote, formatarDuracaoAudio, imprimirRelatorioConsultor } from '../../utils/consultor';
import { validarEmail, validarTelefone } from '../../utils/validacoes';
import { formatarMoeda } from '../../utils/financeiro';
import { temPagamentoAnterior } from '../../utils/pagamentos';

function formatarHoraSessao(timestamp) {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const STATUS_MENSALIDADE = {
  pago: 'Pago',
  pendente: 'Em aberto',
  vencido: 'Em atraso',
  parcial: 'Pago parcial',
};


const trechos = (lista) => lista.map((trecho, i) => {
  if (trecho.tipo === 'negrito') return <strong key={i}>{trechos(trecho.filhos)}</strong>;
  if (trecho.tipo === 'italico') return <em key={i}>{trechos(trecho.filhos)}</em>;
  if (trecho.tipo === 'codigo') return <code key={i}>{trecho.texto}</code>;
  return trecho.texto;
});
const linhas = (lista) => lista.map((linha, i) => <Fragment key={i}>{i > 0 && <br />}{trechos(linha)}</Fragment>);

function TextoRico({ texto }) {
  return (
    <div className="consultor-texto">
      {formatarRespostaIA(texto).map((bloco, i) => {
        if (bloco.tipo === 'titulo') return <h4 key={i}>{trechos(bloco.trechos)}</h4>;
        if (bloco.tipo === 'codigo') return <pre key={i}><code>{bloco.linhas.join('\n')}</code></pre>;
        if (bloco.tipo === 'paragrafo') return <p key={i}>{linhas(bloco.linhas)}</p>;
        const Lista = bloco.ordenada ? 'ol' : 'ul';
        return (
          <Lista key={i} start={bloco.ordenada ? bloco.inicio : undefined}>
            {bloco.itens.map((item, j) => <li key={j} className={item.sub ? 'consultor-texto__sub' : undefined}>{linhas(item.linhas)}</li>)}
          </Lista>
        );
      })}
    </div>
  );
}

const SIMBOLOS = {
  copiar: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>,
  certo: <path d="m4 12.5 5 5L20 6.5" />,
  alerta: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5m0 3.4v.1" /></>,
};
const Simbolo = ({ nome }) => <svg className="consultor-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{SIMBOLOS[nome]}</svg>;

function CopiarResposta({ texto }) {
  const [situacao, setSituacao] = useState('');
  useEffect(() => {
    if (!situacao) return undefined;
    const relogio = setTimeout(() => setSituacao(''), 2000);
    return () => clearTimeout(relogio);
  }, [situacao]);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoSimples(texto));
      setSituacao('Copiado');
    } catch {
      setSituacao('Não foi possível copiar');
    }
  };
  return (
    <button type="button" className="consultor-copiar" onClick={copiar} aria-label={situacao || 'Copiar resposta'}>
      <Simbolo nome={situacao === 'Copiado' ? 'certo' : 'copiar'} />
      <span role="status">{situacao || 'Copiar'}</span>
    </button>
  );
}

/** Dados de uma ação em pares rótulo/valor; itens sem valor não aparecem. */
function Dados({ itens }) {
  return (
    <dl className="consultor-dados">
      {itens.filter(([, valor]) => valor).map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}
    </dl>
  );
}

const FOTO_ENVIADA = /\n?\[Foto enviada\]$/;
const Avatar = () => <span className="consultor-selo-marca" aria-hidden="true"><ConsultorIcon nome="auto_awesome" /></span>;

function CardConsultaInterativo({ mensagemId, estrutura, ehRelatorio = false, onExecutarAcao, onRegistrarInteracao }) {
  const [itemAberto, setItemAberto] = useState(null);
  const [rascunho, setRascunho] = useState({});
  const [novoRegistro, setNovoRegistro] = useState(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!estrutura || typeof onExecutarAcao !== 'function') return null;

  const alunos = Array.isArray(estrutura.alunos) ? estrutura.alunos : [];
  const aulas = Array.isArray(estrutura.aulas) ? estrutura.aulas : [];
  const mensalidades = Array.isArray(estrutura.mensalidades) ? estrutura.mensalidades : [];
  const planos = Array.isArray(estrutura.planos) ? estrutura.planos : [];

  const abrirItem = (tipo, item) => {
    onRegistrarInteracao?.();
    setFeedback(null);
    setConfirmarExclusao(false);
    setNovoRegistro(null);
    if (itemAberto?.tipo === tipo && String(itemAberto?.id) === String(item.id)) {
      setItemAberto(null);
      return;
    }
    setItemAberto({ tipo, id: item.id });
    if (tipo === 'aluno') {
      setRascunho({
        id: item.id,
        nome: item.nome || '',
        email: item.email || '',
        telefone: item.telefone || '',
      });
    } else if (tipo === 'aula') {
      setRascunho({
        ...item,
        id: item.id,
        nome: item.nome || '',
        horario_inicio: item.horario_inicio || '',
        horario_fim: item.horario_fim || '',
        novoAlunoAula: '',
      });
    } else if (tipo === 'mensalidade') {
      setRascunho({
        ...item,
        valor: String(item.saldo ?? item.valor ?? ''),
        meio: 'pix',
      });
    } else if (tipo === 'plano') {
      setRascunho({
        ...item,
        nome: item.nome || '',
        descricao: item.descricao || '',
        duracao_meses: String(item.duracao_meses || 1),
        valor_ciclo: String(item.valor_ciclo || ''),
      });
    }
  };

  const abrirCriacao = (tipo) => {
    onRegistrarInteracao?.();
    setFeedback(null);
    setItemAberto(null);
    setConfirmarExclusao(false);
    if (tipo === 'aluno') {
      setNovoRegistro({ tipo: 'aluno', nome: '', email: '', telefone: '' });
    } else if (tipo === 'aula') {
      setNovoRegistro({
        tipo: 'aula',
        nome: '',
        horario_inicio: '09:00',
        horario_fim: '10:00',
        data_inicio: (estrutura.data && estrutura.data !== 'todos') ? estrutura.data : new Date().toISOString().slice(0, 10),
      });
    } else if (tipo === 'plano') {
      setNovoRegistro({ tipo: 'plano', nome: '', descricao: '', duracao_meses: '1', valor_ciclo: '' });
    }
  };

  const executar = async (parametros, msgSucesso, { fecharApos = false } = {}) => {
    onRegistrarInteracao?.();
    setSalvando(true);
    setFeedback(null);
    try {
      await onExecutarAcao({ mensagemId, ehRelatorio, ...parametros });
      setConfirmarExclusao(false);
      if (fecharApos) {
        setItemAberto(null);
        setNovoRegistro(null);
      }
      setFeedback({ tipo: 'sucesso', texto: msgSucesso });
    } catch (err) {
      setFeedback({ tipo: 'erro', texto: err?.message || 'Não foi possível salvar a alteração.' });
    } finally {
      setSalvando(false);
    }
  };

  const mostrarAlunos = estrutura.tipo === 'alunos' || (ehRelatorio && alunos.length > 0);
  const mostrarAulas = estrutura.tipo === 'aulas' || (ehRelatorio && aulas.length > 0);
  const mostrarMensalidades = estrutura.tipo === 'financeiro_mensalidades' || (ehRelatorio && mensalidades.length > 0);
  const mostrarPlanos = estrutura.tipo === 'financeiro_planos' || planos.length > 0;

  if (!mostrarAlunos && !mostrarAulas && !mostrarMensalidades && !mostrarPlanos) {
    return null;
  }

  return (
    <div className="consultor-consulta-card" onClick={e => e.stopPropagation()}>
      <div className="consultor-consulta-card__topo">
        <strong>{ehRelatorio ? 'Edição rápida do relatório' : (estrutura.titulo || 'Resultado da consulta')}</strong>
        <span>Toque em qualquer item para editar ou remover</span>
      </div>

      {feedback && (
        <p className={`consultor-consulta-card__feedback consultor-consulta-card__feedback--${feedback.tipo}`} role="status">
          {feedback.texto}
        </p>
      )}

      {mostrarAlunos && (
        <div className="consultor-consulta-card__grupo">
          {ehRelatorio && <h5>Alunos ({alunos.length})</h5>}
          {alunos.length === 0 ? (
            <p className="consultor-consulta-card__vazio">Nenhum aluno listado.</p>
          ) : (
            <div className="consultor-consulta-card__lista">
              {alunos.map(al => {
                const aberto = itemAberto?.tipo === 'aluno' && String(itemAberto.id) === String(al.id);
                return (
                  <div key={`al-${al.id}`} className={`consultor-consulta-item ${aberto ? 'consultor-consulta-item--aberto' : ''}`}>
                    <button
                      type="button"
                      className="consultor-consulta-item__linha"
                      onClick={() => abrirItem('aluno', al)}
                    >
                      <span className="consultor-consulta-item__titulo">{al.nome}</span>
                      <span className="consultor-consulta-item__meta">
                        {al.telefone || al.email || 'Sem contato'}
                      </span>
                    </button>
                    {aberto && (
                      <form
                        className="consultor-consulta-item__editor"
                        onSubmit={e => {
                          e.preventDefault();
                          if (!rascunho.nome?.trim() || salvando) return;
                          executar({ entidade: 'aluno', metodo: 'PUT', item: rascunho }, `Aluno '${rascunho.nome.trim()}' atualizado.`);
                        }}
                      >
                        <input
                          aria-label="Nome do aluno"
                          placeholder="Nome"
                          required
                          disabled={salvando}
                          value={rascunho.nome || ''}
                          onChange={e => setRascunho(r => ({ ...r, nome: e.target.value }))}
                        />
                        <div className="consultor-lote__grade-2">
                          <input
                            aria-label="Telefone do aluno"
                            placeholder="Telefone (opcional)"
                            disabled={salvando}
                            value={rascunho.telefone || ''}
                            onChange={e => setRascunho(r => ({ ...r, telefone: e.target.value }))}
                          />
                          <input
                            aria-label="E-mail do aluno"
                            type="email"
                            placeholder="E-mail (opcional)"
                            disabled={salvando}
                            value={rascunho.email || ''}
                            onChange={e => setRascunho(r => ({ ...r, email: e.target.value }))}
                          />
                        </div>
                        <div className="consultor-consulta-item__acoes">
                          <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !rascunho.nome?.trim()}>
                            {salvando ? 'Salvando…' : 'Salvar'}
                          </button>
                          {!confirmarExclusao ? (
                            <button type="button" className="consultor-consulta-item__excluir" disabled={salvando} onClick={() => setConfirmarExclusao(true)}>
                              Excluir aluno
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="consultor-consulta-item__excluir consultor-consulta-item__excluir--confirmar"
                              disabled={salvando}
                              onClick={() => executar({ entidade: 'aluno', metodo: 'DELETE', item: al }, `Aluno '${al.nome}' excluído.`, { fecharApos: true })}
                            >
                              Confirmar exclusão
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {novoRegistro?.tipo === 'aluno' ? (
            <form
              className="consultor-consulta-item__editor consultor-consulta-item__editor--novo"
              onSubmit={e => {
                e.preventDefault();
                if (!novoRegistro.nome.trim() || salvando) return;
                executar({ entidade: 'aluno', metodo: 'POST', item: novoRegistro }, `Aluno '${novoRegistro.nome.trim()}' cadastrado.`, { fecharApos: true });
              }}
            >
              <input
                aria-label="Nome do novo aluno"
                placeholder="Nome do novo aluno"
                required
                disabled={salvando}
                value={novoRegistro.nome}
                onChange={e => setNovoRegistro(n => ({ ...n, nome: e.target.value }))}
              />
              <div className="consultor-lote__grade-2">
                <input
                  aria-label="Telefone do novo aluno"
                  placeholder="Telefone (opcional)"
                  disabled={salvando}
                  value={novoRegistro.telefone}
                  onChange={e => setNovoRegistro(n => ({ ...n, telefone: e.target.value }))}
                />
                <input
                  aria-label="E-mail do novo aluno"
                  type="email"
                  placeholder="E-mail (opcional)"
                  disabled={salvando}
                  value={novoRegistro.email}
                  onChange={e => setNovoRegistro(n => ({ ...n, email: e.target.value }))}
                />
              </div>
              <div className="consultor-consulta-item__acoes">
                <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !novoRegistro.nome.trim()}>
                  {salvando ? 'Criando…' : 'Cadastrar aluno'}
                </button>
                <button type="button" className="consultor-texto-botao" disabled={salvando} onClick={() => setNovoRegistro(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="consultor-consulta-card__adicionar" onClick={() => abrirCriacao('aluno')}>
              + Adicionar aluno diretamente aqui
            </button>
          )}
        </div>
      )}

      {mostrarAulas && (
        <div className="consultor-consulta-card__grupo">
          {ehRelatorio && <h5>Aulas / Turmas ({aulas.length})</h5>}
          {aulas.length === 0 ? (
            <p className="consultor-consulta-card__vazio">Nenhuma aula listada.</p>
          ) : (
            <div className="consultor-consulta-card__lista">
              {aulas.map(aula => {
                const aberto = itemAberto?.tipo === 'aula' && String(itemAberto.id) === String(aula.id);
                const diasTxt = Array.isArray(aula.dias_semana_nomes) && aula.dias_semana_nomes.length > 0
                  ? aula.dias_semana_nomes.join(', ')
                  : (aula.tipo_recorrencia || 'semanal');
                return (
                  <div key={`aula-${aula.id}`} className={`consultor-consulta-item ${aberto ? 'consultor-consulta-item--aberto' : ''}`}>
                    <button
                      type="button"
                      className="consultor-consulta-item__linha"
                      onClick={() => abrirItem('aula', aula)}
                    >
                      <span className="consultor-consulta-item__titulo">
                        {aula.horario_inicio}–{aula.horario_fim} · {aula.nome}
                      </span>
                      <span className="consultor-consulta-item__meta">
                        {diasTxt} · {(aula.alunos || []).length} aluno(s)
                      </span>
                    </button>
                    {aberto && (
                      <div className="consultor-consulta-item__editor">
                        <form
                          onSubmit={e => {
                            e.preventDefault();
                            if (!rascunho.nome?.trim() || !rascunho.horario_inicio?.trim() || salvando) return;
                            executar({ entidade: 'aula', metodo: 'PUT', item: rascunho }, `Aula '${rascunho.nome.trim()}' atualizada.`);
                          }}
                        >
                          <input
                            aria-label="Nome da turma"
                            placeholder="Nome da turma"
                            required
                            disabled={salvando}
                            value={rascunho.nome || ''}
                            onChange={e => setRascunho(r => ({ ...r, nome: e.target.value }))}
                          />
                          <div className="consultor-lote__grade-2">
                            <input
                              aria-label="Horário de início"
                              placeholder="Início (HH:MM)"
                              required
                              disabled={salvando}
                              value={rascunho.horario_inicio || ''}
                              onChange={e => setRascunho(r => ({ ...r, horario_inicio: e.target.value }))}
                            />
                            <input
                              aria-label="Horário de término"
                              placeholder="Término (HH:MM)"
                              disabled={salvando}
                              value={rascunho.horario_fim || ''}
                              onChange={e => setRascunho(r => ({ ...r, horario_fim: e.target.value }))}
                            />
                          </div>
                          <div className="consultor-consulta-item__acoes">
                            <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !rascunho.nome?.trim()}>
                              {salvando ? 'Salvando…' : 'Salvar turma'}
                            </button>
                            {!confirmarExclusao ? (
                              <button type="button" className="consultor-consulta-item__excluir" disabled={salvando} onClick={() => setConfirmarExclusao(true)}>
                                Excluir turma
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="consultor-consulta-item__excluir consultor-consulta-item__excluir--confirmar"
                                disabled={salvando}
                                onClick={() => executar({ entidade: 'aula', metodo: 'DELETE', item: aula }, `Turma '${aula.nome}' removida.`, { fecharApos: true })}
                              >
                                Confirmar exclusão
                              </button>
                            )}
                          </div>
                        </form>

                        <div className="consultor-consulta-item__matriculas">
                          <span className="consultor-consulta-item__subrotulo">Alunos nesta aula (toque para desmatricular):</span>
                          <div className="consultor-consulta-item__chips">
                            {(aula.alunos || []).length === 0 ? (
                              <span className="consultor-consulta-card__vazio">Nenhum aluno matriculado ainda.</span>
                            ) : (
                              aula.alunos.map(al => (
                                <button
                                  key={`mat-${aula.id}-${al.aluno_id ?? al.id}`}
                                  type="button"
                                  className="consultor-consulta-chip"
                                  disabled={salvando}
                                  title={`Remover ${al.nome} desta aula`}
                                  onClick={() => executar({
                                    entidade: 'matricula',
                                    metodo: 'DELETE',
                                    turmaId: aula.id,
                                    alunoId: al.aluno_id ?? al.id,
                                    matriculaId: al.matricula_id ?? null,
                                  }, `${al.nome} removido(a) da aula.`)}
                                >
                                  <span>{al.nome}</span>
                                  <span aria-hidden="true">×</span>
                                </button>
                              ))
                            )}
                          </div>
                          <form
                            className="consultor-consulta-item__add-matricula"
                            onSubmit={e => {
                              e.preventDefault();
                              const nomeMat = (rascunho.novoAlunoAula || '').trim();
                              if (!nomeMat || salvando) return;
                              executar({
                                entidade: 'matricula',
                                metodo: 'POST',
                                turmaId: aula.id,
                                item: {
                                  nome: nomeMat,
                                  tipo_recorrencia: aula.tipo_recorrencia,
                                  dias_semana: aula.dias_semana,
                                  data_inicio: (estrutura.data && estrutura.data !== 'todos') ? estrutura.data : aula.data_inicio,
                                },
                              }, `${nomeMat} matriculado(a) na aula.`).then(() => {
                                setRascunho(r => ({ ...r, novoAlunoAula: '' }));
                              });
                            }}
                          >
                            <input
                              aria-label="Matricular aluno nesta aula"
                              placeholder="Nome do aluno para matricular…"
                              disabled={salvando}
                              value={rascunho.novoAlunoAula || ''}
                              onChange={e => setRascunho(r => ({ ...r, novoAlunoAula: e.target.value }))}
                            />
                            <button type="submit" disabled={salvando || !(rascunho.novoAlunoAula || '').trim()}>
                              Matricular
                            </button>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {novoRegistro?.tipo === 'aula' ? (
            <form
              className="consultor-consulta-item__editor consultor-consulta-item__editor--novo"
              onSubmit={e => {
                e.preventDefault();
                if (!novoRegistro.nome.trim() || !novoRegistro.horario_inicio.trim() || salvando) return;
                executar({ entidade: 'aula', metodo: 'POST', item: novoRegistro }, `Aula '${novoRegistro.nome.trim()}' criada.`, { fecharApos: true });
              }}
            >
              <input
                aria-label="Nome da nova turma"
                placeholder="Nome da nova turma"
                required
                disabled={salvando}
                value={novoRegistro.nome}
                onChange={e => setNovoRegistro(n => ({ ...n, nome: e.target.value }))}
              />
              <div className="consultor-lote__grade-2">
                <input
                  aria-label="Início da nova turma"
                  placeholder="Início (ex: 09:00)"
                  required
                  disabled={salvando}
                  value={novoRegistro.horario_inicio}
                  onChange={e => setNovoRegistro(n => ({ ...n, horario_inicio: e.target.value }))}
                />
                <input
                  aria-label="Término da nova turma"
                  placeholder="Término (ex: 10:00)"
                  disabled={salvando}
                  value={novoRegistro.horario_fim}
                  onChange={e => setNovoRegistro(n => ({ ...n, horario_fim: e.target.value }))}
                />
              </div>
              <div className="consultor-consulta-item__acoes">
                <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !novoRegistro.nome.trim()}>
                  {salvando ? 'Criando…' : 'Criar turma'}
                </button>
                <button type="button" className="consultor-texto-botao" disabled={salvando} onClick={() => setNovoRegistro(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="consultor-consulta-card__adicionar" onClick={() => abrirCriacao('aula')}>
              + Adicionar aula / turma diretamente aqui
            </button>
          )}
        </div>
      )}

      {mostrarMensalidades && (
        <div className="consultor-consulta-card__grupo">
          {ehRelatorio && <h5>Mensalidades ({mensalidades.length})</h5>}
          {mensalidades.length === 0 ? (
            <p className="consultor-consulta-card__vazio">Nenhuma mensalidade listada.</p>
          ) : (
            <div className="consultor-consulta-card__lista">
              {mensalidades.map(m => {
                const aberto = itemAberto?.tipo === 'mensalidade' && String(itemAberto.id) === String(m.id);
                const paga = m.status_pagamento === 'pago';
                return (
                  <div key={`mens-${m.id}`} className={`consultor-consulta-item ${aberto ? 'consultor-consulta-item--aberto' : ''}`}>
                    <button
                      type="button"
                      className="consultor-consulta-item__linha"
                      onClick={() => abrirItem('mensalidade', m)}
                    >
                      <span className="consultor-consulta-item__titulo">{m.aluno_nome} · {m.plano_nome}</span>
                      <span className="consultor-consulta-item__meta">
                        {m.valor_formatado} · venc. {m.vencimento_br} · {STATUS_MENSALIDADE[m.status_pagamento] || m.status_pagamento}
                      </span>
                    </button>
                    {aberto && (
                      <form
                        className="consultor-consulta-item__editor"
                        onSubmit={e => {
                          e.preventDefault();
                          if (paga || salvando) return;
                          executar({ entidade: 'mensalidade', metodo: 'POST', item: rascunho }, `Pagamento de ${m.aluno_nome} registrado.`, { fecharApos: true });
                        }}
                      >
                        {!paga && (
                          <div className="consultor-lote__grade-2">
                            <input
                              aria-label={temPagamentoAnterior(m) ? 'Saldo restante (quita a parcela)' : 'Valor do pagamento (saldo integral)'}
                              readOnly
                              value={`${temPagamentoAnterior(m) ? 'Saldo restante' : 'Valor integral'}: ${formatarMoeda(m.saldo ?? m.valor)}`}
                            />
                            <select
                              aria-label="Meio de pagamento"
                              disabled={salvando}
                              value={rascunho.meio || 'pix'}
                              onChange={e => setRascunho(r => ({ ...r, meio: e.target.value }))}
                            >
                              <option value="pix">PIX</option>
                              <option value="dinheiro">Dinheiro</option>
                              <option value="cartao">Cartão</option>
                              <option value="boleto">Boleto</option>
                              <option value="outro">Outro</option>
                            </select>
                          </div>
                        )}
                        <div className="consultor-consulta-item__acoes">
                          {!paga && (
                            <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando}>
                              {salvando ? 'Registrando…' : 'Dar baixa / Pagar'}
                            </button>
                          )}
                          {!confirmarExclusao ? (
                            <button type="button" className="consultor-consulta-item__excluir" disabled={salvando} onClick={() => setConfirmarExclusao(true)}>
                              Excluir mensalidade
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="consultor-consulta-item__excluir consultor-consulta-item__excluir--confirmar"
                              disabled={salvando}
                              onClick={() => executar({ entidade: 'mensalidade', metodo: 'DELETE', item: m }, 'Mensalidade removida.', { fecharApos: true })}
                            >
                              Confirmar exclusão
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {mostrarPlanos && (
        <div className="consultor-consulta-card__grupo">
          <div className="consultor-consulta-card__lista">
            {planos.map(pl => {
              const aberto = itemAberto?.tipo === 'plano' && String(itemAberto.id) === String(pl.id);
              return (
                <div key={`pl-${pl.id}`} className={`consultor-consulta-item ${aberto ? 'consultor-consulta-item--aberto' : ''}`}>
                  <button
                    type="button"
                    className="consultor-consulta-item__linha"
                    onClick={() => abrirItem('plano', pl)}
                  >
                    <span className="consultor-consulta-item__titulo">{pl.nome}</span>
                    <span className="consultor-consulta-item__meta">{pl.valor_formatado} · {pl.duracao_meses} mês(es)</span>
                  </button>
                  {aberto && (
                    <form
                      className="consultor-consulta-item__editor"
                      onSubmit={e => {
                        e.preventDefault();
                        if (!rascunho.nome?.trim() || salvando) return;
                        executar({ entidade: 'plano', metodo: 'PUT', item: rascunho }, `Plano '${rascunho.nome.trim()}' atualizado.`);
                      }}
                    >
                      <input
                        aria-label="Nome do plano"
                        placeholder="Nome do plano"
                        required
                        disabled={salvando}
                        value={rascunho.nome || ''}
                        onChange={e => setRascunho(r => ({ ...r, nome: e.target.value }))}
                      />
                      <div className="consultor-lote__grade-2">
                        <input
                          aria-label="Valor do plano"
                          placeholder="Valor (ex: 250.00)"
                          required
                          disabled={salvando}
                          value={rascunho.valor_ciclo || ''}
                          onChange={e => setRascunho(r => ({ ...r, valor_ciclo: e.target.value }))}
                        />
                        <input
                          aria-label="Duração em meses"
                          type="number"
                          min={1}
                          max={12}
                          required
                          disabled={salvando}
                          value={rascunho.duracao_meses || '1'}
                          onChange={e => setRascunho(r => ({ ...r, duracao_meses: e.target.value }))}
                        />
                      </div>
                      <div className="consultor-consulta-item__acoes">
                        <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !rascunho.nome?.trim()}>
                          {salvando ? 'Salvando…' : 'Salvar plano'}
                        </button>
                        {!confirmarExclusao ? (
                          <button type="button" className="consultor-consulta-item__excluir" disabled={salvando} onClick={() => setConfirmarExclusao(true)}>
                            Desativar plano
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="consultor-consulta-item__excluir consultor-consulta-item__excluir--confirmar"
                            disabled={salvando}
                            onClick={() => executar({ entidade: 'plano', metodo: 'DELETE', item: pl }, `Plano '${pl.nome}' desativado.`, { fecharApos: true })}
                          >
                            Confirmar desativação
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>

          {novoRegistro?.tipo === 'plano' ? (
            <form
              className="consultor-consulta-item__editor consultor-consulta-item__editor--novo"
              onSubmit={e => {
                e.preventDefault();
                if (!novoRegistro.nome.trim() || salvando) return;
                executar({ entidade: 'plano', metodo: 'POST', item: novoRegistro }, `Plano '${novoRegistro.nome.trim()}' criado.`, { fecharApos: true });
              }}
            >
              <input
                aria-label="Nome do novo plano"
                placeholder="Nome do novo plano"
                required
                disabled={salvando}
                value={novoRegistro.nome}
                onChange={e => setNovoRegistro(n => ({ ...n, nome: e.target.value }))}
              />
              <div className="consultor-lote__grade-2">
                <input
                  aria-label="Valor do novo plano"
                  placeholder="Valor (ex: 300.00)"
                  required
                  disabled={salvando}
                  value={novoRegistro.valor_ciclo}
                  onChange={e => setNovoRegistro(n => ({ ...n, valor_ciclo: e.target.value }))}
                />
                <input
                  aria-label="Meses do novo plano"
                  type="number"
                  min={1}
                  max={12}
                  required
                  disabled={salvando}
                  value={novoRegistro.duracao_meses}
                  onChange={e => setNovoRegistro(n => ({ ...n, duracao_meses: e.target.value }))}
                />
              </div>
              <div className="consultor-consulta-item__acoes">
                <button type="submit" className="consultor-consulta-item__salvar" disabled={salvando || !novoRegistro.nome.trim()}>
                  {salvando ? 'Criando…' : 'Criar plano'}
                </button>
                <button type="button" className="consultor-texto-botao" disabled={salvando} onClick={() => setNovoRegistro(null)}>
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="consultor-consulta-card__adicionar" onClick={() => abrirCriacao('plano')}>
              + Adicionar plano diretamente aqui
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Interface de chat independente do transporte.
 * O provider mantém a conversa e as requisições durante a navegação.
 */
export default function ConsultorModal({
  aberto, onFechar, rascunho, onRascunhoChange,
  mensagens = [], onEnviar, enviando = false, erro = '', falhaId, tentarNovamente,
  imagem, selecionarImagem, lendoImagem = false,
  gravandoAudio = false, transcrevendoAudio = false, segundosAudio = 0, alternarGravacaoAudio,
  proposta, editarAluno, removerAluno, editarItemLote, removerItemLote, editarDadosProposta, executarAcaoCardConsulta, cancelarProposta, confirmar,
  confirmando = false, confirmacaoPendente = false,
  sessaoId, sessoesRecentes = [], novaSessao, carregarSessao, registrarInteracao,
}) {
  const tituloId = useId();
  const ref = useOverlay(aberto, onFechar);
  const conversaRef = useRef(null);
  const campoRef = useRef(null);
  const conversaVisivel = useRef(false);
  const estavaEnviando = useRef(false);
  const disponivel = typeof onEnviar === 'function';
  const ocupado = enviando || confirmando || lendoImagem || transcrevendoAudio;
  const podeEnviar = disponivel && !ocupado && !gravandoAudio && !proposta && (!!rascunho.trim() || !!imagem);
  const tipoAcao = proposta?.tipo_acao || 'cadastrar_alunos';
  const totalItensLote = (tipoAcao === 'executar_lote' || tipoAcao === 'matricular_alunos')
    ? contarItensLote(proposta?.dados)
    : 0;
  const alunosInvalidos = tipoAcao === 'cadastrar_alunos'
    ? (proposta?.alunos || []).some(aluno => !aluno?.nome?.trim() || Boolean(validarEmail(aluno?.email) || validarTelefone(aluno?.telefone)))
    : (tipoAcao === 'executar_lote' || tipoAcao === 'matricular_alunos')
      ? (proposta?.dados?.alunos_cadastrar || []).some(aluno => !aluno?.nome?.trim() || Boolean(validarEmail(aluno?.email) || validarTelefone(aluno?.telefone)))
      : false;
  const podeConfirmar = !ocupado && !alunosInvalidos && (
    tipoAcao === 'cadastrar_alunos'
      ? (proposta?.alunos?.length > 0)
      : (tipoAcao === 'executar_lote' || tipoAcao === 'matricular_alunos')
        ? totalItensLote > 0
        : true
  );
  const ultimaMensagem = mensagens.at(-1)?.texto;

  useEffect(() => {
    if (aberto) registrarInteracao?.();
  }, [aberto, registrarInteracao]);

  useEffect(() => {
    const area = conversaRef.current;
    if (!aberto || !area) { conversaVisivel.current = false; return; }
    if (mensagens.length > 0 || enviando) {
      // Ao abrir vai direto ao fim; depois, cada novidade rola suave.
      const suave = conversaVisivel.current && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      area.scrollTo({ top: area.scrollHeight, behavior: suave ? 'smooth' : 'auto' });
    }
    conversaVisivel.current = true;
  }, [aberto, mensagens.length, ultimaMensagem, enviando, erro, proposta?.id]);

  // Fim da resposta: no computador o foco volta ao campo (no celular isso abriria o teclado).
  useEffect(() => {
    const terminou = estavaEnviando.current && !enviando;
    estavaEnviando.current = enviando;
    if (!terminou || !aberto || !window.matchMedia?.('(pointer: fine)').matches) return;
    const foco = document.activeElement;
    if (!foco || foco === document.body || foco.closest('.consultor-compositor')) campoRef.current?.focus({ preventScroll: true });
  }, [enviando, aberto]);

  const enviar = (event) => {
    event.preventDefault();
    if (!podeEnviar) return;
    onEnviar(rascunho.trim());
    // O botão de enviar fica desabilitado: no computador o foco continua no campo.
    if (window.matchMedia?.('(pointer: fine)').matches) campoRef.current?.focus({ preventScroll: true });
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
                <div key={mensagem.id} className={`consultor-mensagem consultor-mensagem--${mensagem.autor === 'usuario' ? 'usuario' : 'consultor'}${(mensagem.relatorio || mensagem.consulta) ? ' consultor-mensagem--relatorio' : ''}`}>
                  <span className="consultor-mensagem__autor">
                    {mensagem.autor !== 'usuario' && <Avatar />}
                    {mensagem.autor === 'usuario' ? 'Você' : 'FluirIA'}
                    {mensagem.autor !== 'usuario' && mensagem.texto.startsWith('Revisão cancelada.') && <span className="consultor-selo consultor-selo--neutro">Cancelada</span>}
                  </span>
                  {mensagem.autor === 'usuario' ? (
                    <>
                      {mensagem.texto.replace(FOTO_ENVIADA, '') && <p>{mensagem.texto.replace(FOTO_ENVIADA, '')}</p>}
                      {FOTO_ENVIADA.test(mensagem.texto) && <span className="consultor-foto-enviada"><ConsultorIcon nome="image" />Foto enviada</span>}
                    </>
                  ) : <TextoRico texto={mensagem.texto} />}
                  {mensagem.falhou && (
                    <div className="consultor-falha">
                      <span className="consultor-falha__situacao"><Simbolo nome="alerta" />Não enviada</span>
                      {mensagem.id === falhaId && tentarNovamente && !proposta && (
                        <button type="button" className="consultor-falha__tentar" disabled={ocupado} onClick={tentarNovamente}><ConsultorIcon nome="restart_alt" />Tentar novamente</button>
                      )}
                    </div>
                  )}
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

                      {mensagem.relatorio.dados_interativos && (
                        <CardConsultaInterativo
                          mensagemId={mensagem.id}
                          estrutura={mensagem.relatorio.dados_interativos}
                          ehRelatorio
                          onExecutarAcao={executarAcaoCardConsulta}
                          onRegistrarInteracao={registrarInteracao}
                        />
                      )}
                    </div>
                  )}

                  {mensagem.consulta && (
                    <CardConsultaInterativo
                      mensagemId={mensagem.id}
                      estrutura={mensagem.consulta}
                      onExecutarAcao={executarAcaoCardConsulta}
                      onRegistrarInteracao={registrarInteracao}
                    />
                  )}
                  {mensagem.autor !== 'usuario' && <CopiarResposta texto={mensagem.texto} />}
                </div>
              ))}
            </div>
          )}
          {enviando && <p className="consultor-pensando" role="status"><Avatar /><span aria-hidden="true" className="consultor-ondas"><i /><i /><i /></span>A FluirIA está pensando…</p>}
          {proposta && (
            <form className="consultor-proposta" onSubmit={event => { event.preventDefault(); if (podeConfirmar) confirmar(); }}>
              <div className="consultor-proposta__topo">
                <Avatar />
                <h3>
                  {tipoAcao === 'cadastrar_alunos' ? 'Revisão de Cadastro'
                    : tipoAcao === 'matricular_alunos' ? 'Confirmação de Matrículas em Lote'
                      : tipoAcao === 'executar_lote' ? 'Revisão de Pacote em Lote'
                        : tipoAcao === 'remover_aluno' || tipoAcao === 'remover_turma' ? 'Confirmação de Exclusão'
                          : tipoAcao === 'atualizar_aluno' || tipoAcao === 'atualizar_turma' ? 'Confirmação de Alteração'
                            : tipoAcao === 'criar_turma' ? 'Confirmação de Nova Turma'
                              : tipoAcao === 'vincular_plano' ? 'Confirmação de Plano'
                                : tipoAcao === 'registrar_pagamento' ? 'Confirmação de Pagamento'
                                  : tipoAcao === 'gerar_relatorio' ? 'Confirmação de Relatório'
                                    : 'Confirmação de Consulta'}
                </h3>
                <span className={`consultor-selo consultor-selo--${/^remover_/.test(tipoAcao) ? 'perigo' : 'aviso'}`}>
                  {confirmando ? 'Processando' : confirmacaoPendente ? 'Sem resposta ainda' : 'Aguardando você'}
                </span>
              </div>

              <p className="consultor-proposta__explicacao">
                {proposta.explicacao || 'Confira os dados abaixo antes de autorizar. Nenhuma alteração é feita no estúdio sem a sua confirmação.'}
              </p>

              {tipoAcao === 'cadastrar_alunos' && (
                <>
                  {proposta.alunos?.map((aluno, indice) => {
                    const erroEmailAluno = validarEmail(aluno.email);
                    const erroTelefoneAluno = validarTelefone(aluno.telefone);
                    return (
                      <fieldset key={`${proposta.id}-${indice}`} disabled={confirmando}>
                        <legend>Aluno {indice + 1}</legend>
                        <label>Nome
                          <input aria-label={`Nome do aluno ${indice + 1}`} autoComplete="off" required maxLength={200} value={aluno.nome} onChange={event => editarAluno(indice, 'nome', event.target.value)} />
                        </label>
                        <label>E-mail (opcional)
                          <input aria-label={`E-mail do aluno ${indice + 1}`} aria-invalid={Boolean(erroEmailAluno)} autoComplete="off" type="email" placeholder="Opcional" maxLength={254} value={aluno.email} onChange={event => editarAluno(indice, 'email', event.target.value)} />
                          {erroEmailAluno && <span className="consultor-campo-erro form-error" role="alert">{erroEmailAluno}</span>}
                        </label>
                        <label>Telefone (opcional)
                          <input aria-label={`Telefone do aluno ${indice + 1}`} aria-invalid={Boolean(erroTelefoneAluno)} autoComplete="off" type="tel" placeholder="Opcional" maxLength={30} value={aluno.telefone} onChange={event => editarAluno(indice, 'telefone', event.target.value)} />
                          {erroTelefoneAluno && <span className="consultor-campo-erro form-error" role="alert">{erroTelefoneAluno}</span>}
                        </label>
                        <button type="button" className="consultor-texto-botao" onClick={() => removerAluno(indice)} aria-label={`Remover aluno ${indice + 1} da revisão`}>Remover da lista</button>
                      </fieldset>
                    );
                  })}
                  {(!proposta.alunos || proposta.alunos.length === 0) && <p>Todos os alunos foram removidos. Cancele para enviar uma nova solicitação.</p>}
                </>
              )}

              {(tipoAcao === 'executar_lote' || tipoAcao === 'matricular_alunos') && proposta.dados && (
                <div className="consultor-lote">
                  {proposta.dados.alunos_cadastrar?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Novos Alunos ({proposta.dados.alunos_cadastrar.length})</h4>
                      {proposta.dados.alunos_cadastrar.map((aluno, indice) => {
                        const erroEmailLote = validarEmail(aluno.email);
                        const erroTelefoneLote = validarTelefone(aluno.telefone);
                        return (
                          <fieldset key={`cad-aluno-${indice}`} disabled={confirmando}>
                            <legend>Aluno {indice + 1}</legend>
                            <label>Nome
                              <input
                                aria-label={`Nome do novo aluno ${indice + 1}`}
                                autoComplete="off"
                                required
                                maxLength={200}
                                value={aluno.nome || ''}
                                onChange={event => editarItemLote?.('alunos_cadastrar', indice, 'nome', event.target.value)}
                              />
                            </label>
                            <label>E-mail (opcional)
                              <input
                                aria-label={`E-mail do novo aluno ${indice + 1}`}
                                aria-invalid={Boolean(erroEmailLote)}
                                autoComplete="off"
                                type="email"
                                placeholder="Opcional"
                                maxLength={254}
                                value={aluno.email || ''}
                                onChange={event => editarItemLote?.('alunos_cadastrar', indice, 'email', event.target.value)}
                              />
                              {erroEmailLote && <span className="consultor-campo-erro form-error" role="alert">{erroEmailLote}</span>}
                            </label>
                            <label>Telefone (opcional)
                              <input
                                aria-label={`Telefone do novo aluno ${indice + 1}`}
                                aria-invalid={Boolean(erroTelefoneLote)}
                                autoComplete="off"
                                type="tel"
                                placeholder="Opcional"
                                maxLength={30}
                                value={aluno.telefone || ''}
                                onChange={event => editarItemLote?.('alunos_cadastrar', indice, 'telefone', event.target.value)}
                              />
                              {erroTelefoneLote && <span className="consultor-campo-erro form-error" role="alert">{erroTelefoneLote}</span>}
                            </label>
                            <button type="button" className="consultor-texto-botao" onClick={() => removerItemLote?.('alunos_cadastrar', indice)}>
                              Remover da lista
                            </button>
                          </fieldset>
                        );
                      })}
                    </section>
                  )}

                  {proposta.dados.turmas_criar?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Novas Turmas / Aulas ({proposta.dados.turmas_criar.length})</h4>
                      {proposta.dados.turmas_criar.map((turma, indice) => (
                        <fieldset key={`cad-turma-${indice}`} disabled={confirmando}>
                          <legend>Turma {indice + 1}</legend>
                          <label>Nome da turma
                            <input
                              aria-label={`Nome da nova turma ${indice + 1}`}
                              autoComplete="off"
                              required
                              maxLength={120}
                              value={turma.nome || ''}
                              onChange={event => editarItemLote?.('turmas_criar', indice, 'nome', event.target.value)}
                            />
                          </label>
                          <div className="consultor-lote__grade-2">
                            <label>Início
                              <input
                                aria-label={`Horário de início da turma ${indice + 1}`}
                                autoComplete="off"
                                required
                                value={turma.horario_inicio || ''}
                                onChange={event => editarItemLote?.('turmas_criar', indice, 'horario_inicio', event.target.value)}
                              />
                            </label>
                            <label>Término
                              <input
                                aria-label={`Horário de término da turma ${indice + 1}`}
                                autoComplete="off"
                                required
                                value={turma.horario_fim || ''}
                                onChange={event => editarItemLote?.('turmas_criar', indice, 'horario_fim', event.target.value)}
                              />
                            </label>
                          </div>
                          {turma.dias_semana_nomes?.length > 0 && (
                            <p className="consultor-lote__detalhe">Dias: {turma.dias_semana_nomes.join(', ')}</p>
                          )}
                          {turma.criada_automaticamente && (
                            <span className="consultor-lote__selo">Aberta automaticamente para matrícula</span>
                          )}
                          <button type="button" className="consultor-texto-botao" onClick={() => removerItemLote?.('turmas_criar', indice)}>
                            Remover da lista
                          </button>
                        </fieldset>
                      ))}
                    </section>
                  )}

                  {proposta.dados.matriculas?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Matrículas em Aulas ({proposta.dados.matriculas.length})</h4>
                      {proposta.dados.matriculas.map((mat, indice) => (
                        <div key={`mat-${indice}`} className="consultor-resumo-card consultor-lote__card-item">
                          <div className="consultor-lote__card-info">
                            <p><strong>Aluno:</strong> {mat.aluno_nome}</p>
                            <p><strong>Turma / Aula:</strong> {mat.turma_nome} {mat.horario_exibicao ? `(${mat.horario_exibicao})` : ''}</p>
                            {mat.turma_criada_automaticamente && (
                              <span className="consultor-lote__selo">Nova turma será criada junto</span>
                            )}
                          </div>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('matriculas', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {proposta.dados.alunos_atualizar?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Alterações de Alunos ({proposta.dados.alunos_atualizar.length})</h4>
                      {proposta.dados.alunos_atualizar.map((item, indice) => (
                        <div key={`upd-a-${indice}`} className="consultor-resumo-card consultor-lote__card-item">
                          <div className="consultor-lote__card-info">
                            <p><strong>Aluno:</strong> {item.nome_atual}</p>
                            {item.novo_nome && <p>Novo nome: {item.novo_nome}</p>}
                            {item.novo_telefone && <p>Novo telefone: {item.novo_telefone}</p>}
                            {item.novo_email && <p>Novo e-mail: {item.novo_email}</p>}
                          </div>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('alunos_atualizar', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {proposta.dados.turmas_atualizar?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Alterações de Turmas ({proposta.dados.turmas_atualizar.length})</h4>
                      {proposta.dados.turmas_atualizar.map((item, indice) => (
                        <div key={`upd-t-${indice}`} className="consultor-resumo-card consultor-lote__card-item">
                          <div className="consultor-lote__card-info">
                            <p><strong>Turma:</strong> {item.nome_atual} {item.horario_atual ? `(${item.horario_atual})` : ''}</p>
                            {item.novo_nome && <p>Novo nome: {item.novo_nome}</p>}
                            {item.horario_inicio && <p>Novo horário: {item.horario_inicio}{item.horario_fim ? ` às ${item.horario_fim}` : ''}</p>}
                          </div>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('turmas_atualizar', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {proposta.dados.planos_vincular?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Vínculos de Planos ({proposta.dados.planos_vincular.length})</h4>
                      {proposta.dados.planos_vincular.map((item, indice) => (
                        <div key={`pl-${indice}`} className="consultor-resumo-card consultor-lote__card-item">
                          <div className="consultor-lote__card-info">
                            <p><strong>{item.aluno_nome}</strong> → {item.plano_nome} {item.valor_ciclo ? `(${item.valor_ciclo})` : ''}</p>
                            <p>Vencimento: dia {item.dia_vencimento}</p>
                          </div>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('planos_vincular', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {proposta.dados.pagamentos_registrar?.length > 0 && (
                    <section className="consultor-lote__secao">
                      <h4>Pagamentos a Registrar ({proposta.dados.pagamentos_registrar.length})</h4>
                      {proposta.dados.pagamentos_registrar.map((item, indice) => (
                        <div key={`pg-${indice}`} className="consultor-resumo-card consultor-lote__card-item">
                          <div className="consultor-lote__card-info">
                            <p><strong>{item.aluno_nome}</strong> — {item.valor_formatado} ({String(item.meio || 'pix').toUpperCase()})</p>
                            {item.vencimento && <p>Vencimento: {item.vencimento}</p>}
                          </div>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('pagamentos_registrar', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {(proposta.dados.alunos_remover?.length > 0 || proposta.dados.turmas_remover?.length > 0) && (
                    <section className="consultor-lote__secao">
                      <h4>Exclusões em Lote</h4>
                      {proposta.dados.alunos_remover?.map((item, indice) => (
                        <div key={`rem-a-${indice}`} className="consultor-alerta-card consultor-lote__card-item">
                          <p>Excluir aluno: <strong>{item.aluno_nome}</strong></p>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('alunos_remover', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                      {proposta.dados.turmas_remover?.map((item, indice) => (
                        <div key={`rem-t-${indice}`} className="consultor-alerta-card consultor-lote__card-item">
                          <p>Excluir turma: <strong>{item.turma_nome}</strong> {item.horario ? `(${item.horario})` : ''}</p>
                          <button type="button" disabled={confirmando} className="consultor-texto-botao" onClick={() => removerItemLote?.('turmas_remover', indice)}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </section>
                  )}

                  {totalItensLote === 0 && (
                    <p>Todos os itens do lote foram removidos. Cancele para enviar uma nova solicitação.</p>
                  )}
                </div>
              )}

              {tipoAcao === 'atualizar_aluno' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Aluno', proposta.dados.nome_atual],
                    ['Novo nome', proposta.dados.novo_nome],
                    ['Novo telefone', proposta.dados.novo_telefone],
                    ['Novo e-mail', proposta.dados.novo_email],
                  ]} />
                </div>
              )}

              {tipoAcao === 'remover_aluno' && proposta.dados && (
                <div className="consultor-alerta-card">
                  <p>O aluno <strong>{proposta.dados.aluno_nome}</strong> deixará de fazer parte da lista de alunos do estúdio.</p>
                </div>
              )}

              {tipoAcao === 'consultar_alunos' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <label>Filtro de busca (opcional — deixe vazio para todos)
                    <input
                      aria-label="Filtro de busca de alunos"
                      placeholder="Todos os alunos"
                      disabled={confirmando}
                      value={proposta.dados.termo || ''}
                      onChange={e => editarDadosProposta?.('termo', e.target.value)}
                    />
                  </label>
                </div>
              )}

              {tipoAcao === 'consultar_turmas' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <div className="consultor-lote__grade-2">
                    <label>Filtro por turma ou aluno
                      <input
                        aria-label="Filtro de turmas"
                        placeholder="Todas as turmas"
                        disabled={confirmando}
                        value={proposta.dados.termo || ''}
                        onChange={e => editarDadosProposta?.('termo', e.target.value)}
                      />
                    </label>
                    <label>Horário específico
                      <input
                        aria-label="Horário específico"
                        placeholder="Qualquer horário (ex: 09:00)"
                        disabled={confirmando}
                        value={proposta.dados.horario || ''}
                        onChange={e => editarDadosProposta?.('horario', e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              )}

              {tipoAcao === 'consultar_agenda' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <div className="consultor-lote__grade-2">
                    <label>Data (AAAA-MM-DD ou todos)
                      <input
                        aria-label="Data da agenda"
                        disabled={confirmando}
                        value={proposta.dados.todos_os_dias ? 'todos' : (proposta.dados.data || '')}
                        onChange={e => {
                          const val = e.target.value;
                          editarDadosProposta?.('data', val);
                          editarDadosProposta?.('todos_os_dias', val.trim().toLowerCase() === 'todos');
                        }}
                      />
                    </label>
                    <label>Horário específico (opcional)
                      <input
                        aria-label="Horário da agenda"
                        placeholder="Todos os horários"
                        disabled={confirmando}
                        value={proposta.dados.horario || ''}
                        onChange={e => editarDadosProposta?.('horario', e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              )}

              {tipoAcao === 'criar_turma' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Nova turma', proposta.dados.nome],
                    ['Horário', `${proposta.dados.horario_inicio} às ${proposta.dados.horario_fim}`],
                    ['Dias', proposta.dados.dias_semana_nomes?.join(', ')],
                  ]} />
                </div>
              )}

              {tipoAcao === 'atualizar_turma' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Turma', `${proposta.dados.nome_atual} (${proposta.dados.horario_atual})`],
                    ['Novo nome', proposta.dados.novo_nome],
                    ['Novo início', proposta.dados.horario_inicio],
                    ['Novo término', proposta.dados.horario_fim],
                    ['Novos dias', proposta.dados.dias_semana_nomes?.join(', ')],
                  ]} />
                </div>
              )}

              {tipoAcao === 'remover_turma' && proposta.dados && (
                <div className="consultor-alerta-card">
                  <p>A turma <strong>{proposta.dados.turma_nome}</strong> ({proposta.dados.horario}) será removida do estúdio.</p>
                </div>
              )}

              {tipoAcao === 'consultar_financeiro' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <div className="consultor-lote__grade-2">
                    <label>Consulta financeira
                      <select
                        aria-label="Tipo de consulta financeira"
                        disabled={confirmando}
                        value={proposta.dados.tipo_consulta || 'mensalidades'}
                        onChange={e => editarDadosProposta?.('tipo_consulta', e.target.value)}
                      >
                        <option value="mensalidades">Mensalidades</option>
                        <option value="planos">Planos ativos</option>
                        <option value="resumo">Resumo do mês</option>
                      </select>
                    </label>
                    <label>Situação (opcional)
                      <select
                        aria-label="Situação financeira"
                        disabled={confirmando || (proposta.dados.tipo_consulta || 'mensalidades') !== 'mensalidades'}
                        value={proposta.dados.status || ''}
                        onChange={e => editarDadosProposta?.('status', e.target.value)}
                      >
                        <option value="">Todas</option>
                        <option value="pendente">Pendente</option>
                        <option value="vencido">Vencido</option>
                        <option value="pago">Pago</option>
                        <option value="parcial">Parcial</option>
                      </select>
                    </label>
                  </div>
                  {proposta.dados.aluno_nome && (
                    <p style={{ marginTop: 8 }}><strong>Aluno:</strong> {proposta.dados.aluno_nome}</p>
                  )}
                </div>
              )}

              {tipoAcao === 'vincular_plano' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Aluno', proposta.dados.aluno_nome],
                    ['Plano', `${proposta.dados.plano_nome} (${proposta.dados.valor_ciclo})`],
                    ['Dia de vencimento', `todo dia ${proposta.dados.dia_vencimento}`],
                  ]} />
                </div>
              )}

              {tipoAcao === 'registrar_pagamento' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Aluno', proposta.dados.aluno_nome],
                    ['Mensalidade', `${proposta.dados.plano_nome} (venc. ${proposta.dados.vencimento})`],
                    ['Valor', proposta.dados.valor_formatado],
                    ['Meio', String(proposta.dados.meio || 'pix').toUpperCase()],
                  ]} />
                </div>
              )}

              {tipoAcao === 'gerar_relatorio' && proposta.dados && (
                <div className="consultor-resumo-card">
                  <Dados itens={[
                    ['Relatório', proposta.dados.titulo_relatorio || 'Relatório Geral do Estúdio'],
                    ['Período analisado', proposta.dados.periodo_descricao || 'Mês atual'],
                  ]} />
                </div>
              )}

              {confirmacaoPendente && !confirmando && <p role="status">Aguardando confirmação. Caso a conexão tenha oscilado, você pode tentar confirmar novamente ou cancelar.</p>}

              <div className="consultor-proposta__acoes">
                <button type="button" disabled={confirmando} onClick={cancelarProposta}>Cancelar</button>
                <button type="submit" disabled={!podeConfirmar}>
                  {confirmando ? 'Processando…'
                    : confirmacaoPendente ? 'Tentar novamente'
                      : tipoAcao === 'cadastrar_alunos' ? `Confirmar ${proposta.alunos?.length || 0} aluno(s)`
                        : (tipoAcao === 'executar_lote' || tipoAcao === 'matricular_alunos') ? `Confirmar ${totalItensLote} ação(ões)`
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
          {erro && <p className="form-error consultor-erro" role="alert"><Simbolo nome="alerta" /><span>{erro}</span></p>}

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
                  <span className="consultor-ondas consultor-ondas--voz" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                  Ouvindo ({formatarDuracaoAudio(segundosAudio)}) — {segundosAudio > 6 ? 'Modo Whisper (áudio longo)' : 'Modo rápido ao vivo'} • encerra após 5s em silêncio
                </p>
              )}
              {transcrevendoAudio && (
                <p className="consultor-status-pill" role="status">
                  <span className="consultor-ondas" aria-hidden="true"><i /><i /><i /></span>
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
              ref={campoRef}
              aria-label="Sua mensagem para a FluirIA"
              placeholder={gravandoAudio ? 'Fale agora com a FluirIA…' : 'Escreva sua mensagem ou toque no microfone…'}
              value={rascunho}
              onChange={event => onRascunhoChange(event.target.value)}
              onKeyDown={event => {
                // Enter sem Shift nunca quebra linha; com resposta pendente também não envia de novo.
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) enviar(event);
              }}
              disabled={confirmando || lendoImagem || transcrevendoAudio || !!proposta}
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
