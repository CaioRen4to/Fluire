import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import CalendarioMini from '../../components/CalendarioMini/CalendarioMini';
import CardAula from '../../components/CardAula/CardAula';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import BotaoPrimario from '../../components/BotaoPrimario/BotaoPrimario';
import * as aulasService from '../../services/aulasService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as alunosService from '../../services/alunosService';
import * as usuariosService from '../../services/usuariosService';
import './AulasScreen.css';
import '../Alunos/AlunosScreen.css';

const DIAS = [
  { dia: 'Seg', nome: 'segunda-feira' }, { dia: 'Ter', nome: 'terça-feira' },
  { dia: 'Qua', nome: 'quarta-feira' }, { dia: 'Qui', nome: 'quinta-feira' },
  { dia: 'Sex', nome: 'sexta-feira' }, { dia: 'Sáb', nome: 'sábado' },
  { dia: 'Dom', nome: 'domingo' },
];

// ─── Helpers de data (timezone-safe: apenas horário local, nunca UTC) ─────────

// Mapeamento getDay() → nome do dia (igual ao DIAS_SEMANA do backend)
const NOME_DIA_SEMANA = [
  'domingo',       // 0
  'segunda-feira', // 1
  'terça-feira',   // 2
  'quarta-feira',  // 3
  'quinta-feira',  // 4
  'sexta-feira',   // 5
  'sábado',        // 6
];

function dataToDiaSemana(date) {
  return NOME_DIA_SEMANA[date.getDay()];
}

