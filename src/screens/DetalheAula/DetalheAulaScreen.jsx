import { useState, useCallback } from 'react';
import { isoToMaskedDate, maskedDateToISO } from '../../utils/inputMasks';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro } from '../../components/EstadoVisual/EstadoVisual';
import BotaoPrimario, { BotaoTexto, BotaoOutline } from '../../components/BotaoPrimario/BotaoPrimario';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import GerenciarAlunosAulaModal from '../../components/GerenciarAlunosAula/GerenciarAlunosAulaModal';
import * as aulasService from '../../services/aulasService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as alunosService from '../../services/alunosService';
import * as usuariosService from '../../services/usuariosService';
import { hojeISO } from '../../utils';
import {
  DIAS_SEMANA_OPCOES,
  calcularHorarioFimPadrao,
  dataAulaISO,
  diaSemanaIndice,
  formatarDataAula,
  formatarRecorrenciaTurma,
} from '../../utils/dataAula.js';
import { CAPACIDADE_MAXIMA_AULA } from '../../constants/agenda.js';
import { dataDoParametro, rotaAgenda, rotaFrequenciaAula } from '../../utils/agendaAulas.js';
import './DetalheAulaScreen.css';
import '../Aulas/AulasScreen.css';

export default function DetalheAulaScreen() {
  const { id } = useParams();
  const idNumerico = parseInt(id, 10);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [aula, setAula] = useState(null);
  const [alunosDaAula, setAlunosDaAula] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [alunosSelecionados, setAlunosSelecionados] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [modalGerenciarAlunosAberto, setModalGerenciarAlunosAberto] = useState(false);
  const [avisoCapacidadeModal, setAvisoCapacidadeModal] = useState('');
  const [horarioFimEditadoManualmente, setHorarioFimEditadoManualmente] = useState(false);
  const [form, setForm] = useState({
    nome: '',
    horarioInicio: '',
    horarioFim: '',
    data: '',
    tipoRecorrencia: 'semanal',
    diasSemana: [],
    frequencia: 'Semanal',
    usuarioId: '',
  });
  const [professores, setProfessores] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      let data = null;
      if (isNaN(idNumerico)) throw new Error('Identificador de turma inválido.');
      try {
        // Chamada direta ao endpoint GET /turmas/:id do backend
        data = await aulasService.buscarPorId(idNumerico);
        if (!isCurrent()) return;
      } catch (err) {
        // Fallback defensivo: se falhar, busca todas e filtra
        console.warn('Falha na busca direta da turma. Usando fallback por listagem:', err);
        const todasAulas = await aulasService.listar();
        if (!isCurrent()) return;
        data = todasAulas.find((a) => parseInt(a?.id, 10) === idNumerico);
      }

      if (Array.isArray(data)) {
        data = data[0];
      }

      if (!data) {
        setEstado('erro');
        setErro('Turma não encontrada.');
        return;
      }

      // Busca os usuários/professores para resolver o nome
      let users = [];
      try {
        users = await usuariosService.listar().catch(() => []);
        if (!isCurrent()) return;
        setProfessores(users);
      } catch (err) {
        console.error('Falha ao buscar professores:', err);
      }

      const prof = users.find((u) => u.id?.toString() === data.usuarioId?.toString());
      data.professorNome = prof ? prof.nome : (data.professorNome || 'Professor não atribuído');

      setAula(data);

      try {
        const al = await aulaAlunoService.obterAlunosDeUmaAula(idNumerico);
        if (!isCurrent()) return;
        const lista = Array.isArray(al) ? al : (Array.isArray(data.alunos) ? data.alunos : []);
        setAlunosDaAula(lista);
        setAlunosSelecionados(lista.map((a) => (a.aluno_id || a.id).toString()));
      } catch (err) {
        console.error('Falha silenciosa ao buscar alunos da turma:', err);
        const fallbackAlunos = Array.isArray(data.alunos) ? data.alunos : [];
        setAlunosDaAula(fallbackAlunos);
        setAlunosSelecionados(fallbackAlunos.map((a) => (a.aluno_id || a.id).toString()));
      }

      try {
        const todosAlunos = await alunosService.listar();
        if (!isCurrent()) return;
        setAlunos(Array.isArray(todosAlunos) ? todosAlunos : []);
      } catch (err) {
        console.error('Falha silenciosa ao buscar alunos gerais:', err);
      }

      if (isCurrent()) setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message || 'Erro ao processar requisição dos detalhes da turma');
      setEstado('erro');
    }
  }, [idNumerico]);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const dataIsoContexto = dataDoParametro(searchParams.get('data')) || dataAulaISO(aula) || hojeISO();
  const capacidadeMaxima = Number(aula?.capacidadeMaxima ?? aula?.capacidade_maxima) || CAPACIDADE_MAXIMA_AULA;

  const handleExcluir = async () => {
    if (salvando || isNaN(idNumerico)) return;
    if (!window.confirm('Tem certeza que deseja excluir esta turma?')) return;
    setSalvando(true);
    setErroFormulario('');
    try {
      await aulasService.remover(idNumerico);
      navigate(rotaAgenda(dataIsoContexto), { replace: true });
    } catch (err) {
      console.error('Erro ao excluir turma:', err);
      setErroFormulario(err.message || 'Não foi possível excluir a turma.');
    } finally { setSalvando(false); }
  };

  const openEdit = () => {
    if (!aula) return;
    const dataIso = dataAulaISO(aula) || dataIsoContexto;
    const rec = String(aula.tipoRecorrencia || aula.tipo_recorrencia || 'semanal').toLowerCase();
    const diasIniciais = Array.isArray(aula.diasSemana) && aula.diasSemana.length > 0
      ? aula.diasSemana
      : [diaSemanaIndice(dataIso)];
    setForm({
      nome: aula.nome || '',
      horarioInicio: aula.horarioInicio || '',
      horarioFim: aula.horarioFim || '',
      data: isoToMaskedDate(dataIso),
      tipoRecorrencia: rec,
      diasSemana: diasIniciais,
      frequencia: aula.frequencia || 'Semanal',
      usuarioId: aula.usuarioId?.toString() || '',
    });
    setHorarioFimEditadoManualmente(Boolean(aula.horarioFim));
    setAlunosSelecionados(alunosDaAula.map((a) => (a.aluno_id || a.id).toString()));
    setAvisoCapacidadeModal('');
    setErroFormulario('');
    setEditOpen(true);
  };

  const handleHorarioInicioChange = (novoInicio) => {
    setForm((prev) => {
      const proximo = { ...prev, horarioInicio: novoInicio };
      if (!horarioFimEditadoManualmente || !prev.horarioFim) {
        const autoFim = calcularHorarioFimPadrao(novoInicio);
        if (autoFim) proximo.horarioFim = autoFim;
      }
      return proximo;
    });
  };

  const toggleDiaSemanaForm = (diaValor) => {
    setForm((prev) => {
      const atual = Array.isArray(prev.diasSemana) ? prev.diasSemana : [];
      const proximo = atual.includes(diaValor)
        ? atual.filter((d) => d !== diaValor)
        : [...atual, diaValor].sort((a, b) => a - b);
      return { ...prev, diasSemana: proximo };
    });
  };

  const handleEditar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroFormulario('');

    if (alunosSelecionados.length > capacidadeMaxima) {
      setErroFormulario(`Capacidade máxima excedida: limite de ${capacidadeMaxima} alunos por horário.`);
      return;
    }

    if (form.tipoRecorrencia === 'semanal' && (!form.diasSemana || form.diasSemana.length === 0)) {
      setErroFormulario('Selecione pelo menos um dia da semana para turmas semanais.');
      return;
    }

    setSalvando(true);
    try {
      const dataIso = maskedDateToISO(form.data) || dataIsoContexto;
      const horarioFimEfetivo = form.horarioFim || calcularHorarioFimPadrao(form.horarioInicio);
      const aulaData = {
        ...form,
        id: idNumerico,
        horarioFim: horarioFimEfetivo,
        data: dataIso,
        data_inicio: dataIso,
        data_aula: dataIso,
        tipoRecorrencia: form.tipoRecorrencia,
        diasSemana: form.tipoRecorrencia === 'semanal' ? form.diasSemana : [],
        usuarioId: form.usuarioId || '',
      };

      // 1. PUT request para atualizar dados da turma
      await aulasService.atualizar(aulaData);

      // 2. Sincronização de alunos
      const existentes = await aulaAlunoService.obterAlunosDeUmaAula(idNumerico);
      const idsExistentes = new Set(existentes.map((x) => (x.aluno_id || x.id)?.toString()).filter(Boolean));
      const novos = new Set(alunosSelecionados);
      const opcoesMatricula = {
        tipoRecorrencia: form.tipoRecorrencia === 'pontual' ? 'avulsa' : 'semanal',
        diasSemana: form.tipoRecorrencia === 'semanal' ? form.diasSemana : [],
        dataInicio: dataIso,
        dataFim: form.tipoRecorrencia === 'pontual' ? dataIso : null,
      };

      for (const idExist of idsExistentes) {
        if (!novos.has(idExist)) {
          await aulaAlunoService.remover(idNumerico, parseInt(idExist, 10));
        }
      }

      for (const idNovo of novos) {
        if (!idsExistentes.has(idNovo)) {
          await aulaAlunoService.associar(idNumerico, parseInt(idNovo, 10), opcoesMatricula);
        }
      }

      setEditOpen(false);
      await carregar();
    } catch (err) {
      console.error('Erro ao editar turma:', err);
      setErroFormulario(err.message || 'Não foi possível atualizar os dados da turma.');
    } finally {
      setSalvando(false);
    }
  };

  const toggleAluno = (aId) => {
    setAlunosSelecionados((prev) => {
      if (prev.includes(aId)) {
        setAvisoCapacidadeModal('');
        return prev.filter((x) => x !== aId);
      }
      if (prev.length >= capacidadeMaxima) {
        setAvisoCapacidadeModal(`Limite de ${capacidadeMaxima} alunos por horário atingido.`);
        return prev;
      }
      setAvisoCapacidadeModal('');
      return [...prev, aId];
    });
  };

  const alunosAtivosParaEdicao = alunos.filter((a) => a.ativo !== false);

  if (estado === 'carregando') {
    return (
      <AppLayout titulo="Detalhes da Aula">
        <EstadoCarregando />
      </AppLayout>
    );
  }

  if (estado === 'erro' || !aula) {
    return (
      <AppLayout titulo="Detalhes da Aula">
        <EstadoErro mensagem={erro || 'Nenhuma informação da turma pôde ser exibida.'} onTentarNovamente={recarregar} />
      </AppLayout>
    );
  }

  const vagasOcupadas = alunosDaAula.length;
  const lotada = vagasOcupadas >= capacidadeMaxima;
  const subtituloRecorrencia = aula.frequencia || formatarRecorrenciaTurma(aula) || formatarDataAula(aula);

  return (
    <AppLayout titulo="Detalhes da Aula">
      <div className="detalhe-aula__container fade-slide-up">
        {/* Barra superior de navegação para a agenda */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-xs)' }}>
          <button
            type="button"
            className="detalhe-aula__voltar-btn"
            onClick={() => navigate(rotaAgenda(dataIsoContexto))}
          >
            <span aria-hidden="true" className="material-icons">arrow_back</span>
            <span>Voltar para a agenda</span>
          </button>
        </div>

        <div className="detalhe-aula__card">
          <div className="detalhe-aula__icon">
            <span aria-hidden="true" className="material-icons">event_note</span>
          </div>
          <h2>{aula?.nome}</h2>
          <span className="detalhe-aula__sub">{subtituloRecorrencia}</span>
        </div>

        <div className="detalhe-aula__info">
          <h3>Informações do Horário</h3>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">schedule</span>
            <div>
              <small>Horário Fixo</small>
              <span>{aula?.horarioInicio} - {aula?.horarioFim}</span>
            </div>
          </div>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">group</span>
            <div>
              <small>Ocupação</small>
              <span>{vagasOcupadas} de {capacidadeMaxima} alunos ({lotada ? 'Lotada' : `${Math.max(0, capacidadeMaxima - vagasOcupadas)} vagas restantes`})</span>
            </div>
          </div>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">repeat</span>
            <div>
              <small>Recorrência</small>
              <span>{subtituloRecorrencia}</span>
            </div>
          </div>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">person</span>
            <div>
              <small>Professor Responsável</small>
              <span>{aula?.professorNome || `Professor #${aula?.usuarioId}`}</span>
            </div>
          </div>
        </div>

        {/* Seção de Alunos Matriculados com indicador de capacidade e atalho para gerenciamento */}
        <div className="detalhe-aula__info">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-md)', flexWrap: 'wrap', gap: 'var(--sp-xs)' }}>
            <h3 style={{ margin: 0 }}>
              Alunos ({vagasOcupadas}/{capacidadeMaxima})
              {lotada && (
                <span className="card-aula__badge card-aula__badge--lotada" style={{ marginLeft: 'var(--sp-sm)', verticalAlign: 'middle' }}>
                  Lotada
                </span>
              )}
            </h3>
            <button
              type="button"
              className="detalhe-aula__gerenciar-btn"
              onClick={() => setModalGerenciarAlunosAberto(true)}
            >
              <span aria-hidden="true" className="material-icons">person_add</span>
              <span>Gerenciar alunos</span>
            </button>
          </div>

          {alunosDaAula.length === 0 ? (
            <p style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--fs-body-sm)', margin: 'var(--sp-sm) 0' }}>
              Nenhum aluno matriculado nesta turma ainda. Clique em &quot;Gerenciar alunos&quot; para adicionar até {capacidadeMaxima} participantes.
            </p>
          ) : (
            alunosDaAula.map((a, i) => {
              const resumoVinculo = formatarRecorrenciaTurma(a);
              return (
                <div
                  key={a.vinculoId || a.id || a.aluno_id || i}
                  className="detalhe-aula__row"
                  onClick={() => navigate(`/alunos/${a.aluno_id || a.id}`)}
                  style={{ cursor: 'pointer' }}
                  title="Ver perfil do aluno"
                >
                  <span aria-hidden="true" className="material-icons-outlined">person</span>
                  <div style={{ flex: 1 }}>
                    <span>{a.nome || `Aluno #${a.aluno_id || a.id}`}</span>
                    {resumoVinculo && (
                      <small style={{ display: 'block', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
                        {resumoVinculo}
                      </small>
                    )}
                  </div>
                  <span aria-hidden="true" className="material-icons" style={{ fontSize: '18px', color: 'var(--color-text-secondary)' }}>
                    chevron_right
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="detalhe-aula__actions">
          <BotaoPrimario
            texto="Frequência da Turma"
            icone="fact_check"
            onClick={() => navigate(rotaFrequenciaAula(idNumerico, dataIsoContexto))}
          />
          <BotaoOutline
            disabled={salvando}
            texto="Editar Dados da Turma"
            icone="edit"
            onClick={openEdit}
          />
          {!editOpen && erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <BotaoTexto disabled={salvando} texto="Excluir turma" cor="erro" onClick={handleExcluir} />
        </div>
      </div>

      {/* Modal de Gestão Rápida de Alunos */}
      {Boolean(modalGerenciarAlunosAberto && aula) && (
        <GerenciarAlunosAulaModal
          aula={aula}
          dataPadrao={dataIsoContexto}
          aberto={modalGerenciarAlunosAberto}
          onFechar={() => setModalGerenciarAlunosAberto(false)}
          onAlterado={() => carregar()}
          onAtualizado={() => carregar()}
        />
      )}

      {/* Modal de Edição Geral da Turma */}
      <ModalFormulario
        titulo="Editar Turma"
        aberto={editOpen}
        ocupado={salvando}
        onFechar={() => setEditOpen(false)}
        rodape={<BotaoPrimario texto="Salvar Alterações" tipo="submit" form="form-editar-aula" carregando={salvando} />}
      >
        <form id="form-editar-aula" onSubmit={handleEditar} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          {avisoCapacidadeModal && (
            <div className="aulas-modal-limite-aviso">
              <span aria-hidden="true" className="material-icons">info</span>
              <span>{avisoCapacidadeModal}</span>
            </div>
          )}

          <InputPadrao
            label="Nome da turma"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            icone="event_note"
          />
          <InputPadrao
            label="Horário início"
            value={form.horarioInicio}
            onChange={(e) => handleHorarioInicioChange(e.target.value)}
            icone="schedule"
            mask="horario"
          />
          <InputPadrao
            label="Horário fim (padrão +1h)"
            value={form.horarioFim}
            onChange={(e) => {
              setHorarioFimEditadoManualmente(true);
              setForm({ ...form, horarioFim: e.target.value });
            }}
            icone="schedule"
            mask="horario"
          />

          {/* Tipo de Recorrência */}
          <div className="input-padrao">
            <label className="input-padrao__label" htmlFor="detalhe-select-recorrencia">Recorrência</label>
            <div className="select-wrapper">
              <span aria-hidden="true" className="material-icons select-wrapper__icon">repeat</span>
              <select
                id="detalhe-select-recorrencia"
                className="select-wrapper__select"
                value={form.tipoRecorrencia}
                onChange={(e) => setForm({ ...form, tipoRecorrencia: e.target.value })}
              >
                <option value="semanal">Semanal (dias fixos da semana)</option>
                <option value="diaria">Diária (Seg a Sex)</option>
                <option value="mensal">Mensal (mesmo dia do mês)</option>
                <option value="pontual">Pontual (data única)</option>
              </select>
              <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
            </div>
          </div>

          {/* Seletor de Dias da Semana */}
          {form.tipoRecorrencia === 'semanal' && (
            <div className="input-padrao">
              <label className="input-padrao__label">Dias da Semana</label>
              <div className="aulas-alunos-chips" role="group" aria-label="Dias da semana da turma">
                {DIAS_SEMANA_OPCOES.map((d) => {
                  const ativo = Array.isArray(form.diasSemana) && form.diasSemana.includes(d.valor);
                  return (
                    <button
                      key={d.valor}
                      type="button"
                      className={`aulas-aluno-chip ${ativo ? 'aulas-aluno-chip--sel' : ''}`}
                      onClick={() => toggleDiaSemanaForm(d.valor)}
                      aria-pressed={ativo}
                    >
                      <span className="aulas-aluno-chip__nome">{d.curto}</span>
                      {ativo && <span aria-hidden="true" className="material-icons aulas-aluno-chip__check">check</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <InputPadrao
            label={form.tipoRecorrencia === 'pontual' ? 'Data da aula' : 'Data de início'}
            value={form.data}
            onChange={(e) => setForm({ ...form, data: e.target.value })}
            icone="calendar_today"
            mask="data"
            required
          />

          {/* Professor */}
          <div className="input-padrao">
            <label className="input-padrao__label">Professor Responsável</label>
            <div className="select-wrapper">
              <span aria-hidden="true" className="material-icons select-wrapper__icon">person</span>
              <select
                className="select-wrapper__select"
                value={form.usuarioId}
                onChange={(e) => setForm({ ...form, usuarioId: e.target.value })}
              >
                <option value="">Selecione um professor...</option>
                {professores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
            </div>
          </div>

          {/* Alunos — chips toggle estilizados com limite */}
          {alunosAtivosParaEdicao.length > 0 && (
            <div className="input-padrao">
              <label className="input-padrao__label">
                Alunos Matriculados
                <span className="aulas-alunos-badge">
                  {alunosSelecionados.length} / {capacidadeMaxima}
                </span>
              </label>
              <div className="aulas-alunos-chips">
                {alunosAtivosParaEdicao.map((a) => {
                  const sel = alunosSelecionados.includes(a.id?.toString());
                  const bloqueado = !sel && alunosSelecionados.length >= capacidadeMaxima;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={`aulas-aluno-chip ${sel ? 'aulas-aluno-chip--sel' : ''} ${bloqueado ? 'aulas-aluno-chip--bloqueado' : ''}`}
                      onClick={() => toggleAluno(a.id?.toString())}
                      title={bloqueado ? `Limite de ${capacidadeMaxima} alunos atingido` : ''}
                    >
                      <span className="aulas-aluno-chip__avatar">{(a.nome || '?')[0].toUpperCase()}</span>
                      <span className="aulas-aluno-chip__nome">{a.nome}</span>
                      {sel && <span aria-hidden="true" className="material-icons aulas-aluno-chip__check">check</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          </fieldset>
        </form>
      </ModalFormulario>
    </AppLayout>
  );
}
