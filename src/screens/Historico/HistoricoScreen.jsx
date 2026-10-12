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

  const filtrados = filtro === 'todos'
    ? registros
    : filtro === 'exclusoes'
    ? registros.filter((r) => r.acao === 'exclusao')
    : registros.filter((r) => r.entidade === filtro);

  return (
    <AppLayout titulo="Auditoria">
      <div className="hist-page">
        <section className="hist-panel" aria-labelledby="hist-heading">
          <header className="hist-panel-header">
            <div className="hist-panel-heading">
              <span className="hist-eyebrow">Histórico</span>
              <h2 id="hist-heading">Atividade recente</h2>
              <p>Criações, edições e exclusões de alunos e aulas.</p>
            </div>
            <div className="hist-filters" role="group" aria-label="Filtrar registros de auditoria">
              {[
                { chave: 'todos', rotulo: 'Todos' },
                { chave: 'aluno', rotulo: 'Alunos' },
                { chave: 'aula', rotulo: 'Aulas' },
                { chave: 'exclusoes', rotulo: 'Exclusões' },
              ].map(({ chave, rotulo }) => (
                <button
                  key={chave}
                  type="button"
                  className={`hist-filter ${filtro === chave ? 'hist-filter--active' : ''}`}
                  aria-pressed={filtro === chave}
                  onClick={() => setFiltro(chave)}
                >
                  {rotulo}
                </button>
              ))}
            </div>
          </header>

          <div className="hist-panel-body" aria-busy={estado === 'carregando'}>
            {estado === 'carregando' && <EstadoCarregando mensagem="Carregando auditoria..." />}
            {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />}
            {estado === 'vazio' && (
              <EstadoVazio titulo="Nenhum registro" subtitulo="Os registros de auditoria aparecerão aqui." icone="history" />
            )}
            {estado === 'sucesso' && filtrados.length === 0 && (
              <EstadoVazio
                titulo={
                  filtro === 'exclusoes'
                    ? 'Nenhuma exclusão registrada'
                    : `Nenhum registro de ${filtro === 'aluno' ? 'alunos' : 'aulas'}`
                }
                subtitulo={
                  filtro === 'exclusoes'
                    ? 'As exclusões de alunos e aulas aparecerão aqui.'
                    : 'Selecione Todos para ver as outras atividades.'
                }
                icone="history"
              />
            )}
            {estado === 'sucesso' && filtrados.length > 0 && (
              <ol className="hist-list" aria-label="Registros de auditoria">
                {filtrados.map((r, i) => (
                  <li key={i} className="hist-item">
                    <div className={`hist-icon hist-icon--${r.acao}`}>
                      <span aria-hidden="true" className="material-icons-outlined">
                        {r.acao === 'criacao'
                          ? 'add_circle_outline'
                          : r.acao === 'exclusao'
                          ? 'delete_outline'
                          : 'edit_note'}
                      </span>
                    </div>

                    <div className="hist-content">
                      <h3 className="hist-subject">{r.titulo}</h3>
                      {r.subtitulo && <p className="hist-subtitle">{r.subtitulo}</p>}
                      <div className="hist-meta">
                        <span className={`hist-action hist-action--${r.acao}`}>
                          {r.entidade === 'aluno' ? 'Aluno' : 'Aula'}{' '}
                          {r.acao === 'criacao'
                            ? (r.entidade === 'aluno' ? 'criado' : 'criada')
                            : r.acao === 'exclusao'
                            ? (r.entidade === 'aluno' ? 'excluído' : 'excluída')
                            : (r.entidade === 'aluno' ? 'atualizado' : 'atualizada')}
                        </span>
                        <span className="hist-user-name">
                          Por {r.acao === 'criacao' ? r.criadoPor : r.acao === 'exclusao' ? r.deletadoPor : r.atualizadoPor}
                        </span>
                      </div>
                    </div>

                    <span className="hist-date">
                      {formatarDataAuditoria(
                        r.acao === 'criacao'
                          ? r.dataCriacao
                          : r.acao === 'exclusao'
                          ? r.dataExclusao
                          : r.dataAtualizacao
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
