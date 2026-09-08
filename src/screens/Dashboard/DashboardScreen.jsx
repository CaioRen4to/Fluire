import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import * as dashboardService from '../../services/dashboardService';
import * as aulasService from '../../services/aulasService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import { mesAnoAtual } from '../../utils/formatDate';
import { normalizarDia, isHorarioEmAndamento } from '../../utils/formatters';
import { DIAS_SEMANA, DIAS_NOMES } from '../../constants/diasSemana';
import './DashboardScreen.css';

export default function DashboardScreen() {
  const [estado, setEstado] = useState('carregando');
  const [dashboard, setDashboard] = useState(null);
  const [aulas, setAulas] = useState([]);
  const [erro, setErro] = useState(null);
  const [selectedDay, setSelectedDay] = useState(new Date().getDay() === 0 ? 6 : new Date().getDay() - 1);
  const navigate = useNavigate();

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [dashData, aulasData, assocData] = await Promise.all([
        dashboardService.buscarDashboard(),
        aulasService.listar(),
        aulaAlunoService.listar().catch(() => []),
      ]);
      if (!isCurrent()) return;
      const mapAssoc = {};
      for (const a of assocData) {
        const key = a.aulaId.toString();
        if (!mapAssoc[key]) mapAssoc[key] = [];
        mapAssoc[key].push(a.alunoId.toString());
      }
      const aulasComAlunos = aulasData.map((aula) => ({ ...aula, alunoIds: mapAssoc[aula.id] || aula.alunoIds || [] }));
      setDashboard(dashData);
      setAulas(aulasComAlunos);
      setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const diaSemanaHoje = () => { const dow = new Date().getDay(); return DIAS_SEMANA[dow === 0 ? 7 : dow]; };
  const aulasHoje = aulas.filter((a) => normalizarDia(a.diaSemana) === normalizarDia(diaSemanaHoje()));
  const aulasHojeCount = aulasHoje.length;
  const emAndamento = aulasHoje.filter((a) => isHorarioEmAndamento(a.horarioInicio, a.horarioFim)).length;

  const todayClassesReal = aulasHoje
    .sort((a, b) => a.horarioInicio.localeCompare(b.horarioInicio))
    .map((a) => ({
      id: a.id,
      title: a.nome,
      teacher: a.professorNome || `Professor #${a.usuarioId}`,
      time: `${a.horarioInicio} - ${a.horarioFim}`,
      students: `${a.alunoIds.length} alunos`,
      status: isHorarioEmAndamento(a.horarioInicio, a.horarioFim) ? 'andamento' : 'ativa',
    }));

  // Frequência semanal recebida limpamente do dashboardService
  const frequenciaSemana = (() => {
    if (!dashboard) return [];
    return (dashboard.weeklyFrequency || []).map((item, i) => {
      const presencas = item.count || 0;
      const total = dashboard.totalAlunos || 0;
      const pct = total === 0 ? 0 : Math.round((presencas / total) * 100);
      return { 
        day: item.day, 
        fullName: DIAS_NOMES[i] || item.day, 
        value: item.value, 
        presencas, 
        total, 
        percentual: pct 
      };
    });
  })();

  const statusColor = (status) => {
    if (status === 'ativa') return 'var(--color-sucesso)';
    if (status === 'andamento') return 'var(--color-em-andamento)';
    if (status === 'lotada') return 'var(--color-lotado)';
    return 'var(--color-primary)';
  };

  if (estado === 'carregando') return <AppLayout titulo="Dashboard"><EstadoCarregando mensagem="Carregando dashboard..." /></AppLayout>;
  if (estado === 'erro') return <AppLayout titulo="Dashboard"><EstadoErro mensagem={erro} onTentarNovamente={recarregar} /></AppLayout>;
  if (!dashboard) return <AppLayout titulo="Dashboard"><EstadoVazio titulo="Nenhum dado encontrado." subtitulo="Tente recarregar." icone="dashboard" onAcao={recarregar} textoAcao="Recarregar" /></AppLayout>;

  return (
    <AppLayout titulo="Dashboard">
      <div className="dash-content">
        {/* Cards Estatísticos */}
        <div className="dash-cards">
          <div className="dash-stat-card">
            <div className="dash-stat-info"><span className="dash-stat-label">Total de Alunos</span><span className="dash-stat-value">{dashboard.totalAlunos}</span></div>
            <div className="dash-stat-icon" style={{ background: 'rgba(236,163,29,0.12)' }}><span aria-hidden="true" className="material-icons" style={{ color: 'var(--color-primary)' }}>people_outline</span></div>
          </div>
          <div className="dash-stat-card">
            <div className="dash-stat-info"><span className="dash-stat-label">Aulas Hoje</span><span className="dash-stat-value">{aulasHojeCount}</span></div>
            <div className="dash-stat-icon" style={{ background: 'rgba(109,184,154,0.12)' }}><span aria-hidden="true" className="material-icons" style={{ color: 'var(--color-sucesso)' }}>calendar_today</span></div>
          </div>
          <div className="dash-stat-card">
            <div className="dash-stat-info"><span className="dash-stat-label">Em Andamento</span><span className="dash-stat-value">{emAndamento}</span></div>
            <div className="dash-stat-icon" style={{ background: 'rgba(232,197,122,0.12)' }}><span aria-hidden="true" className="material-icons" style={{ color: 'var(--color-alerta)' }}>play_arrow</span></div>
          </div>
          <div className="dash-stat-card">
            <div className="dash-stat-info"><span className="dash-stat-label">Freq. Média</span><span className="dash-stat-value">{dashboard.frequenciaMedia}%</span></div>
            <div className="dash-stat-icon" style={{ background: 'rgba(236,163,29,0.12)' }}><span aria-hidden="true" className="material-icons" style={{ color: 'var(--color-primary)' }}>trending_up</span></div>
          </div>
        </div>

        {/* Gráfico Frequência Semanal */}
        <div className="dash-chart-card">
          <div className="dash-chart-header">
            <h2 className="dash-chart-title">Aulas na semana</h2>
            <span className="dash-chart-date">{mesAnoAtual()}</span>
          </div>
          <div className="dash-chart-bars">
            {frequenciaSemana.map((item, i) => (
              <button type="button" key={i} className="dash-bar-col" aria-label={`${item.fullName}: ${dashboard.weeklyFrequency[i].count || 0} aulas`} aria-pressed={i === selectedDay} onClick={() => setSelectedDay(i)}>
                <div className={`dash-bar ${i === selectedDay ? 'dash-bar--active' : ''}`} style={{ height: `${Math.max(item.value, 8)}px` }} />
                <span className="dash-bar-label">{item.day}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Aulas de Hoje */}
        <section className="dash-agenda" aria-labelledby="aulas-hoje-titulo">
        <div className="dash-section-header">
          <h2 className="dash-section-title" id="aulas-hoje-titulo">Aulas de Hoje</h2>
          <button className="dash-section-link" onClick={() => navigate('/aulas')}>Ver todas</button>
        </div>
        {todayClassesReal.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', textAlign: 'center', padding: 'var(--sp-xl)' }}>Nenhuma aula hoje</p>
        ) : (
          todayClassesReal.map((item) => (
            <button type="button" key={item.id} className="dash-class-card" onClick={() => navigate(`/aulas/${item.id}`)}>
              <div className="dash-class-icon" style={{ background: `color-mix(in srgb, ${statusColor(item.status)} 12%, transparent)` }}>
                <span aria-hidden="true" className="material-icons" style={{ color: statusColor(item.status) }}>access_time</span>
              </div>
              <div className="dash-class-info">
                <span className="dash-class-name">{item.title}</span>
                <span className="dash-class-meta">{item.teacher} • {item.time}</span>
              </div>
              <div className="dash-class-right">
                <span className="dash-class-students">{item.students}</span>
                <div className="dash-class-dot" style={{ background: statusColor(item.status) }} />
              </div>
            </button>
          ))
        )}
        </section>

        {/* Ações Rápidas */}
        <section className="dash-shortcuts" aria-labelledby="acoes-rapidas-titulo">
        <h2 className="dash-section-title" id="acoes-rapidas-titulo">Ações Rápidas</h2>
        <div className="dash-quick-actions">
          <button type="button" className="dash-quick-card" onClick={() => navigate('/frequencia')}>
            <div className="dash-quick-icon"><span aria-hidden="true" className="material-icons">analytics</span></div>
            <span className="dash-quick-label">Frequência</span>
          </button>
          <button type="button" className="dash-quick-card" onClick={() => navigate('/alunos')}>
            <div className="dash-quick-icon"><span aria-hidden="true" className="material-icons">groups</span></div>
            <span className="dash-quick-label">Alunos</span>
          </button>
          <button type="button" className="dash-quick-card" onClick={() => navigate('/aulas')}>
            <div className="dash-quick-icon"><span aria-hidden="true" className="material-icons">event_note</span></div>
            <span className="dash-quick-label">Aulas</span>
          </button>
        </div>
        </section>
      </div>
    </AppLayout>
  );
}