/** Retorna a segunda-feira da semana de `date` (local time) */
function getInicioSemana(date) {
  const dow = date.getDay(); // 0=Dom
  const diff = dow === 0 ? 6 : dow - 1;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - diff);
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function toDateInputValue(date) {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromDateInputValue(str) {
  if (!str) return null;
  const [y, m, d] = str.split('-').map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  return new Date(y, m - 1, d);
}

// ─────────────────────────────────────────────────────────────────────────────

export default function AulasScreen() {
  const [aulas, setAulas] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);

  // Fonte única de verdade: Date local (sem UTC)
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  });

  // Toggle do calendário recolhido (desktop e mobile)
  const [calOpen, setCalOpen] = useState(false);
  const calDropdownRef = useRef(null);

  // Fecha o calendário ao clicar fora
  useEffect(() => {
    if (!calOpen) return;
    const handleClickOutside = (e) => {
      if (calDropdownRef.current && !calDropdownRef.current.contains(e.target)) {
        setCalOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [calOpen]);

  const [busca, setBusca] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  });
  const [showModalCal, setShowModalCal] = useState(false);
  const [editAula, setEditAula] = useState(null);
  const [form, setForm] = useState({
    nome: '',
    horarioInicio: '',
    horarioFim: '',
    diaSemana: 'segunda-feira',
    data: toDateInputValue(new Date()),
    frequencia: 'Semanal',
    usuarioId: '',
  });
  const [professores, setProfessores] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [alunosSelecionados, setAlunosSelecionados] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const navigate = useNavigate();

  // Derivados de selectedDate (sem estado extra)
  const diaSemanaAtivo = dataToDiaSemana(selectedDate);
  const inicioSemanaAtiva = getInicioSemana(selectedDate);

  const selecionarDataModal = (novaData) => {
    setModalDate(novaData);
    setForm((prev) => ({
      ...prev,
      diaSemana: dataToDiaSemana(novaData),
      data: toDateInputValue(novaData),
    }));
  };

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [aulasData, assocData, usersData, alunosData] = await Promise.all([
        aulasService.listar(),
        aulaAlunoService.listar().catch(() => []),
        usuariosService.listar().catch(() => []),
        alunosService.listar().catch(() => [])
      ]);
      if (!isCurrent()) return;

      setProfessores(usersData);
      setAlunos(alunosData);

      const mapAssoc = {};
      for (const a of assocData) {
        const k = a.aulaId.toString();
        if (!mapAssoc[k]) mapAssoc[k] = [];
        mapAssoc[k].push(a.alunoId.toString());
      }

      const mappedAulas = aulasData.map((a) => {
        const prof = usersData.find((u) => u.id?.toString() === a.usuarioId?.toString());
        return {
          ...a,
          alunoIds: mapAssoc[a.id] || a.alunoIds || [],
          professorNome: prof ? prof.nome : 'Professor não atribuído'
        };
      });

      setAulas(mappedAulas);
      setEstado(mappedAulas.length === 0 ? 'vazio' : 'sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  // Set de nomes de dia e datas específicas que possuem aulas (para pontos no calendário)
  const diasComAulaSet = new Set(
    aulas.map(a => {
      if (a.data || a.dataAula) {
        return a.data || a.dataAula;
      }
      return (a.diaSemana || '').toLowerCase().trim();
    }).filter(Boolean)
  );

  const dataSelecionadaISO = toDateInputValue(selectedDate);
  const filtradas = aulas
    .filter((a) => {
      if (a.data || a.dataAula) {
        return (a.data || a.dataAula) === dataSelecionadaISO;
      }
      return (a.diaSemana || '').toLowerCase().trim() === diaSemanaAtivo.toLowerCase().trim();
    })
    .filter((a) => !busca.trim() || a.nome.toLowerCase().includes(busca.trim().toLowerCase()) || (a.professorNome || '').toLowerCase().includes(busca.trim().toLowerCase()));

  const diaVazio = ['vazio', 'sucesso'].includes(estado) && !busca.trim() && filtradas.length === 0;

  // Navegação por semana (7 dias para trás ou frente)
  const irSemanaAnterior = () => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7));
  };

  const irProximaSemana = () => {
    setSelectedDate(d => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7));
  };

  const openModal = (aula = null) => {
    setErroFormulario('');
    setShowModalCal(false);
    if (aula) {
      setEditAula(aula);
      let dataRef = selectedDate;
      if (aula.data || aula.dataAula) {
        const parsed = fromDateInputValue(aula.data || aula.dataAula);
        if (parsed) dataRef = parsed;
      }
      const dataObj = new Date(dataRef.getFullYear(), dataRef.getMonth(), dataRef.getDate());
      setModalDate(dataObj);
      setForm({
        nome: aula.nome,
        horarioInicio: aula.horarioInicio,
        horarioFim: aula.horarioFim,
        diaSemana: aula.diaSemana,
        data: aula.data || toDateInputValue(dataObj),
        frequencia: aula.frequencia,
        usuarioId: aula.usuarioId?.toString() || ''
      });
      setAlunosSelecionados(aula.alunoIds || []);
    } else {
      setEditAula(null);
      const dataInicial = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      setModalDate(dataInicial);
      setForm({
        nome: '',
        horarioInicio: '',
        horarioFim: '',
        diaSemana: diaSemanaAtivo,
        data: toDateInputValue(dataInicial),
        frequencia: 'Semanal',
        usuarioId: ''
      });
      setAlunosSelecionados([]);
    }
    setModalOpen(true);
  };

  const handleSalvar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroFormulario('');
    setSalvando(true);
    try {
      const dataStr = toDateInputValue(modalDate);
      const aulaData = {
        ...form,
        data: dataStr,
        data_aula: dataStr,
        usuarioId: form.usuarioId || '',
        alunoIds: alunosSelecionados
      };
      if (editAula) {
        await aulasService.atualizar({ ...aulaData, id: editAula.id });
        const aulaId = parseInt(editAula.id);
        const existentes = await aulaAlunoService.obterAlunosDeUmaAula(aulaId);
        const idsExistentes = new Set(existentes.map((e) => (e.aluno_id || e.id)?.toString()).filter(Boolean));
        const novos = new Set(alunosSelecionados);
        for (const idExist of idsExistentes) { if (!novos.has(idExist)) await aulaAlunoService.remover(aulaId, parseInt(idExist, 10)); }
        for (const idNovo of novos) { if (!idsExistentes.has(idNovo)) await aulaAlunoService.associar(aulaId, parseInt(idNovo, 10)); }
      } else {
        const criada = await aulasService.criar(aulaData);
        const aulaId = parseInt(criada.id);
        if (aulaId) setEditAula(criada);
        if (aulaId) { for (const aId of alunosSelecionados) { await aulaAlunoService.associar(aulaId, parseInt(aId)); } }
      }
      setModalOpen(false);
      setSelectedDate(new Date(modalDate.getFullYear(), modalDate.getMonth(), modalDate.getDate()));
      carregar();
    } catch (e) { setErroFormulario(e.message || 'Não foi possível salvar. Tente novamente.'); }
    setSalvando(false);
  };

  const toggleAluno = (aId) => {
    setAlunosSelecionados((prev) => prev.includes(aId) ? prev.filter((x) => x !== aId) : [...prev, aId]);
  };

  return (
    <AppLayout titulo="Aulas">

      {/* ── Navegação de data: calendário ao lado esquerdo + semana rápida ── */}
      <div className="aulas-header-nav">

        {/* Seletor compacto do calendário (recolhido por padrão no desktop e mobile) */}
        <div className="aulas-cal-dropdown-container" ref={calDropdownRef}>
          <button
            type="button"
            className={`aulas-cal-trigger ${calOpen ? 'aulas-cal-trigger--active' : ''}`}
            onClick={() => setCalOpen(o => !o)}
            aria-expanded={calOpen}
            aria-label="Abrir calendário"
          >
            <span aria-hidden="true" className="material-icons">calendar_today</span>
            <span className="aulas-cal-trigger__texto">
              {selectedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
            <span aria-hidden="true" className="material-icons aulas-cal-trigger__arrow">
              {calOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {calOpen && (
            <div className="aulas-cal-popover">
              <CalendarioMini
                selectedDate={selectedDate}
                onSelect={(date) => {
                  setSelectedDate(date);
                  setCalOpen(false);
                }}
                diasComAula={diasComAulaSet}
              />
            </div>
          )}
        </div>

        {/* Semana rápida com botões < > */}
        <div className="aulas-semana-container">
          <button
            type="button"
            className="aulas-semana-nav-btn"
            onClick={irSemanaAnterior}
            aria-label="Semana anterior"
          >
            <span aria-hidden="true" className="material-icons">chevron_left</span>
          </button>

          <div className="aulas-dias">
            {DIAS.map((d, i) => {
              const data = new Date(
                inicioSemanaAtiva.getFullYear(),
                inicioSemanaAtiva.getMonth(),
                inicioSemanaAtiva.getDate() + i
              );
              const sel = isSameDay(data, selectedDate);
              return (
                <button
                  type="button"
                  aria-label={d.nome}
                  aria-pressed={sel}
                  key={d.nome}
                  className={`aulas-dia ${sel ? 'aulas-dia--sel' : ''}`}
                  onClick={() => setSelectedDate(data)}
                >
                  <span className="aulas-dia__sigla">{d.dia}</span>
                  <span className="aulas-dia__num">{data.getDate()}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="aulas-semana-nav-btn"
            onClick={irProximaSemana}
            aria-label="Próxima semana"
          >
            <span aria-hidden="true" className="material-icons">chevron_right</span>
          </button>
        </div>
      </div>

      {/* ── Barra de busca ── */}
      <div className="alunos-search" style={{ marginBottom: 'var(--sp-lg)' }}>
        <span aria-hidden="true" className="material-icons alunos-search-icon">search</span>
        <input
          aria-label="Buscar aula ou professor"
          className="alunos-search-input"
          placeholder="Buscar aula ou professor"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {/* ── Lista de aulas ── */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {estado === 'carregando' && <EstadoCarregando mensagem="Carregando aulas..." />}
        {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />}
        {diaVazio && <EstadoVazio titulo="Nenhuma aula neste dia" subtitulo="Crie uma nova aula" icone="event_busy" onAcao={() => openModal()} textoAcao="Nova aula" />}
        {['vazio', 'sucesso'].includes(estado) && !diaVazio && filtradas.length === 0 && <EstadoVazio titulo="Nenhum resultado" subtitulo="Tente outro termo de busca ou selecione outro dia" icone="event_note" />}
        {estado === 'sucesso' && filtradas.length > 0 && (
          <div className="aulas-list">
            {filtradas.map((aula, i) => (
              <div key={aula.id} className="fade-slide-up" style={{ animationDelay: `${i * 40}ms` }}>
                <CardAula aula={aula} totalAlunos={aula.alunoIds.length}
                  onDetalhes={() => navigate(`/aulas/${aula.id}`)}
                  onFrequencia={() => navigate(`/frequencia/${aula.id}`)}
                  onEditar={() => openModal(aula)} />
              </div>
            ))}
          </div>
        )}
      </div>

      {!diaVazio && <div style={{ paddingTop: 'var(--sp-md)' }}>
        <BotaoPrimario texto="Nova aula" icone="add" onClick={() => openModal()} />
      </div>}

      {/* ── Modal nova/editar aula ── */}
      <ModalFormulario
        titulo={editAula ? 'Editar Aula' : 'Nova Aula'}
        aberto={modalOpen}
        ocupado={salvando}
        onFechar={() => setModalOpen(false)}
        rodape={<BotaoPrimario texto="Salvar" tipo="submit" form="form-nova-aula" carregando={salvando} />}
      >
        <form id="form-nova-aula" onSubmit={handleSalvar} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <InputPadrao label="Nome da aula" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} icone="event_note" />
          <InputPadrao label="Horário início" hint="08:00" value={form.horarioInicio} onChange={(e) => setForm({ ...form, horarioInicio: e.target.value })} icone="schedule" />
          <InputPadrao label="Horário fim" hint="09:00" value={form.horarioFim} onChange={(e) => setForm({ ...form, horarioFim: e.target.value })} icone="schedule" />

          {/* Data da aula com seletor via CalendarioMini */}
          <div className="input-padrao">
            <label className="input-padrao__label">Data da aula</label>
            <button
              type="button"
              className={`aulas-modal-date-trigger ${showModalCal ? 'aulas-modal-date-trigger--active' : ''}`}
              onClick={() => setShowModalCal(v => !v)}
              aria-label="Selecionar data da aula"
              aria-expanded={showModalCal}
            >
              <span aria-hidden="true" className="material-icons-outlined aulas-modal-date-trigger__icon">calendar_today</span>
              <span className="aulas-modal-date-trigger__valor">
                {modalDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
              </span>
              <span aria-hidden="true" className="material-icons aulas-modal-date-trigger__arrow">
                {showModalCal ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {/* Calendário personalizado único */}
            {showModalCal && (
              <div className="aulas-modal-cal-box">
                <CalendarioMini
                  selectedDate={modalDate}
                  onSelect={(d) => {
                    selecionarDataModal(d);
                    setShowModalCal(false);
                  }}
                  diasComAula={diasComAulaSet}
                />
              </div>
            )}
          </div>

          {/* Dia da semana — pills visuais */}
          <div className="input-padrao">
            <label className="input-padrao__label">Dia da semana</label>
            <div className="aulas-dias-pills">
              {DIAS.map((d) => (
                <button
                  key={d.nome}
                  type="button"
                  className={`aulas-dia-pill ${form.diaSemana === d.nome ? 'aulas-dia-pill--sel' : ''}`}
                  onClick={() => setForm({ ...form, diaSemana: d.nome })}
                >
                  {d.dia}
                </button>
              ))}
            </div>
          </div>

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
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
              <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
            </div>
          </div>

          {/* Alunos — chips toggle */}
          {alunos.length > 0 && (
            <div className="input-padrao">
              <label className="input-padrao__label">
                Alunos
                {alunosSelecionados.length > 0 && (
                  <span className="aulas-alunos-badge">{alunosSelecionados.length} selecionado{alunosSelecionados.length > 1 ? 's' : ''}</span>
                )}
              </label>
              <div className="aulas-alunos-chips">
                {alunos.map((a) => {
                  const sel = alunosSelecionados.includes(a.id?.toString());
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={`aulas-aluno-chip ${sel ? 'aulas-aluno-chip--sel' : ''}`}
                      onClick={() => toggleAluno(a.id?.toString())}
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
