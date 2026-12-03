import { useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import { useAuth } from '../../hooks/useAuth';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro } from '../../components/EstadoVisual/EstadoVisual';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import PlanosAlunoModal from '../../components/PlanosAluno/PlanosAlunoModal';
import PagamentoModal from '../../components/PagamentoModal/PagamentoModal';
import AnelPlanoDoAluno from '../../components/PlanosAluno/AnelPlano';
import SecaoAvaliacoesAluno from '../../components/AvaliacoesAluno/SecaoAvaliacoesAluno';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import BotaoPrimario, { BotaoOutline, BotaoTexto } from '../../components/BotaoPrimario/BotaoPrimario';
import * as alunosService from '../../services/alunosService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as aulasService from '../../services/aulasService';
import * as frequenciaService from '../../services/frequenciaService';
import * as usuariosService from '../../services/usuariosService';
import * as financeiroService from '../../services/financeiroService';
import AlertasPlanos from '../../components/AlertasPlanos/AlertasPlanos';
import { inicial, frequenciaPercentual, formatarDataSimples, hojeISO } from '../../utils';
import {
  iniciosJanelasFinanceiras,
  planoAtualDoAluno,
  valorEmCentavos,
  proximaParcelaEPlanoFuturo,
  removerMensalidadesDuplicadas,
  situacaoFinanceiraDoAluno,
} from '../../utils/situacaoFinanceira.js';
import { validarEmail, validarTelefone } from '../../utils/validacoes.js';
import { podeGerirPlanos } from '../../utils/planoAluno.js';
import './DetalheAlunoScreen.css';

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export default function DetalheAlunoScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  // Fail-closed: professor ou perfil ausente não consulta /financeiro nem vê blocos financeiros.
  const podeFinanceiro = podeGerirPlanos(usuario);
  const [aluno, setAluno] = useState(null);
  const [historico, setHistorico] = useState([]);
  const [financeiro, setFinanceiro] = useState({ disponivel: true, plano: null, situacao: null });
  const [metricas, setMetricas] = useState({
    presencas: 0,
    faltas: 0,
    frequencia: 0,
    totalAulas: 0,
  });
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [planosOpen, setPlanosOpen] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const [planoOcupado, setPlanoOcupado] = useState(false);
  const [versaoAlertas, setVersaoAlertas] = useState(0);
  const [adiantamento, setAdiantamento] = useState({ proxima: null, planoFuturo: null });
  const [pagamentoOpen, setPagamentoOpen] = useState(false);
  const [avisoPagamento, setAvisoPagamento] = useState('');

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const alunoIdInt = parseInt(id, 10);
      const referencia = hojeISO();
      const consultaFinanceira = !podeFinanceiro
        ? Promise.resolve(null)
        : Promise.all(
            iniciosJanelasFinanceiras(referencia).map((inicio) => (
              financeiroService.listarMensalidades({ inicio, meses: 4, alunoId: alunoIdInt })
            )),
          ).then(removerMensalidadesDuplicadas).catch(() => null);

      const [alunoData, aulasAluno, todasAulas, todasFreqs, listaUsuarios, mensalidades, abertas] = await Promise.all([
        alunosService.buscarPorId(id),
        aulaAlunoService.obterAulasDeUmAluno(alunoIdInt).catch(() => []),
        aulasService.listar().catch(() => []),
        frequenciaService.listar({ alunoId: alunoIdInt }).catch(() => []),
        usuariosService.listar().catch(() => []),
        consultaFinanceira,
        // Complementa a ficha com parcelas futuras; se falhar, o restante continua.
        podeFinanceiro ? financeiroService.listarMensalidadesAbertasAluno(alunoIdInt).catch(() => null) : null,
      ]);

      if (!isCurrent()) return;
      if (!alunoData) {
        setEstado('erro');
        setErro('Aluno não encontrado');
        return;
      }

      setAdiantamento(proximaParcelaEPlanoFuturo(mensalidades, abertas, alunoIdInt, referencia));
      setAluno(alunoData);
      setNome(alunoData.nome || '');
      setEmail(alunoData.email || '');
      setTelefone(alunoData.telefone || '');
      setFinanceiro(Array.isArray(mensalidades) ? {
        disponivel: true,
        plano: planoAtualDoAluno(mensalidades, alunoIdInt, referencia),
        situacao: situacaoFinanceiraDoAluno(mensalidades, alunoIdInt, referencia),
      } : {
        disponivel: false,
        plano: null,
        situacao: null,
      });

      // Mapa de dados detalhados das aulas
      const mapaAulas = new Map();
      (Array.isArray(todasAulas) ? todasAulas : []).forEach((a) => {
        if (a && a.id) mapaAulas.set(String(a.id), a);
      });
      (Array.isArray(aulasAluno) ? aulasAluno : []).forEach((a) => {
        if (a) {
          const aId = String(a.turma_id || a.turmaId || a.aula_id || a.id);
          const existente = mapaAulas.get(aId) || {};
          mapaAulas.set(aId, {
            ...existente,
            ...a,
            id: aId,
            nome: a.nome || existente.nome,
            horarioInicio: a.horario_inicio || a.horarioInicio || existente.horarioInicio || '',
            horarioFim: a.horario_fim || a.horarioFim || existente.horarioFim || '',
            diaSemana: a.dia_semana || a.diaSemana || existente.diaSemana || '',
            frequencia: a.frequencia || existente.frequencia || 'Semanal',
            usuarioId: a.usuario_id || a.usuarioId || existente.usuarioId,
            data: a.data || a.data_inicio || a.data_aula || existente.data || null,
          });
        }
      });

      // Mapa de professores
      const mapaProfessores = new Map();
      (Array.isArray(listaUsuarios) ? listaUsuarios : []).forEach((u) => {
        if (u && u.id) mapaProfessores.set(String(u.id), u);
      });

      // Frequências específicas deste aluno
      const freqsAluno = (Array.isArray(todasFreqs) ? todasFreqs : []).filter(
        (f) => f && String(f.alunoId) === String(id)
      );

      // 1. Cálculo real de presenças e faltas do aluno
      const presencasReais = freqsAluno.filter((f) => f.presente === 1 || f.presente === true).length;
      const faltasReais = freqsAluno.filter((f) => f.presente === 0 || f.presente === false).length;

      const totalPresencas = Math.max(alunoData.presencas || 0, presencasReais);
      const totalFaltas = Math.max(alunoData.faltas || 0, faltasReais);
      const pctCalculado = frequenciaPercentual(totalPresencas, totalFaltas);

      // 2. Quantidade total de turmas em que o aluno se matriculou (soma de turmas únicas)
      const idsAulasMatriculadas = new Set([
        ...(Array.isArray(aulasAluno) ? aulasAluno.map((a) => String(a.turma_id || a.turmaId || a.aula_id || a.id)) : []),
        ...freqsAluno.map((f) => String(f.turmaId || f.aulaId)),
      ]);
      const totalAulasMatriculadas = idsAulasMatriculadas.size;

      setMetricas({
        presencas: totalPresencas,
        faltas: totalFaltas,
        frequencia: pctCalculado,
        totalAulas: totalAulasMatriculadas,
      });

      const listaHistorico = [];
      const aulasComFrequencia = new Set();

      // 1. Processa frequências registradas com status real persistido (Presente ou Ausente)
      freqsAluno.forEach((freq, idx) => {
        const aId = String(freq.turmaId || freq.aulaId);
        aulasComFrequencia.add(aId);
        const aula = mapaAulas.get(aId) || { id: aId, nome: `Turma #${aId}` };
        const prof = mapaProfessores.get(String(aula.usuarioId));
        const profNome = prof?.nome || aula.professorNome || 'Professor não informado';
        const isPresente = freq.presente === 1 || freq.presente === true;

        let dataRaw = freq.dataPresenca || '';
        let dataTexto = formatarDataSimples(dataRaw);
        let timestamp = 0;
        if (dataRaw) {
          const d = new Date(dataRaw.includes('T') ? dataRaw : `${dataRaw}T12:00:00`);
          if (!isNaN(d.getTime())) timestamp = d.getTime();
        }

        listaHistorico.push({
          key: `freq-${freq.id || `${aId}-${dataRaw}-${idx}`}`,
          aulaId: aId,
          nome: aula.nome || `Turma #${aId}`,
          professor: profNome,
          horario: aula.horarioInicio && aula.horarioFim ? `${aula.horarioInicio} - ${aula.horarioFim}` : (aula.horarioInicio || ''),
          frequencia: aula.frequencia || 'Semanal',
          data: dataTexto !== '—' ? dataTexto : (aula.diaSemana ? aula.diaSemana.charAt(0).toUpperCase() + aula.diaSemana.slice(1) : 'Data não informada'),
          timestamp,
          statusTexto: isPresente ? 'Presente' : 'Ausente',
          statusTipo: isPresente ? 'presente' : 'ausente',
          statusIcone: isPresente ? 'check_circle' : 'cancel',
        });
      });

      // 2. Processa turmas vinculadas ao aluno sem registro de chamada (aulas futuras / pendentes)
      (Array.isArray(aulasAluno) ? aulasAluno : []).forEach((a, idx) => {
        const aId = String(a.turma_id || a.turmaId || a.aula_id || a.id);
        const aula = mapaAulas.get(aId) || a;
        const prof = mapaProfessores.get(String(aula.usuarioId));
        const profNome = prof?.nome || aula.professorNome || 'Professor não informado';

        // Se ainda não houver frequência registrada para esta turma
        if (!aulasComFrequencia.has(aId)) {
          let dataTexto = aula.frequencia || 'A definir';
          let timestamp = Date.now() + 1000000; // Prioriza na ordenação como agendada/futura

          if (aula.data || aula.dataAula) {
            const dStr = aula.data || aula.dataAula;
            dataTexto = formatarDataSimples(dStr);
            const d = new Date(dStr.includes('T') ? dStr : `${dStr}T12:00:00`);
            if (!isNaN(d.getTime())) timestamp = d.getTime();
          } else if (aula.diaSemana) {
            dataTexto = aula.diaSemana.charAt(0).toUpperCase() + aula.diaSemana.slice(1);
          }

          listaHistorico.push({
            key: `pendente-${aId}-${idx}`,
            aulaId: aId,
            nome: aula.nome || `Turma #${aId}`,
            professor: profNome,
            horario: aula.horarioInicio && aula.horarioFim ? `${aula.horarioInicio} - ${aula.horarioFim}` : (aula.horarioInicio || ''),
            frequencia: aula.frequencia || 'Semanal',
            data: dataTexto,
            timestamp,
            statusTexto: 'Não confirmado',
            statusTipo: 'pendente',
            statusIcone: 'schedule',
          });
        }
      });

      // 3. Ordenação cronológica: mais recente / futura -> mais antiga
      listaHistorico.sort((a, b) => b.timestamp - a.timestamp);

      setHistorico(listaHistorico);
      setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, [id, podeFinanceiro]);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  // Alterações de plano feitas pelo modal também atualizam o alerta de vencimento.
  const aoAlterarPlano = () => { setVersaoAlertas((versao) => versao + 1); return recarregarFinanceiro(); };

  const recarregarFinanceiro = async () => {
    if (!podeFinanceiro) return true;
    const alunoIdInt = Number(id);
    const referencia = hojeISO();
    try {
      const [respostas, abertas] = await Promise.all([
        Promise.all(iniciosJanelasFinanceiras(referencia).map((inicio) => (
          financeiroService.listarMensalidades({ inicio, meses: 4, alunoId: alunoIdInt })
        ))),
        financeiroService.listarMensalidadesAbertasAluno(alunoIdInt).catch(() => null),
      ]);
      const mensalidades = removerMensalidadesDuplicadas(respostas);
      setAdiantamento(proximaParcelaEPlanoFuturo(mensalidades, abertas, alunoIdInt, referencia));
      setFinanceiro({
        disponivel: true,
        plano: planoAtualDoAluno(mensalidades, alunoIdInt, referencia),
        situacao: situacaoFinanceiraDoAluno(mensalidades, alunoIdInt, referencia),
      });
    } catch {
      setFinanceiro({ disponivel: false, plano: null, situacao: null });
      return false;
    }
    return true;
  };

  const erroEmail = validarEmail(email);
  const erroTelefone = validarTelefone(telefone);
  const formularioInvalido = Boolean(erroEmail || erroTelefone);

  const handleEditar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    if (formularioInvalido) {
      setErroFormulario(erroEmail || erroTelefone);
      return;
    }
    setErroFormulario('');
    setSalvando(true);
    try {
      await alunosService.atualizar({ ...aluno, nome, email, telefone });
      setEditOpen(false);
      navigate('/alunos', { replace: true });
    } catch (e) {
      setErroFormulario(e.message || "Não foi possível salvar. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluir = async () => {
    if (salvando) return;
    if (!window.confirm('Tem certeza que deseja excluir este aluno?')) return;
    setSalvando(true);
    setErroFormulario('');
    try { await alunosService.remover(id); navigate('/alunos', { replace: true }); }
    catch (e) { setErroFormulario(e.message || 'Não foi possível excluir o aluno.'); }
    finally { setSalvando(false); }
  };

  if (estado === 'carregando') return <AppLayout titulo="Detalhes do Aluno"><EstadoCarregando /></AppLayout>;
  if (estado === 'erro') return <AppLayout titulo="Detalhes do Aluno"><EstadoErro mensagem={erro} onTentarNovamente={recarregar} /></AppLayout>;

  const totalChamadas = metricas.presencas + metricas.faltas;
  const isAlunoAtivo = (aluno.ativo !== false && aluno.ativo !== 0) && !(totalChamadas > 0 && metricas.frequencia <= 50);

  return (
    <AppLayout titulo="Detalhes do Aluno">
      <div className="detalhe-aluno">
        <div className="detalhe-aluno__card fade-slide-up">
          <div className="detalhe-aluno__avatar">{inicial(aluno.nome)}</div>
          <h2 className="detalhe-aluno__nome">{aluno.nome}</h2>
          <span className="detalhe-aluno__sub">{aluno.email}</span>
          <div className={`detalhe-aluno__badge ${!isAlunoAtivo ? 'detalhe-aluno__badge--inativo' : ''}`}>
            {!isAlunoAtivo ? 'Inativo' : 'Ativo'}
          </div>
        </div>

        <div className="detalhe-aluno__stats fade-slide-up" style={{ animationDelay: '50ms' }}>
          <div className="detalhe-aluno__stat">
            <span className="detalhe-aluno__stat-val" style={{ color: 'var(--color-sucesso)' }}>{metricas.presencas}</span>
            <span className="detalhe-aluno__stat-label">Presenças</span>
          </div>
          <div className="detalhe-aluno__stat">
            <span className="detalhe-aluno__stat-val" style={{ color: 'var(--color-erro)' }}>{metricas.faltas}</span>
            <span className="detalhe-aluno__stat-label">Faltas</span>
          </div>
          <div className="detalhe-aluno__stat">
            <span className="detalhe-aluno__stat-val" style={{ color: 'var(--color-accent-text)' }}>{metricas.frequencia}%</span>
            <span className="detalhe-aluno__stat-label">Frequência</span>
          </div>
          <div className="detalhe-aluno__stat">
            <span className="detalhe-aluno__stat-val" style={{ color: 'var(--color-primary-dark, #b37700)' }}>{metricas.totalAulas}</span>
            <span className="detalhe-aluno__stat-label">Total de Aulas</span>
          </div>
        </div>

        <div className="detalhe-aluno__info fade-slide-up" style={{ animationDelay: '100ms' }}>
          <h3>Informações</h3>
          <div className="detalhe-aluno__row">
            <span aria-hidden="true" className="material-icons-outlined">mail</span>
            <div><small>E-mail</small><span>{aluno.email || '—'}</span></div>
          </div>
          <div className="detalhe-aluno__row">
            <span aria-hidden="true" className="material-icons-outlined">phone</span>
            <div><small>Telefone</small><span>{aluno.telefone || '—'}</span></div>
          </div>
        </div>

        {podeFinanceiro && <AlertasPlanos alunoId={id} versao={versaoAlertas} onRenovado={recarregarFinanceiro} />}

        {/* Plano financeiro vigente */}
        {podeFinanceiro && (
          <section className={`detalhe-aluno__plano fade-slide-up${financeiro.plano ? '' : ' detalhe-aluno__plano--vazio'}`} style={{ animationDelay: '150ms' }} aria-label="Plano atual do aluno">
            <div className="detalhe-aluno__plano-topo">
              <span aria-hidden="true" className="material-icons-outlined detalhe-aluno__plano-icone">loyalty</span>
              <div className="detalhe-aluno__plano-titulo">
                <small>Plano atual</small>
                <h3>{!financeiro.disponivel ? 'Consulta indisponível' : financeiro.plano?.nome || adiantamento.planoFuturo?.nome || 'Nenhum plano ativo'}</h3>
                <p>
                  {!financeiro.disponivel
                    ? 'Não foi possível consultar o financeiro agora.'
                    : financeiro.plano
                      ? 'Vínculo referente ao mês atual.'
                      : adiantamento.planoFuturo
                        ? `Sem cobrança neste mês.${adiantamento.planoFuturo.inicio ? ` Plano a partir de ${formatarDataSimples(adiantamento.planoFuturo.inicio)}.` : ''}`
                        : 'Este aluno não possui mensalidade para o mês atual.'}
                </p>
              </div>
              {financeiro.situacao && financeiro.plano && (
                <span className={`detalhe-aluno__plano-status detalhe-aluno__plano-status--${financeiro.situacao.codigo}`}>
                  {financeiro.situacao.rotulo}
                </span>
              )}
            </div>

            {financeiro.disponivel && <AnelPlanoDoAluno alunoId={id} versao={financeiro} />}

            {financeiro.plano && (
              <div className="detalhe-aluno__plano-meta">
                <div>
                  <small>Mensalidade</small>
                  <strong>{formatadorMoeda.format(financeiro.plano.valorCentavos / 100)}</strong>
                </div>
                <div>
                  <small>Vencimento deste mês</small>
                  <strong>{formatarDataSimples(financeiro.plano.vencimento)}</strong>
                </div>
              </div>
            )}
            {financeiro.disponivel && adiantamento.proxima && (
              <div className="detalhe-aluno__plano-meta detalhe-aluno__proxima" aria-label="Próxima parcela">
                <div>
                  <small>Próxima parcela</small>
                  <strong>{formatadorMoeda.format((valorEmCentavos(adiantamento.proxima.saldo)) / 100)}</strong>
                </div>
                <div>
                  <small>Vence em</small>
                  <strong>{formatarDataSimples(adiantamento.proxima.vencimento)}</strong>
                </div>
              </div>
            )}
            {avisoPagamento && <p className="detalhe-aluno__aviso-pagamento" role="status">{avisoPagamento}</p>}
            <div className="detalhe-aluno__plano-acoes">
              <BotaoPrimario texto="Registrar pagamento" icone="payments" onClick={() => { setAvisoPagamento(''); setPagamentoOpen(true); }} />
              <BotaoOutline texto="Gerenciar plano" icone="tune" onClick={() => setPlanosOpen(true)} />
              <Link to={`/financeiro?alunoId=${encodeURIComponent(id)}&aba=mensalidades`}>Ver mensalidades<span aria-hidden="true" className="material-icons-outlined">arrow_forward</span></Link>
            </div>
          </section>
        )}

        {/* Ficha de Avaliação & Evolução Antes e Depois (Google Drive) */}
        <SecaoAvaliacoesAluno alunoId={id} alunoNome={aluno.nome} />

        {/* Seção Histórico de Aulas */}
        <div className="detalhe-aluno__info detalhe-aluno__historico-secao fade-slide-up" style={{ animationDelay: '200ms' }}>
          <div className="detalhe-aluno__historico-header-wrap">
            <h3>Histórico de aulas</h3>
            {historico.length > 0 && (
              <span className="detalhe-aluno__historico-contador">
                {historico.length} {historico.length === 1 ? 'aula' : 'aulas'}
              </span>
            )}
          </div>

          {historico.length === 0 ? (
            <div className="detalhe-aluno__historico-vazio">
              <span aria-hidden="true" className="material-icons-outlined">event_busy</span>
              <p>Nenhuma aula registrada para este aluno.</p>
            </div>
          ) : (
            <div className="detalhe-aluno__historico-lista">
              {historico.map((item) => (
                <div key={item.key} className="detalhe-aluno__historico-card">
                  <div className="detalhe-aluno__historico-card-top">
                    <div
                      className="detalhe-aluno__historico-titulo-box"
                      onClick={() => navigate(`/aulas/${item.aulaId}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/aulas/${item.aulaId}`)}
                      title="Ver detalhes da aula"
                    >
                      <span aria-hidden="true" className="material-icons-outlined detalhe-aluno__historico-card-icon">event_note</span>
                      <div className="detalhe-aluno__historico-titulo-textos">
                        <span className="detalhe-aluno__historico-nome">{item.nome}</span>
                        {item.frequencia && (
                          <span className="detalhe-aluno__historico-turma">{item.frequencia}</span>
                        )}
                      </div>
                    </div>

                    <div className={`detalhe-aluno__status-badge detalhe-aluno__status-badge--${item.statusTipo}`}>
                      <span aria-hidden="true" className="material-icons">{item.statusIcone}</span>
                      <span>{item.statusTexto}</span>
                    </div>
                  </div>

                  <div className="detalhe-aluno__historico-meta">
                    <div className="detalhe-aluno__historico-meta-item">
                      <span aria-hidden="true" className="material-icons-outlined">calendar_today</span>
                      <span>{item.data}</span>
                    </div>
                    {item.horario && (
                      <div className="detalhe-aluno__historico-meta-item">
                        <span aria-hidden="true" className="material-icons-outlined">schedule</span>
                        <span>{item.horario}</span>
                      </div>
                    )}
                    <div className="detalhe-aluno__historico-meta-item">
                      <span aria-hidden="true" className="material-icons-outlined">person</span>
                      <span>Prof. {item.professor}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="detalhe-aluno__actions fade-slide-up" style={{ animationDelay: '250ms' }}>
          <BotaoPrimario disabled={salvando} texto="Editar" icone="edit" onClick={() => setEditOpen(true)} />
          {!editOpen && erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <BotaoTexto disabled={salvando} texto="Excluir aluno" cor="erro" onClick={handleExcluir} />
        </div>
      </div>

      {podeFinanceiro && pagamentoOpen && (
        <PagamentoModal
          alunoId={id}
          alunoNome={aluno.nome}
          onFechar={() => setPagamentoOpen(false)}
          onConcluido={async ({ mensagem, aviso }) => {
            setAvisoPagamento([mensagem, aviso].filter(Boolean).join(' '));
            await aoAlterarPlano();
          }}
          onDesatualizado={aoAlterarPlano}
        />
      )}
      {podeFinanceiro && planosOpen && <PlanosAlunoModal alunoId={id} alunoNome={aluno.nome} onFechar={() => setPlanosOpen(false)} onAtualizado={aoAlterarPlano} />}

      <ModalFormulario
        titulo="Editar Aluno"
        aberto={editOpen}
        ocupado={salvando || planoOcupado}
        onFechar={() => setEditOpen(false)}
      >
        <form id="form-editar-aluno" onSubmit={handleEditar} style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <InputPadrao label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} icone="person" />
          <InputPadrao label="Telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} icone="phone" mask="telefone" erro={erroTelefone} />
          <InputPadrao label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} icone="mail" keyboardType="email" erro={erroEmail} />
          </fieldset>
          <BotaoPrimario texto="Salvar dados" tipo="submit" carregando={salvando} disabled={formularioInvalido || planoOcupado} />
        </form>
        {/* Fora do <form> de dados: o fluxo de planos tem o próprio formulário e salva à parte. */}
        {podeFinanceiro && (
          <section className="plano-secao" aria-labelledby="editar-aluno-plano-titulo">
            <h3 id="editar-aluno-plano-titulo" className="plano-secao__titulo">Plano do aluno</h3>
            <fieldset disabled={salvando} className="form-fields">
              <PlanosAlunoModal embutido alunoId={id} alunoNome={aluno.nome} onAtualizado={aoAlterarPlano} onOcupado={setPlanoOcupado} />
            </fieldset>
          </section>
        )}
      </ModalFormulario>
    </AppLayout>
  );
}
