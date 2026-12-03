import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoErro } from '../../components/EstadoVisual/EstadoVisual';
import OndasVazio from '../../components/EstadoVisual/OndasVazio';
import Esqueleto from '../../components/Esqueleto/Esqueleto';
import BotaoPrimario, { BotaoOutline } from '../../components/BotaoPrimario/BotaoPrimario';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import CalendarioMini from '../../components/CalendarioMini/CalendarioMini';
import CardAula from '../../components/CardAula/CardAula';
import GerenciarAlunosAulaModal from '../../components/GerenciarAlunosAula/GerenciarAlunosAulaModal';
import * as aulasService from '../../services/aulasService';
import * as alunosService from '../../services/alunosService';
import * as usuariosService from '../../services/usuariosService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import {
  DIAS_SEMANA_OPCOES,
  aulaNaData,
  calcularHorarioFimPadrao,
  dataAulaISO,
  dataLocal,
  diaSemanaIndice,
  normalizarDiasSemana,
} from '../../utils/dataAula.js';
import {
  CAPACIDADE_MAXIMA_AULA,
  PERIODOS_AGENDA,
} from '../../constants/agenda.js';
import { montarAgendaDoDia, rotaDetalheAula, rotaFrequenciaAula, validarFormularioTurma } from '../../utils/agendaAulas.js';
import './AulasScreen.css';
import { direcaoDoDia } from '../../utils/movimento';

const DIAS = [
  { nome: 'Segunda', dia: 'Seg' },
  { nome: 'Terça', dia: 'Ter' },
  { nome: 'Quarta', dia: 'Qua' },
  { nome: 'Quinta', dia: 'Qui' },
  { nome: 'Sexta', dia: 'Sex' },
  { nome: 'Sábado', dia: 'Sáb' },
  { nome: 'Domingo', dia: 'Dom' },
];

