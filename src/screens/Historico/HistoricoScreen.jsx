import { useState, useCallback } from 'react';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import * as historicoService from '../../services/historicoService';
import './HistoricoScreen.css';

function formatarDataAuditoria(dataStr) {
  if (!dataStr) return '—';
  try {
    const data = new Date(dataStr);
    if (isNaN(data.getTime())) return dataStr;
    const dataFormatada = data.toLocaleDateString('pt-BR');
    const horaFormatada = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${dataFormatada} às ${horaFormatada}`;
  } catch {
    return dataStr;
  }
}

export default function HistoricoScreen() {
  const [registros, setRegistros] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [filtro, setFiltro] = useState('todos');

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const dataHistorico = await historicoService.listarAtividades();
      if (!isCurrent()) return;

      setRegistros(dataHistorico);
      setEstado(dataHistorico.length === 0 ? 'vazio' : 'sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const filtrados = filtro === 'todos' ? registros : registros.filter((r) => r.entidade === filtro);

  if (estado === 'carregando') return <AppLayout titulo="Auditoria"><EstadoCarregando mensagem="Carregando auditoria..." /></AppLayout>;
  if (estado === 'erro') return <AppLayout titulo="Auditoria"><EstadoErro mensagem={erro} onTentarNovamente={recarregar} /></AppLayout>;
  if (estado === 'vazio') return <AppLayout titulo="Auditoria"><EstadoVazio titulo="Nenhum registro" subtitulo="Os registros de auditoria aparecerão aqui" icone="history" /></AppLayout>;

  return (
    <AppLayout titulo="Auditoria">
      <div className="hist-filters">
        {['todos', 'aluno', 'aula'].map((f) => (
          <button key={f} className={`hist-filter ${filtro === f ? 'hist-filter--active' : ''}`} onClick={() => setFiltro(f)}>
            {f === 'todos' ? 'Todos' : f === 'aluno' ? 'Alunos' : 'Aulas'}
          </button>
        ))}
      </div>
      <div className="hist-list">
        {filtrados.map((r, i) => (
          <div key={i} className="hist-item fade-slide-up" style={{ animationDelay: `${(i % 15) * 30}ms` }}>

            <div className={`hist-icon ${r.acao === 'criacao' ? 'hist-icon--criacao' : 'hist-icon--atualizacao'}`}>
              <span aria-hidden="true" className="material-icons-outlined">
                {r.acao === 'criacao' ? 'add_circle_outline' : 'edit_note'}
              </span>
            </div>

            <div className="hist-content">
              <div className="hist-header">
                <span className="hist-title">
                  {r.entidade === 'aluno' ? 'Aluno' : 'Aula'} {r.acao === 'criacao' ? 'Criado(a)' : 'Atualizado(a)'}
                </span>
                <span className="hist-date">{formatarDataAuditoria(r.acao === 'criacao' ? r.dataCriacao : r.dataAtualizacao)}</span>
              </div>

              <div className="hist-body">
                <span className="hist-subject">{r.titulo} {r.subtitulo ? `- ${r.subtitulo}` : ''}</span>
              </div>

              <div className="hist-footer">
                <span aria-hidden="true" className="material-icons-outlined hist-user-icon">account_circle</span>
                <span className="hist-user-name">Por: {r.acao === 'criacao' ? r.criadoPor : r.atualizadoPor}</span>
              </div>
            </div>

          </div>
        ))}
      </div>
    </AppLayout>
  );
}
