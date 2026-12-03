import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import ToastTemporizado from '../../components/Toast/ToastTemporizado';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import * as aulasService from '../../services/aulasService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as frequenciaService from '../../services/frequenciaService';
import * as usuariosService from '../../services/usuariosService';
import api from '../../services/api';
import { hojeISO } from '../../utils';
import { aulaNaData, dataAulaISO, dataLocal, formatarDataAula, vinculoAtivoNaData } from '../../utils/dataAula.js';
import { dataDoParametro } from '../../utils/agendaAulas.js';
import {
  getIniciais,
  getAvatarColor,
  formatarHorarioCurto,
  calcularResumoFrequencia,
  calcularAlteracoesNaoSalvas,
  marcarTodosPresenca,
  verificarChamadaPrevia,
} from '../../utils/frequenciaUtils';
import './FrequenciaScreen.css';

export default function FrequenciaScreen() {
  const { aulaId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { usuario } = useAuth();

  const [aulas, setAulas] = useState([]);
  const [aulaSelecionada, setAulaSelecionada] = useState(aulaId || null);
  const [alunosDaAula, setAlunosDaAula] = useState([]);
  const [frequencias, setFrequencias] = useState({}); // Baseline salvo no banco
  const [frequenciasTemporarias, setFrequenciasTemporarias] = useState({}); // Alterações locais em lote
  const [frequenciaDbIds, setFrequenciaDbIds] = useState({}); // alunoId -> id no DB
  const [professores, setProfessores] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [salvandoGeral, setSalvandoGeral] = useState(false);
  const [salvoComSucesso, setSalvoComSucesso] = useState(false);
  const [snack, setSnack] = useState(null);
  // Última marcação feita pela pessoa: só ela anima (dados carregados não).
  const [ultimaMarcacao, setUltimaMarcacao] = useState(null);
  const [modalResetAberto, setModalResetAberto] = useState(false);

  const dataParam = dataDoParametro(searchParams.get('data'));

  // Carrega alunos e frequências da turma na data de referência
  const carregarAlunos = useCallback(async (id, dataReferencia, isCurrent = () => true) => {
    const idAulaInt = parseInt(id, 10);
    if (isNaN(idAulaInt)) throw new Error('Identificador de turma inválido.');

    const dataAlvo = dataReferencia || hojeISO();

    const [alunos, freqs] = await Promise.all([
      aulaAlunoService.obterAlunosDeUmaAula(idAulaInt),
      frequenciaService.listarPorTurma(idAulaInt, dataAlvo),
    ]);

    if (!isCurrent()) return;

    const map = {};
    const dbIdsMap = {};
    for (const f of freqs) {
      map[f.alunoId.toString()] = f.presente;
      dbIdsMap[f.alunoId.toString()] = f.id;
    }

    const listaAlunos = Array.isArray(alunos) ? alunos : [];
    const alunosDoDia = listaAlunos.filter((al) => {
      const idStr = String(al.aluno_id || al.id);
      return map[idStr] !== undefined || vinculoAtivoNaData(al, dataAlvo);
    });

    setAlunosDaAula(alunosDoDia.length > 0 ? alunosDoDia : listaAlunos);
    setFrequencias(map);
    setFrequenciasTemporarias({ ...map });
    setFrequenciaDbIds(dbIdsMap);
    setEstado('sucesso');
  }, []);

  // Carga inicial de turmas e usuários
  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [aulasData, usersData] = await Promise.all([
        aulasService.listar(),
        usuariosService.listar().catch(() => []),
      ]);

      if (!isCurrent()) return;

      setAulas(aulasData);
      setProfessores(usersData);

      const hoje = hojeISO();
      const id = aulaId || aulasData.find((a) => aulaNaData(a, hoje))?.id || aulasData[0]?.id;
      setAulaSelecionada(id || null);

      if (id) {
        const turmaAlvo = aulasData.find((a) => String(a.id) === String(id));
        const dataRef = dataParam || (turmaAlvo?.tipoRecorrencia === 'pontual' ? dataAulaISO(turmaAlvo) : null) || hoje;
        await carregarAlunos(id, dataRef, isCurrent);
      } else {
        setEstado('sucesso');
      }
    } catch {
      if (isCurrent()) setEstado('erro');
    }
  }, [aulaId, dataParam, carregarAlunos]);

  useInitialLoad(carregar);
  const recarregar = () => {
    setEstado('carregando');
    carregar();
  };

  // Limpa feedback de sucesso após delay
  useEffect(() => {
    if (salvoComSucesso) {
      const t = setTimeout(() => setSalvoComSucesso(false), 2400);
      return () => clearTimeout(t);
    }
  }, [salvoComSucesso]);

  // Alterna o status do aluno (Presente: 1, Falta: 0, ou se clicar no já ativo, desmarca)
  const toggleStatusAluno = (alunoId, novoStatus) => {
    if (salvandoGeral) return;
    const key = String(alunoId);
    setUltimaMarcacao({ id: key, status: novoStatus });
    setFrequenciasTemporarias((prev) => {
      const atual = prev[key];
      // Se clicar no mesmo status já ativo, desmarca para pending (undefined)
      const valorFinal = atual === novoStatus ? undefined : novoStatus;
      return {
        ...prev,
        [key]: valorFinal,
      };
    });
  };

  // Ação rápida: marcar todos os alunos como presentes
  const handleMarcarTodosPresentes = () => {
    if (salvandoGeral || alunosDaAula.length === 0) return;
    const novoMapa = marcarTodosPresenca(alunosDaAula, 1);
    setFrequenciasTemporarias((prev) => ({
      ...prev,
      ...novoMapa,
    }));
    setSnack({ tipo: 'info', texto: 'Todos os alunos marcados como presentes! ✓' });
  };

  // Solicita confirmação antes de resetar
  const handlePedirConfirmacaoResetar = () => {
    const alteracoes = calcularAlteracoesNaoSalvas(alunosDaAula, frequenciasTemporarias, frequencias);
    if (alteracoes === 0) {
      setSnack({ tipo: 'info', texto: 'Nenhuma alteração para redefinir.' });
      return;
    }
    setModalResetAberto(true);
  };

  // Confirmação do reset
  const handleConfirmarReset = () => {
    setFrequenciasTemporarias({ ...frequencias });
    setModalResetAberto(false);
    setSnack({ tipo: 'info', texto: 'Marcações redefinidas para o estado salvo ✓' });
  };

  // Cálculos de resumo e estado
  const aulaInfo = aulas.find((a) => String(a.id) === String(aulaSelecionada));
  const dataPresencaAtiva = dataParam
    || (aulaInfo?.tipoRecorrencia === 'pontual' ? dataAulaISO(aulaInfo) : null)
    || hojeISO();

  // Salva toda a frequência do lote de uma vez
  const salvarFrequenciaGeral = async () => {
    if (salvandoGeral) return;
    const idAulaInt = parseInt(aulaSelecionada, 10);
    if (isNaN(idAulaInt)) return;

    const dataPresenca = dataPresencaAtiva;
    if (!dataLocal(dataPresenca)) {
      setSnack({ tipo: 'erro', texto: 'Defina a data da chamada antes de registrar a frequência.' });
      return;
    }

    setSalvandoGeral(true);
    try {
      const registros = [];

      for (const aluno of alunosDaAula) {
        const idAlunoInt = parseInt(aluno.aluno_id || aluno.id, 10);
        const key = idAlunoInt.toString();
        const presente = frequenciasTemporarias[key];
        const dbId = frequenciaDbIds[key];

        if (presente !== undefined && presente !== null) {
          if (dbId) {
            registros.push(
              api.put(`/frequencias/${dbId}`, {
                turma_id: idAulaInt,
                aula_id: idAulaInt,
                aluno_id: idAlunoInt,
                data_presenca: dataPresenca,
                presente,
              })
            );
          } else {
            registros.push(
              frequenciaService.registrar({
                turmaId: idAulaInt,
                aulaId: idAulaInt,
                alunoId: idAlunoInt,
                presente,
                dataPresenca,
              })
            );
          }
        }
      }

      if (registros.length > 0) {
        await Promise.all(registros);
      }

      await carregarAlunos(aulaSelecionada, dataPresenca);
      setSalvoComSucesso(true);
      setSnack({ tipo: 'sucesso', texto: 'Frequência salva com sucesso! ✓' });
    } catch (err) {
      console.error('Erro ao salvar frequência geral:', err);
      setSnack({ tipo: 'erro', texto: 'Erro ao salvar frequência. Verifique a conexão e tente novamente.' });
    } finally {
      setSalvandoGeral(false);
    }
  };

  const prof = aulaInfo ? professores.find((u) => String(u.id) === String(aulaInfo.usuarioId)) : null;
  const professorNome = prof ? prof.nome : (aulaInfo?.professorNome || 'Professor não atribuído');

  const resumo = useMemo(
    () => calcularResumoFrequencia(alunosDaAula, frequenciasTemporarias),
    [alunosDaAula, frequenciasTemporarias]
  );

  const alteracoesPendentes = useMemo(
    () => calcularAlteracoesNaoSalvas(alunosDaAula, frequenciasTemporarias, frequencias),
    [alunosDaAula, frequenciasTemporarias, frequencias]
  );

  const jaGravadaNoBanco = useMemo(
    () => verificarChamadaPrevia(frequencias),
    [frequencias]
  );

  // Aluno logado (se houver correspondência com a conta atual)
  const alunoUsuario = useMemo(() => {
    if (!usuario) return null;
    return alunosDaAula.find(
      (a) =>
        String(a.id) === String(usuario.id) ||
        String(a.aluno_id) === String(usuario.id) ||
        (a.email && usuario.email && a.email.toLowerCase() === usuario.email.toLowerCase())
    );
  }, [usuario, alunosDaAula]);

  const horarioFormatado = useMemo(() => {
    if (!aulaInfo) return '';
    const inicio = formatarHorarioCurto(aulaInfo.horarioInicio || aulaInfo.horario_inicio);
    const fim = formatarHorarioCurto(aulaInfo.horarioFim || aulaInfo.horario_fim);
    return inicio && fim ? `${inicio} – ${fim}` : (inicio || fim || '');
  }, [aulaInfo]);

  if (estado === 'carregando') {
    return (
      <AppLayout
        titulo="Frequência"
        compactHeader
        subtitulo={false}
        mostrarBottomNav={false}
        onVoltar={() => navigate(-1)}
        className="app-layout--frequencia app-layout--without-nav"
      >
        <EstadoCarregando mensagem="Carregando dados da frequência..." />
      </AppLayout>
    );
  }

  if (estado === 'erro') {
    return (
      <AppLayout
        titulo="Frequência"
        compactHeader
        subtitulo={false}
        mostrarBottomNav={false}
        onVoltar={() => navigate(-1)}
        className="app-layout--frequencia app-layout--without-nav"
      >
        <EstadoErro
          mensagem="Erro ao carregar dados de frequência. Verifique sua conexão."
          onTentarNovamente={recarregar}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout
      titulo="Frequência"
      subtitulo={false}
      compactHeader
      mostrarBottomNav={false}
      onVoltar={() => navigate(-1)}
      className="app-layout--frequencia app-layout--without-nav"
    >
      <div className="freq-container">
        {/* Cabeçalho Limpo e Focado da Turma (Sem seletor de turmas, sem duplicidades) */}
        {aulaInfo ? (
          <section className="freq-class-header fade-slide-up" aria-label="Informações da turma">
            <div className="freq-class-header-top">
              <div className="freq-class-icon-badge" aria-hidden="true">
                <span className="material-icons">groups</span>
              </div>
              <div className="freq-class-title-wrap">
                <span className="freq-class-subtext">Chamada de Presença</span>
                <h2 className="freq-class-title">{aulaInfo.nome}</h2>
              </div>
            </div>

            <div className="freq-class-metadata">
              <div className="freq-meta-badge freq-meta-badge--time" title="Horário da aula">
                <span aria-hidden="true" className="material-icons">schedule</span>
                <strong>{horarioFormatado || 'Horário a definir'}</strong>
              </div>

              <div className="freq-meta-badge" title="Data da chamada">
                <span aria-hidden="true" className="material-icons">calendar_today</span>
                <span>{formatarDataAula({ data: dataPresencaAtiva })}</span>
              </div>

              <div className="freq-meta-badge freq-meta-badge--prof" title="Professor da turma">
                <span aria-hidden="true" className="material-icons">person</span>
                <span>{professorNome}</span>
              </div>

              {jaGravadaNoBanco && (
                <div className="freq-meta-badge freq-meta-badge--recorded" title="Chamada já gravada no sistema">
                  <span aria-hidden="true" className="material-icons">verified</span>
                  <span>Chamada realizada</span>
                </div>
              )}
            </div>
          </section>
        ) : (
          <EstadoVazio
            titulo="Turma não encontrada"
            subtitulo="A turma selecionada não existe ou foi removida."
            icone="event_busy"
          />
        )}

        {/* Notificação especial caso o usuário logado seja um aluno nesta aula */}
        {alunoUsuario && (
          <section className="freq-aluno-self-card fade-slide-up" aria-label="Sua frequência">
            <div className="freq-aluno-self-header">
              <span aria-hidden="true" className="material-icons">account_circle</span>
              <div>
                <span className="freq-aluno-self-title">Sua presença nesta aula</span>
                <span className="freq-aluno-self-subtitle">{alunoUsuario.nome}</span>
              </div>
            </div>
            <div className="freq-aluno-self-status">
              {frequenciasTemporarias[String(alunoUsuario.aluno_id || alunoUsuario.id)] === 1 && (
                <span className="freq-pill freq-pill--presente">
                  <span aria-hidden="true" className="material-icons">check_circle</span>
                  Presente confirmada
                </span>
              )}
              {frequenciasTemporarias[String(alunoUsuario.aluno_id || alunoUsuario.id)] === 0 && (
                <span className="freq-pill freq-pill--falta">
                  <span aria-hidden="true" className="material-icons">cancel</span>
                  Falta registrada
                </span>
              )}
              {frequenciasTemporarias[String(alunoUsuario.aluno_id || alunoUsuario.id)] === undefined && (
                <span className="freq-pill freq-pill--pendente">
                  <span aria-hidden="true" className="material-icons">schedule</span>
                  Aguardando chamada
                </span>
              )}
            </div>
          </section>
        )}

        {/* Estado vazio: turma sem alunos matriculados */}
        {aulaSelecionada && alunosDaAula.length === 0 && (
          <EstadoVazio
            titulo="Nenhum aluno matriculado"
            subtitulo="Esta turma ainda não possui alunos vinculados para controle de frequência."
            icone="person_off"
          />
        )}

        {/* Conteúdo da chamada com alunos matriculados */}
        {aulaSelecionada && alunosDaAula.length > 0 && (
          <>
            {/* Barra de Resumo e Ação Rápida */}
            <section className="freq-summary-bar fade-slide-up" aria-label="Resumo da presença">
              <div className="freq-summary-counters">
                <div className="freq-stat-pill freq-stat-pill--presente" title="Alunos presentes">
                  <span aria-hidden="true" className="freq-stat-dot freq-stat-dot--presente" />
                  <span key={resumo.presentes} className="freq-stat-num">{resumo.presentes}</span>
                  <span className="freq-stat-label">presentes</span>
                </div>

                <div className="freq-stat-pill freq-stat-pill--falta" title="Alunos ausentes">
                  <span aria-hidden="true" className="freq-stat-dot freq-stat-dot--falta" />
                  <span key={resumo.ausentes} className="freq-stat-num">{resumo.ausentes}</span>
                  <span className="freq-stat-label">faltas</span>
                </div>

                <div
                  className={`freq-stat-pill freq-stat-pill--pendente ${resumo.pendentes > 0 ? 'freq-stat-pill--alert' : ''}`}
                  title="Alunos pendentes de marcação"
                >
                  <span aria-hidden="true" className="freq-stat-dot freq-stat-dot--pendente" />
                  <span key={resumo.pendentes} className="freq-stat-num">{resumo.pendentes}</span>
                  <span className="freq-stat-label">pendentes</span>
                </div>
              </div>

              {/* Ação rápida: Marcar todos como presentes */}
              <button
                type="button"
                className="freq-quick-action-btn"
                onClick={handleMarcarTodosPresentes}
                disabled={salvandoGeral}
                title="Marcar todos os alunos da turma como presentes"
                aria-label="Marcar todos os alunos como presentes"
              >
                <span aria-hidden="true" className="material-icons">done_all</span>
                <span>Todos presentes</span>
              </button>
            </section>

            {/* Lista de Alunos com Toggle Segmentado */}
            <section className="freq-student-list" aria-label="Lista de alunos matriculados">
              <header className="freq-list-header">
                <span className="freq-list-title">Alunos Matriculados ({alunosDaAula.length})</span>
                {resumo.chamadaConcluida && (
                  <span className="freq-completed-badge" aria-label="Todos os alunos avaliados">
                    <span aria-hidden="true" className="material-icons">task_alt</span>
                    Chamada preenchida
                  </span>
                )}
              </header>

              <div className="freq-cards-container">
                {alunosDaAula.map((aluno, index) => {
                  const id = String(aluno.aluno_id || aluno.id);
                  const nome = aluno.nome || `Aluno #${id}`;
                  const status = frequenciasTemporarias[id]; // 1 = Presente, 0 = Falta, undefined = Pendente
                  const isCurrentUser = alunoUsuario && String(alunoUsuario.aluno_id || alunoUsuario.id) === id;
                  const iniciais = getIniciais(nome);
                  const avatarColor = getAvatarColor(id || nome);

                  let cardStatusClass = 'freq-card--pendente';
                  if (status === 1) cardStatusClass = 'freq-card--presente';
                  else if (status === 0) cardStatusClass = 'freq-card--falta';

                  return (
                    <article
                      key={id || index}
                      className={`freq-student-card fade-slide-up ${cardStatusClass} ${isCurrentUser ? 'freq-student-card--self' : ''}`}
                      style={{ animationDelay: `${Math.min(index * 25, 250)}ms` }}
                    >
                      <div className="freq-card-main">
                        {/* Avatar com Iniciais distintas ou Foto */}
                        <div
                          className="freq-avatar"
                          style={{
                            backgroundColor: avatarColor.bg,
                            color: avatarColor.text,
                            borderColor: avatarColor.border,
                          }}
                          aria-hidden="true"
                        >
                          {aluno.foto || aluno.avatar ? (
                            <img
                              src={aluno.foto || aluno.avatar}
                              alt=""
                              className="freq-avatar-img"
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                          ) : (
                            <span>{iniciais}</span>
                          )}
                        </div>

                        {/* Nome do Aluno e Tags */}
                        <div className="freq-card-info">
                          <div className="freq-name-row">
                            <span className="freq-student-name" title={nome}>{nome}</span>
                            {isCurrentUser && <span className="freq-badge-self">Você</span>}
                          </div>

                          {/* Indicador de Status com Ícone */}
                          <div className="freq-status-indicator">
                            {status === 1 && (
                              <span className="freq-status-tag freq-status-tag--presente">
                                <span aria-hidden="true" className="material-icons">check_circle</span>
                                Presente
                              </span>
                            )}
                            {status === 0 && (
                              <span className="freq-status-tag freq-status-tag--falta">
                                <span aria-hidden="true" className="material-icons">cancel</span>
                                Ausente
                              </span>
                            )}
                            {status === undefined && (
                              <span className="freq-status-tag freq-status-tag--pendente">
                                <span aria-hidden="true" className="material-icons">radio_button_unchecked</span>
                                Pendente
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Controle Segmentado de Frequência (Presente / Falta) */}
                        <div
                          className="freq-segmented-control"
                          role="group"
                          aria-label={`Frequência de ${nome}`}
                        >
                          <button
                            type="button"
                            className={`freq-segment-btn freq-segment-btn--presente ${status === 1 ? 'freq-segment-btn--active' : ''} ${status === 1 && ultimaMarcacao?.id === id && ultimaMarcacao.status === 1 ? 'freq-segment-btn--pop' : ''}`}
                            onClick={() => toggleStatusAluno(id, 1)}
                            disabled={salvandoGeral}
                            aria-pressed={status === 1}
                            aria-label={`Marcar ${nome} como presente`}
                          >
                            <span aria-hidden="true" className="material-icons">
                              {status === 1 ? 'check_circle' : 'check'}
                            </span>
                            <span className="freq-segment-label">Presente</span>
                          </button>

                          <button
                            type="button"
                            className={`freq-segment-btn freq-segment-btn--falta ${status === 0 ? 'freq-segment-btn--active' : ''} ${status === 0 && ultimaMarcacao?.id === id && ultimaMarcacao.status === 0 ? 'freq-segment-btn--balanco' : ''}`}
                            onClick={() => toggleStatusAluno(id, 0)}
                            disabled={salvandoGeral}
                            aria-pressed={status === 0}
                            aria-label={`Marcar ${nome} como falta`}
                          >
                            <span aria-hidden="true" className="material-icons">
                              {status === 0 ? 'cancel' : 'close'}
                            </span>
                            <span className="freq-segment-label">Falta</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* Barra de Ações Fixa/Sticky no Rodapé (Salvar e Resetar) */}
        {aulaSelecionada && alunosDaAula.length > 0 && (
          <aside
            className="freq-sticky-bar freq-sticky-bar--no-nav"
            aria-label="Ações de salvar frequência"
          >
            <div className="freq-sticky-inner">
              <div className="freq-sticky-left">
                {alteracoesPendentes > 0 ? (
                  <span className="freq-changes-pill" title={`${alteracoesPendentes} alterações não salvas`}>
                    <span aria-hidden="true" className="freq-pulsing-dot" />
                    <strong>{alteracoesPendentes}</strong>
                    <span className="freq-changes-text">
                      {alteracoesPendentes === 1 ? 'alteração' : 'alterações'}
                    </span>
                  </span>
                ) : (
                  <span className="freq-synced-pill" title="Todas as presenças sincronizadas com o banco">
                    <span aria-hidden="true" className="material-icons">check</span>
                    <span>Salvo</span>
                  </span>
                )}

                <button
                  type="button"
                  className="freq-btn-reset"
                  onClick={handlePedirConfirmacaoResetar}
                  disabled={salvandoGeral || alteracoesPendentes === 0}
                  title="Descartar alterações e restaurar as frequências salvas"
                  aria-label="Resetar frequência para a última versão salva"
                >
                  <span aria-hidden="true" className="material-icons">restart_alt</span>
                  <span className="freq-btn-reset-label">Resetar</span>
                </button>
              </div>

              <div className="freq-sticky-right">
                <button
                  type="button"
                  className={`freq-btn-save ${salvoComSucesso ? 'freq-btn-save--success' : ''}`}
                  onClick={salvarFrequenciaGeral}
                  disabled={salvandoGeral}
                  aria-label="Salvar frequência da turma"
                >
                  {salvandoGeral ? (
                    <>
                      <span aria-hidden="true" className="freq-spinner" />
                      <span>Salvando...</span>
                    </>
                  ) : salvoComSucesso ? (
                    <>
                      <span aria-hidden="true" className="material-icons">check_circle</span>
                      <span>Salvo!</span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true" className="material-icons">save</span>
                      <span className="freq-btn-save-label-full">Salvar Frequência</span>
                      <span className="freq-btn-save-label-short">Salvar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Modal de Confirmação para Resetar */}
      <ModalFormulario
        titulo="Descartar alterações?"
        aberto={modalResetAberto}
        onFechar={() => setModalResetAberto(false)}
        rodape={
          <div className="freq-modal-actions">
            <button
              type="button"
              className="freq-modal-btn freq-modal-btn--cancel"
              onClick={() => setModalResetAberto(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="freq-modal-btn freq-modal-btn--confirm"
              onClick={handleConfirmarReset}
            >
              Sim, descartar
            </button>
          </div>
        }
      >
        <p className="freq-modal-message">
          Você tem <strong>{alteracoesPendentes}</strong> alterações não salvas na turma.
          Deseja reverter todas as marcações para os dados gravados no banco de dados?
        </p>
      </ModalFormulario>

      {/* Toast Flutuante com feedback de estados */}
      {snack && (
        <ToastTemporizado
          key={`${snack.tipo}-${snack.texto}`}
          duracao={3000}
          onFim={() => setSnack(null)}
          className={`freq-toast freq-toast--${snack.tipo || 'info'} freq-toast--no-nav`}
        >
          <span aria-hidden="true" className="material-icons">
            {snack.tipo === 'sucesso' ? 'check_circle' : snack.tipo === 'erro' ? 'error_outline' : 'info'}
          </span>
          <span>{snack.texto}</span>
        </ToastTemporizado>
      )}
    </AppLayout>
  );
}