function formatarDataISO(date) {
  const ano = date.getFullYear();
  const mes = String(date.getMonth() + 1).padStart(2, '0');
  const dia = String(date.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function isSameDay(a, b) {
  if (!a || !b) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function inicioDaSemana(ref) {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const diaSemana = d.getDay();
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana;
  d.setDate(d.getDate() + diff);
  return d;
}

export default function AulasScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const dataParam = searchParams.get('data');
  const selectedDate = useMemo(() => {
    if (dataParam) {
      const parsed = dataLocal(dataParam);
      if (parsed) return parsed;
    }
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  }, [dataParam]);

  const selectedDateISO = useMemo(() => formatarDataISO(selectedDate), [selectedDate]);
  const [diaVisto, setDiaVisto] = useState(selectedDateISO);
  const [direcaoDia, setDirecaoDia] = useState('');
  if (diaVisto !== selectedDateISO) {
    setDiaVisto(selectedDateISO);
    setDirecaoDia(direcaoDoDia(diaVisto, selectedDateISO));
  }

  const atualizarData = (novaData) => {
    const iso = formatarDataISO(novaData);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('data', iso);
      return next;
    }, { replace: true });
  };

  const inicioSemanaAtiva = useMemo(() => inicioDaSemana(selectedDate), [selectedDate]);
  const [calOpen, setCalOpen] = useState(false);
  const diasRef = useRef(null);
  const calDropdownRef = useRef(null);
  const formAulaRef = useRef(null);

  const capacidadePadrao = CAPACIDADE_MAXIMA_AULA;

  const irSemanaAnterior = () => {
    const novaData = new Date(selectedDate);
    novaData.setDate(novaData.getDate() - 7);
    atualizarData(novaData);
  };

  const irProximaSemana = () => {
    const novaData = new Date(selectedDate);
    novaData.setDate(novaData.getDate() + 7);
    atualizarData(novaData);
  };

  // Mantém o dia selecionado visível na faixa rápida
  useEffect(() => {
    const faixa = diasRef.current;
    if (!faixa) return;

    const mostrarDiaSelecionado = () => {
      const selecionado = faixa.querySelector('[aria-pressed="true"]');
      if (!selecionado || !faixa.clientWidth) return;

      const faixaRect = faixa.getBoundingClientRect();
      const diaRect = selecionado.getBoundingClientRect();
      const inicioVisivel = faixaRect.left + faixa.clientLeft;
      const fimVisivel = inicioVisivel + faixa.clientWidth;
      const margem = 4;

      if (diaRect.left < inicioVisivel + margem) {
        faixa.scrollLeft += diaRect.left - inicioVisivel - margem;
      } else if (diaRect.right > fimVisivel - margem) {
        faixa.scrollLeft += diaRect.right - fimVisivel + margem;
      }
    };

    mostrarDiaSelecionado();
    const observer = new ResizeObserver(mostrarDiaSelecionado);
    observer.observe(faixa);
    return () => observer.disconnect();
  }, [selectedDate]);

  // Fecha calendário ao clicar fora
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
  const [periodoFiltroMobile, setPeriodoFiltroMobile] = useState('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(() => new Date());
  const [showModalCal, setShowModalCal] = useState(false);
  const [editAula, setEditAula] = useState(null);
  const [form, setForm] = useState({
    nome: '',
    horarioInicio: '',
    horarioFim: '',
    tipoRecorrencia: 'semanal',
    diasSemana: [0],
    diaMes: 1,
    capacidadeMaxima: CAPACIDADE_MAXIMA_AULA,
    usuarioId: '',
  });
  const [professores, setProfessores] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [alunosSelecionados, setAlunosSelecionados] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [etapaSalvamento, setEtapaSalvamento] = useState('');
  const [turmaCriadaParcialmente, setTurmaCriadaParcialmente] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const [avisoCapacidadeModal, setAvisoCapacidadeModal] = useState('');

  // Modal para gestão direta de alunos em turma persistida
  const [aulaParaAlunos, setAulaParaAlunos] = useState(null);

  const [todasAulas, setTodasAulas] = useState([]);
  const [turmasAgendaDia, setTurmasAgendaDia] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);

  // Carregamento de dados unificado usando /turmas/agenda e /turmas
  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [resAgenda, resTurmas, resProfessores, resAlunos] = await Promise.all([
        aulasService.listarAgendaPorData(selectedDateISO),
        aulasService.listar().catch(() => []),
        usuariosService.listar().catch(() => []),
        alunosService.listar().catch(() => []),
      ]);

      if (!isCurrent()) return;

      const profMap = new Map();
      resProfessores.forEach((p) => profMap.set(p.id?.toString(), p.nome));

      const enriquecer = (a) => {
        const alunosDaTurma = Array.isArray(a.alunos) ? a.alunos : [];
        return {
          ...a,
          professorNome: profMap.get(a.usuarioId?.toString()) || a.professorNome || `Professor #${a.usuarioId}`,
          alunos: alunosDaTurma,
          alunoIds: alunosDaTurma.map((al) => (al.aluno_id ?? al.id).toString()),
          alunosNomes: alunosDaTurma.map((al) => al.nome || al.aluno_nome).filter(Boolean),
        };
      };

      const doDiaCompletas = (Array.isArray(resAgenda?.turmas) ? resAgenda.turmas : []).map(enriquecer);
      const todasCompletas = (Array.isArray(resTurmas) && resTurmas.length > 0 ? resTurmas : doDiaCompletas).map(enriquecer);

      setTurmasAgendaDia(doDiaCompletas);
      setTodasAulas(todasCompletas);
      setProfessores(resProfessores);
      setAlunos(resAlunos);
      setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message || 'Erro ao carregar a grade de turmas.');
      setEstado('erro');
    }
  }, [selectedDateISO]);

  const recarregar = () => {
    setEstado('carregando');
    carregar();
  };

  useInitialLoad(carregar);

  // Mapeia as turmas resolvidas na grade fixa de 12 slots do dia selecionado
  const agendaDoDia = useMemo(() => {
    return montarAgendaDoDia(turmasAgendaDia, selectedDateISO, capacidadePadrao);
  }, [turmasAgendaDia, selectedDateISO, capacidadePadrao]);

  // Verifica se uma data possui alguma turma recorrente ou pontual ativa
  const possuiAulaNaData = useCallback((isoDia) => {
    return todasAulas.some((a) => aulaNaData(a, isoDia));
  }, [todasAulas]);

  // Set de datas com aulas para compatibilidade
  const diasComAulaSet = useMemo(() => {
    const s = new Set();
    todasAulas.forEach((a) => {
      const iso = dataAulaISO(a);
      if (iso) s.add(iso.split('T')[0].split(' ')[0]);
    });
    return s;
  }, [todasAulas]);

  // Filtro de busca textual (pesquisa por turma, professor, horários e nomes dos alunos)
  const termoBusca = busca.trim().toLowerCase();
  const aulaCorrespondeBusca = useCallback((aula) => {
    if (!termoBusca) return true;
    const nome = (aula.nome || '').toLowerCase();
    const prof = (aula.professorNome || '').toLowerCase();
    const inicio = (aula.horarioInicio || '').toLowerCase();
    const fim = (aula.horarioFim || '').toLowerCase();
    const alunosList = (aula.alunosNomes || []).join(' ').toLowerCase();
    return (
      nome.includes(termoBusca) ||
      prof.includes(termoBusca) ||
      inicio.includes(termoBusca) ||
      fim.includes(termoBusca) ||
      alunosList.includes(termoBusca)
    );
  }, [termoBusca]);

  // Métricas do dia selecionado
  const totalTurmasDia = agendaDoDia.totalTurmas ?? 0;
  const totalAlunosMatriculados = agendaDoDia.totalAlunosMatriculados ?? 0;

  // Abertura do modal para cadastrar ou editar turma
  const openModal = async (aula = null, slotPadrao = null) => {
    setEditAula(aula);
    setErroFormulario('');
    setTurmaCriadaParcialmente(false);
    setAvisoCapacidadeModal('');
    setShowModalCal(false);

    if (aula) {
      const dataIso = aula.dataInicio || dataAulaISO(aula) || selectedDateISO;
      const parsed = dataLocal(dataIso) || selectedDate;
      const dowPadrao = diaSemanaIndice(parsed) ?? 0;
      const diasIniciais = normalizarDiasSemana(aula.diasSemana);

      setForm({
        nome: aula.nome || '',
        horarioInicio: aula.horarioInicio || '',
        horarioFim: aula.horarioFim || calcularHorarioFimPadrao(aula.horarioInicio),
        tipoRecorrencia: aula.tipoRecorrencia || 'semanal',
        diasSemana: diasIniciais.length > 0 ? diasIniciais : [dowPadrao],
        diaMes: aula.diaMes || parsed.getDate(),
        capacidadeMaxima: capacidadePadrao,
        usuarioId: aula.usuarioId?.toString() || '',
      });
      setModalDate(parsed);

      try {
        const vinculados = await aulaAlunoService.obterAlunosDeUmaAula(aula.id);
        setAlunosSelecionados(vinculados.map((v) => (v.aluno_id || v.id).toString()));
      } catch (e) {
        console.error('Falha ao carregar alunos vinculados:', e);
        setAlunosSelecionados([]);
      }
    } else {
      const dowSelecionado = diaSemanaIndice(selectedDate) ?? 0;
      const inicioPadrao = slotPadrao?.inicio || '09:00';
      const fimPadrao = slotPadrao?.fim || calcularHorarioFimPadrao(inicioPadrao) || '10:00';
      setForm({
        nome: slotPadrao ? `Turma ${slotPadrao.inicio}` : 'Nova Turma',
        horarioInicio: inicioPadrao,
        horarioFim: fimPadrao,
        tipoRecorrencia: 'semanal',
        diasSemana: [dowSelecionado],
        diaMes: selectedDate.getDate(),
        capacidadeMaxima: capacidadePadrao,
        usuarioId: professores[0]?.id?.toString() || '',
      });
      setModalDate(selectedDate);
      setAlunosSelecionados([]);
    }

    setModalOpen(true);
  };

  const closeModal = () => {
    if (salvando) return;
    setModalOpen(false);
    setEditAula(null);
    setShowModalCal(false);
    setErroFormulario('');
    setAvisoCapacidadeModal('');
  };

  const toggleDiaSemanaForm = (valorDia) => {
    setForm((prev) => {
      const atual = Array.isArray(prev.diasSemana) ? prev.diasSemana : [];
      if (atual.includes(valorDia)) {
        if (atual.length === 1) return prev; // mantém ao menos 1 dia
        return { ...prev, diasSemana: atual.filter((d) => d !== valorDia) };
      }
      return { ...prev, diasSemana: [...atual, valorDia].sort((a, b) => a - b) };
    });
  };

  const handleChangeHorarioInicio = (novoInicio) => {
    setForm((prev) => {
      const fimCalculado = calcularHorarioFimPadrao(novoInicio);
      const fimAnteriorPadrao = calcularHorarioFimPadrao(prev.horarioInicio);
      const deveAtualizarFim = !prev.horarioFim || prev.horarioFim === fimAnteriorPadrao;
      return {
        ...prev,
        horarioInicio: novoInicio,
        horarioFim: deveAtualizarFim && fimCalculado ? fimCalculado : prev.horarioFim,
      };
    });
  };

  // Alterna aluno selecionado respeitando a capacidade máxima configurada
  const toggleAluno = (aId) => {
    const limite = Number(form.capacidadeMaxima) || capacidadePadrao;
    setAlunosSelecionados((prev) => {
      if (prev.includes(aId)) {
        setAvisoCapacidadeModal('');
        return prev.filter((x) => x !== aId);
      }
      if (prev.length >= limite) {
        setAvisoCapacidadeModal(`Capacidade máxima de ${limite} alunos por horário atingida.`);
        return prev;
      }
      setAvisoCapacidadeModal('');
      return [...prev, aId];
    });
  };

  // Submissão do modal
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroFormulario('');

    const limite = Number(form.capacidadeMaxima) || capacidadePadrao;
    const erroValidacao = validarFormularioTurma({
      ...form,
      alunosSelecionados,
      capacidadeMaxima: limite,
    });
    if (erroValidacao) {
      setErroFormulario(erroValidacao);
      requestAnimationFrame(() => formAulaRef.current?.scrollIntoView({ block: 'start' }));
      return;
    }

    setSalvando(true);
    let turmaCriadaId = null;
    try {
      const dataIso = formatarDataISO(modalDate);
      const horarioInicio = form.horarioInicio.trim();
      const horarioFim = form.horarioFim.trim() || calcularHorarioFimPadrao(horarioInicio);
      const payload = {
        nome: form.nome.trim(),
        horarioInicio,
        horarioFim,
        tipoRecorrencia: form.tipoRecorrencia,
        diasSemana: form.tipoRecorrencia === 'semanal' ? form.diasSemana : [],
        diaMes: form.tipoRecorrencia === 'mensal' ? (Number(form.diaMes) || modalDate.getDate()) : null,
        capacidadeMaxima: limite,
        usuarioId: form.usuarioId || null,
        dataInicio: dataIso,
        data: dataIso,
      };

      const opcoesMatricula = {
        tipoRecorrencia: form.tipoRecorrencia === 'pontual' ? 'pontual' : (form.tipoRecorrencia === 'diaria' ? 'diaria' : (form.tipoRecorrencia === 'mensal' ? 'mensal' : 'semanal')),
        diasSemana: form.tipoRecorrencia === 'semanal' ? form.diasSemana : undefined,
        diaMes: form.tipoRecorrencia === 'mensal' ? (Number(form.diaMes) || modalDate.getDate()) : undefined,
        dataInicio: dataIso,
      };

      let aulaSalvaId;
      if (editAula) {
        payload.id = editAula.id;
        setEtapaSalvamento('Salvando alterações da turma...');
        await aulasService.atualizar(payload);
        aulaSalvaId = editAula.id;

        setEtapaSalvamento('Consultando matrículas atuais...');
        const existentes = await aulaAlunoService.obterAlunosDeUmaAula(aulaSalvaId);
        const idsExistentes = new Set(existentes.map((x) => (x.aluno_id || x.id)?.toString()).filter(Boolean));
        const novos = new Set(alunosSelecionados);

        for (const idExist of idsExistentes) {
          if (!novos.has(idExist)) {
            setEtapaSalvamento('Atualizando matrículas...');
            await aulaAlunoService.remover(aulaSalvaId, parseInt(idExist, 10));
          }
        }
        for (const idNovo of novos) {
          if (!idsExistentes.has(idNovo)) {
            setEtapaSalvamento('Atualizando matrículas...');
            await aulaAlunoService.associar(aulaSalvaId, parseInt(idNovo, 10), opcoesMatricula);
          }
        }
      } else {
        setEtapaSalvamento('Enviando turma ao backend local...');
        const criada = await aulasService.criar(payload);
        aulaSalvaId = criada.id;
        turmaCriadaId = aulaSalvaId;

        for (const [index, aId] of alunosSelecionados.entries()) {
          setEtapaSalvamento(`Matriculando aluno ${index + 1} de ${alunosSelecionados.length}...`);
          await aulaAlunoService.associar(aulaSalvaId, parseInt(aId, 10), opcoesMatricula);
        }
      }

      setEtapaSalvamento('Turma salva. Atualizando a agenda...');
      setModalOpen(false);
      setEditAula(null);
      setShowModalCal(false);
      setErroFormulario('');
      setAvisoCapacidadeModal('');
      void carregar();
    } catch (err) {
      if (turmaCriadaId) {
        setTurmaCriadaParcialmente(true);
        setErroFormulario(`Turma criada (ID ${turmaCriadaId}), mas uma matrícula falhou. Feche o modal e edite a turma para ajustar os alunos. ${err.message || ''}`);
      } else {
        setErroFormulario(err.message || 'Não foi possível salvar a turma.');
      }
    } finally {
      setSalvando(false);
      setEtapaSalvamento('');
    }
  };

  // Alunos ativos elegíveis para o modal
  const alunosAtivos = useMemo(() => {
    return alunos.filter((a) => a.ativo !== false);
  }, [alunos]);

  // Verifica se há alguma ocorrência compatível com a busca na agenda inteira
  const temAlgumaOcorrenciaNaBusca = useMemo(() => {
    if (!termoBusca) return true;
    const matchSlots = agendaDoDia.horarios.some((h) => h.ocorrencias.some(aulaCorrespondeBusca));
    const matchOutras = (agendaDoDia.outras || []).some(aulaCorrespondeBusca);
    return matchSlots || matchOutras;
  }, [termoBusca, agendaDoDia, aulaCorrespondeBusca]);

  return (
    <AppLayout titulo="Agenda de Aulas" subtitulo="Agenda e organização de turmas">
      {/* ── Navegação de Data: Seletor Compacto + Semana Rápida ── */}
      <div className="aulas-header-nav">
        {/* Seletor dropdown com calendário */}
        <div className="aulas-cal-dropdown-container" ref={calDropdownRef}>
          <button
            type="button"
            className={`aulas-cal-trigger ${calOpen ? 'aulas-cal-trigger--active' : ''}`}
            onClick={() => setCalOpen((prev) => !prev)}
            aria-expanded={calOpen}
            aria-label="Selecionar data da agenda"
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
                  atualizarData(date);
                  setCalOpen(false);
                }}
                diasComAula={diasComAulaSet}
                possuiAulaNaData={possuiAulaNaData}
              />
            </div>
          )}
        </div>

        {/* Semana rápida com navegação < > e indicador de aulas */}
        <div className="aulas-semana-container">
          <button
            type="button"
            className="aulas-semana-nav-btn"
            onClick={irSemanaAnterior}
            aria-label="Semana anterior"
          >
            <span aria-hidden="true" className="material-icons">chevron_left</span>
          </button>

          <div className="aulas-dias" ref={diasRef}>
            {DIAS.map((d, i) => {
              const data = new Date(
                inicioSemanaAtiva.getFullYear(),
                inicioSemanaAtiva.getMonth(),
                inicioSemanaAtiva.getDate() + i,
              );
              const sel = isSameDay(data, selectedDate);
              const isoDia = formatarDataISO(data);
              const temAulasNesteDia = possuiAulaNaData(isoDia);

              return (
                <button
                  key={d.dia}
                  type="button"
                  aria-pressed={sel}
                  aria-label={`${d.nome}, ${data.getDate()} de ${data.toLocaleDateString('pt-BR', { month: 'long' })}${temAulasNesteDia ? ' (possui turmas)' : ''}`}
                  className={`aulas-dia ${sel ? 'aulas-dia--sel' : ''}`}
                  onClick={() => atualizarData(data)}
                >
                  <span className="aulas-dia__nome">{d.dia}</span>
                  <span className="aulas-dia__num">{data.getDate()}</span>
                  {temAulasNesteDia && <span className="aulas-dia__dot" aria-hidden="true" />}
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

      {/* ── Toolbar Integrada: Busca + Métricas + Configuração de Capacidade + Nova Turma ── */}
      <div className="aulas-toolbar">
        <div className="aulas-toolbar__search">
          <span aria-hidden="true" className="material-icons aulas-toolbar__search-icon">search</span>
          <input
            aria-label="Buscar turma, professor ou aluno"
            className="aulas-toolbar__search-input"
            placeholder="Buscar por aluno, turma ou horário..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {busca && (
            <button
              type="button"
              className="aulas-toolbar__search-clear"
              aria-label="Limpar busca"
              onClick={() => setBusca('')}
            >
              <span aria-hidden="true" className="material-icons">close</span>
            </button>
          )}
        </div>

        <div className="aulas-toolbar__acoes">
          <div className="aulas-toolbar__chips" title="Resumo do dia">
            <span className="aulas-toolbar__chip">
              <span aria-hidden="true" className="material-icons-outlined">event_note</span>
              <span><strong>{totalTurmasDia}</strong> {totalTurmasDia === 1 ? 'turma' : 'turmas'}</span>
            </span>
            <span className="aulas-toolbar__chip">
              <span aria-hidden="true" className="material-icons-outlined">people</span>
              <span><strong>{totalAlunosMatriculados}</strong> {totalAlunosMatriculados === 1 ? 'aluno' : 'alunos'}</span>
            </span>

          </div>

          <button
            type="button"
            className="aulas-btn-nova-turma"
            onClick={() => openModal(null, { inicio: '09:00', fim: '10:00' })}
            title="Cadastrar nova turma"
          >
            <span aria-hidden="true" className="material-icons">add</span>
            <span>Nova turma</span>
          </button>
        </div>
      </div>

      {/* ── Filtro rápido de turnos no Mobile ── */}
      <div className="aulas-turnos-mobile-nav" role="tablist" aria-label="Filtrar turnos">
        <button
          type="button"
          role="tab"
          aria-selected={periodoFiltroMobile === 'todos'}
          className={`aulas-turno-mobile-pill ${periodoFiltroMobile === 'todos' ? 'aulas-turno-mobile-pill--sel' : ''}`}
          onClick={() => setPeriodoFiltroMobile('todos')}
        >
          <span>Todos (12)</span>
        </button>
        {PERIODOS_AGENDA.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={periodoFiltroMobile === p.id}
            className={`aulas-turno-mobile-pill ${periodoFiltroMobile === p.id ? 'aulas-turno-mobile-pill--sel' : ''}`}
            onClick={() => setPeriodoFiltroMobile(p.id)}
          >
            <span aria-hidden="true" className="material-icons-outlined aulas-turno-mobile-pill__icon">{p.icone}</span>
            <span>{p.rotulo}</span>
          </button>
        ))}
      </div>

      {/* ── Grade de Pipelines: Manhã, Tarde e Noite Lado a Lado ── */}
      <div className="aulas-conteudo-scroll">
        {estado === 'carregando' && <Esqueleto tipo="aulas" mensagem="Carregando horários da agenda..." />}
        {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />}

        {estado === 'sucesso' && !temAlgumaOcorrenciaNaBusca && termoBusca && (
          <div className="aulas-empty">
            <span aria-hidden="true" className="material-icons aulas-empty__icon">search_off</span>
            <h3 className="aulas-empty__title">Nenhuma turma encontrada</h3>
            <p className="aulas-empty__desc">Não há horários correspondentes a &quot;{busca}&quot; nesta data.</p>
            <BotaoOutline texto="Limpar filtro" icone="clear" onClick={() => setBusca('')} />
          </div>
        )}

        {estado === 'sucesso' && (temAlgumaOcorrenciaNaBusca || !termoBusca) && (
          <div key={selectedDateISO} className={direcaoDia ? `aulas-troca aulas-troca--${direcaoDia}` : undefined}>
            <div className="aulas-pipelines">
              {PERIODOS_AGENDA.map((periodo) => {
                const visivelMobile = periodoFiltroMobile === 'todos' || periodoFiltroMobile === periodo.id;

                const horariosDoPeriodo = agendaDoDia.horarios.filter((h) => h.periodo === periodo.id);
                const turmasNoPeriodo = horariosDoPeriodo.reduce((acc, h) => acc + h.ocorrencias.length, 0);

                const horariosFiltrados = horariosDoPeriodo.map((h) => ({
                  ...h,
                  ocorrencias: h.ocorrencias.filter(aulaCorrespondeBusca),
                }));

                const temMatchNoPeriodo = horariosFiltrados.some((h) => h.ocorrencias.length > 0);

                return (
                  <section
                    key={periodo.id}
                    className={`aulas-pipeline ${!visivelMobile ? 'aulas-pipeline--oculto-mobile' : ''}`}
                    aria-labelledby={`pipeline-titulo-${periodo.id}`}
                  >
                    <header className="aulas-pipeline__header">
                      <div className="aulas-pipeline__titulo-box">
                        <span aria-hidden="true" className="material-icons-outlined aulas-pipeline__icone">
                          {periodo.icone}
                        </span>
                        <div>
                          <h2 id={`pipeline-titulo-${periodo.id}`} className="aulas-pipeline__titulo">
                            {periodo.rotulo}
                          </h2>
                          <span className="aulas-pipeline__subtitulo">
                            {String(periodo.inicio).padStart(2, '0')}:00 às {String(periodo.fim).padStart(2, '0')}:00
                          </span>
                        </div>
                      </div>
                      <span className="aulas-pipeline__badge-turmas">
                        {turmasNoPeriodo} {turmasNoPeriodo === 1 ? 'ativa' : 'ativas'}
                      </span>
                    </header>

                    <div className="aulas-pipeline__cards">
                      {termoBusca && !temMatchNoPeriodo ? (
                        <div className="aulas-pipeline__vazio">
                          <OndasVazio icone="event_busy" />
                          <span>Sem turmas neste turno para a busca</span>
                        </div>
                      ) : (
                        horariosFiltrados.map((horarioSlot) => {
                          const temAulas = horarioSlot.ocorrencias.length > 0;

                          if (temAulas) {
                            return horarioSlot.ocorrencias.map((aula) => (
                              <div key={aula.id} className="fade-slide-up">
                                <CardAula
                                  aula={aula}
                                  totalAlunos={aula.vagasOcupadas ?? aula.alunoIds?.length ?? 0}
                                  capacidade={capacidadePadrao}
                                  onDetalhes={() => navigate(rotaDetalheAula(aula.id, selectedDateISO))}
                                  onFrequencia={() => navigate(rotaFrequenciaAula(aula.id, selectedDateISO))}
                                  onEditar={() => openModal(aula, horarioSlot)}
                                  onAlunos={() => setAulaParaAlunos(aula)}
                                />
                              </div>
                            ));
                          }

                          if (termoBusca) return null;

                          return (
                            <div key={horarioSlot.chave} className="fade-slide-up">
                              <CardAula
                                vazio
                                horarioSlot={horarioSlot}
                                capacidade={capacidadePadrao}
                                onAbrirTurma={() => openModal(null, horarioSlot)}
                              />
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Seção adicional para horários especiais/fora da grade padrão (se houver) */}
            {agendaDoDia.outras && agendaDoDia.outras.length > 0 && (
              <div className="aulas-outras-secao">
                <h3 className="aulas-outras-titulo">
                  <span aria-hidden="true" className="material-icons-outlined">schedule</span>
                  <span>Outros horários neste dia ({agendaDoDia.outras.length})</span>
                </h3>
                <div className="aulas-outras-grid">
                  {agendaDoDia.outras.filter(aulaCorrespondeBusca).map((aula) => (
                    <div key={aula.id} className="fade-slide-up">
                      <CardAula
                        aula={aula}
                        totalAlunos={aula.vagasOcupadas ?? aula.alunoIds?.length ?? 0}
                        capacidade={capacidadePadrao}
                        onDetalhes={() => navigate(rotaDetalheAula(aula.id, selectedDateISO))}
                        onFrequencia={() => navigate(rotaFrequenciaAula(aula.id, selectedDateISO))}
                        onEditar={() => openModal(aula)}
                        onAlunos={() => setAulaParaAlunos(aula)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Modal de Gestão Rápida de Alunos ── */}
      {aulaParaAlunos && (
        <GerenciarAlunosAulaModal
          aula={aulaParaAlunos}
          dataReferencia={selectedDateISO}
          aberto={Boolean(aulaParaAlunos)}
          capacidadeMaxima={capacidadePadrao}
          onFechar={() => setAulaParaAlunos(null)}
          onAlterado={() => carregar()}
          onAtualizado={() => carregar()}
        />
      )}

      {/* ── Modal de Criação / Edição de Turma ── */}
      <ModalFormulario
        titulo={editAula ? 'Editar Turma' : 'Cadastrar Nova Turma'}
        aberto={modalOpen}
        ocupado={salvando}
        onFechar={closeModal}
        rodape={
          <div className="aulas-form__footer">
            {erroFormulario && <p className="aulas-form__footer-erro" role="alert">{erroFormulario}</p>}
            {salvando && <p role="status" aria-live="polite">{etapaSalvamento || 'Aguardando resposta do backend...'}</p>}
            <BotaoPrimario
              texto={editAula ? 'Salvar Alterações' : 'Criar Turma'}
              tipo="button"
              onClick={() => formAulaRef.current?.requestSubmit()}
              carregando={salvando}
              disabled={salvando || turmaCriadaParcialmente}
            />
          </div>
        }
      >
        <form ref={formAulaRef} id="form-aula" onSubmit={handleSubmit} className="aulas-form" noValidate>
          {avisoCapacidadeModal && (
            <p className="aulas-form__aviso" role="status">
              <span aria-hidden="true" className="material-icons">warning_amber</span>
              {avisoCapacidadeModal}
            </p>
          )}

          <fieldset disabled={salvando} className="aulas-form__fieldset">
            <InputPadrao
              label="Nome da Turma"
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              placeholder="Ex: Pilates Manhã, Turma 09:00"
              required
              icone="event_note"
            />

            <div className="aulas-form__grid-horarios">
              <InputPadrao
                label="Horário Início"
                type="time"
                value={form.horarioInicio}
                onChange={(e) => handleChangeHorarioInicio(e.target.value)}
                required
                icone="schedule"
              />
              <InputPadrao
                label="Horário Fim (padrão +1h)"
                type="time"
                value={form.horarioFim}
                onChange={(e) => setForm({ ...form, horarioFim: e.target.value })}
                icone="schedule"
              />
            </div>

            {/* Tipo de Recorrência da Turma */}
            <div className="input-padrao">
              <label className="input-padrao__label" htmlFor="select-recorrencia-turma">Recorrência da Turma</label>
              <div className="select-wrapper">
                <span aria-hidden="true" className="material-icons select-wrapper__icon">repeat</span>
                <select
                  id="select-recorrencia-turma"
                  className="select-wrapper__select"
                  value={form.tipoRecorrencia}
                  onChange={(e) => setForm({ ...form, tipoRecorrencia: e.target.value })}
                >
                  <option value="semanal">Semanal (dias fixos da semana)</option>
                  <option value="diaria">Diária (todos os dias)</option>
                  <option value="mensal">Mensal (dia fixo do mês)</option>
                  <option value="pontual">Pontual (apenas em uma data)</option>
                </select>
                <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
              </div>
            </div>

            {/* Seletor multi-dias da semana quando Recorrência = Semanal */}
            {form.tipoRecorrencia === 'semanal' && (
              <div className="input-padrao">
                <label className="input-padrao__label">Dias da Semana da Turma</label>
                <div className="aulas-dias-pills" role="group" aria-label="Dias da semana da turma">
                  {DIAS_SEMANA_OPCOES.map((d) => {
                    const sel = Array.isArray(form.diasSemana) && form.diasSemana.includes(d.valor);
                    return (
                      <button
                        key={d.valor}
                        type="button"
                        aria-pressed={sel}
                        aria-label={d.rotulo}
                        className={`aulas-dia-pill ${sel ? 'aulas-dia-pill--sel' : ''}`}
                        onClick={() => toggleDiaSemanaForm(d.valor)}
                      >
                        {d.sigla}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dia do mês quando Recorrência = Mensal */}
            {form.tipoRecorrencia === 'mensal' && (
              <InputPadrao
                label="Dia do Mês (1 a 31)"
                type="number"
                min="1"
                max="31"
                value={String(form.diaMes || 1)}
                onChange={(e) => setForm({ ...form, diaMes: Number(e.target.value) || 1 })}
                icone="today"
              />
            )}

            {/* Seletor de Data de Início no Modal */}
            <div className="input-padrao">
              <label className="input-padrao__label">
                {form.tipoRecorrencia === 'pontual' ? 'Data da Aula' : 'Data de Início da Turma'}
              </label>
              <button
                type="button"
                className={`aulas-modal-date-trigger ${showModalCal ? 'aulas-modal-date-trigger--active' : ''}`}
                onClick={() => setShowModalCal((prev) => !prev)}
              >
                <span aria-hidden="true" className="material-icons aulas-modal-date-trigger__icon">calendar_today</span>
                <span className="aulas-modal-date-trigger__valor">
                  {modalDate.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' })}
                </span>
                <span aria-hidden="true" className="material-icons aulas-modal-date-trigger__arrow">
                  {showModalCal ? 'expand_less' : 'expand_more'}
                </span>
              </button>
              {showModalCal && (
                <div className="aulas-modal-cal-box">
                  <CalendarioMini
                    selectedDate={modalDate}
                    onSelect={(d) => {
                      setModalDate(d);
                      setShowModalCal(false);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Professor Responsável */}
            <div className="input-padrao">
              <label className="input-padrao__label">Professor Responsável</label>
              <div className="select-wrapper">
                <span aria-hidden="true" className="material-icons select-wrapper__icon">person</span>
                <select
                  className="select-wrapper__select"
                  value={form.usuarioId}
                  onChange={(e) => setForm({ ...form, usuarioId: e.target.value })}
                  required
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

            {/* Seleção de Alunos com Limite Dinâmico configurado */}
            {alunosAtivos.length > 0 && (
              <div className="input-padrao">
                <div className="aulas-modal-aviso-capacidade">
                  <label className="input-padrao__label" style={{ margin: 0 }}>
                    Alunos Matriculados ({alunosSelecionados.length}/{form.capacidadeMaxima || capacidadePadrao})
                  </label>
                  {alunosSelecionados.length >= (form.capacidadeMaxima || capacidadePadrao) && (
                    <span style={{ color: 'var(--color-primary-dark)', fontWeight: 'bold' }}>
                      Turma Lotada
                    </span>
                  )}
                </div>

                <div className="aulas-alunos-chips">
                  {alunosAtivos.map((a) => {
                    const limite = form.capacidadeMaxima || capacidadePadrao;
                    const sel = alunosSelecionados.includes(a.id?.toString());
                    const bloqueado = !sel && alunosSelecionados.length >= limite;

                    return (
                      <button
                        key={a.id}
                        type="button"
                        className={`aulas-aluno-chip ${sel ? 'aulas-aluno-chip--sel' : ''} ${bloqueado ? 'aulas-aluno-chip--bloqueado' : ''}`}
                        onClick={() => toggleAluno(a.id?.toString())}
                        title={bloqueado ? `Limite de ${limite} alunos atingido` : ''}
                      >
                        <span className="aulas-aluno-chip__avatar">
                          {(a.nome || '?')[0].toUpperCase()}
                        </span>
                        <span className="aulas-aluno-chip__nome">{a.nome}</span>
                        {sel && (
                          <span aria-hidden="true" className="material-icons aulas-aluno-chip__check">
                            check
                          </span>
                        )}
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



