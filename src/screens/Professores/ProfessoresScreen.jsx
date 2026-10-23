import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import * as usuariosService from '../../services/usuariosService';
import * as aulasService from '../../services/aulasService';
import { hojeISO, inicial } from '../../utils';
import { aulaNaData, formatarDataAula } from '../../utils/dataAula.js';
import './ProfessoresScreen.css';

const normalizarBusca = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function ProfessoresScreen() {
  const [professores, setProfessores] = useState([]);
  const [aulas, setAulas] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [busca, setBusca] = useState('');
  const navigate = useNavigate();

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [profs, aulasData] = await Promise.all([usuariosService.listar(), aulasService.listar()]);
      if (!isCurrent()) return;
      setProfessores(profs);
      setAulas(aulasData);
      setErro(null);
      setEstado(profs.length === 0 ? 'vazio' : 'sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const termoBusca = normalizarBusca(busca.trim());
  const professoresFiltrados = professores.filter((prof) => (
    normalizarBusca(`${prof.nome} ${prof.email}`).includes(termoBusca)
  ));
  const hoje = hojeISO();

  return (
    <AppLayout titulo="Professores">
      <div className="professores-page page-enter">
        <section className="professores-painel" aria-labelledby="professores-titulo">
          <header className="professores-cabecalho">
            <div className="professores-apresentacao">
              <span className="professores-sobretitulo">Equipe</span>
              <h2 id="professores-titulo">Professores do estúdio</h2>
              <p>Contato e aulas de cada professor, em um só lugar.</p>
            </div>
            <span className="professores-cabecalho-icone material-icons-outlined" aria-hidden="true">school</span>
          </header>

          {estado === 'sucesso' && (
            <div className="professores-controles">
              <label className="professores-busca">
                <span className="material-icons-outlined" aria-hidden="true">search</span>
                <span className="professores-sr-only">Buscar professor por nome ou e-mail</span>
                <input
                  type="search"
                  placeholder="Buscar nome ou e-mail"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                />
              </label>
              <p className="professores-total" role="status">
                {termoBusca ? `${professoresFiltrados.length} de ${professores.length}` : professores.length}
                {' '}{professores.length === 1 ? 'professor' : 'professores'}
              </p>
            </div>
          )}

          {estado === 'carregando' && <EstadoCarregando mensagem="Carregando professores..." />}
          {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />}
          {estado === 'vazio' && (
            <EstadoVazio titulo="Nenhum professor por aqui" subtitulo="Os professores cadastrados aparecerão nesta lista." icone="school" />
          )}
          {estado === 'sucesso' && professoresFiltrados.length === 0 && (
            <EstadoVazio titulo="Nenhum professor encontrado" subtitulo="Tente outro nome ou e-mail." icone="search" />
          )}

          {estado === 'sucesso' && professoresFiltrados.length > 0 && (
            <ul className="profs-list">
              {professoresFiltrados.map((prof, i) => {
                const profId = String(prof.id);
                const aulasProfessor = aulas.filter((aula) => String(aula.usuarioId) === profId);
                const aulasHoje = aulasProfessor.filter((aula) => aulaNaData(aula, hoje));
                const isExpanded = expanded === profId;
                const agendaId = `prof-agenda-${i}`;
                const botaoId = `prof-botao-${i}`;

                return (
                  <li key={prof.id} className={`prof-card${isExpanded ? ' prof-card--expanded' : ''}`}>
                    <button
                      id={botaoId}
                      type="button"
                      className="prof-top"
                      aria-expanded={isExpanded}
                      aria-controls={agendaId}
                      aria-label={`${isExpanded ? 'Ocultar' : 'Ver'} aulas de ${prof.nome}`}
                      onClick={() => setExpanded(isExpanded ? null : profId)}
                    >
                      <span className="prof-avatar" aria-hidden="true">{inicial(prof.nome)}</span>
                      <span className="prof-info">
                        <span className="prof-nome">{prof.nome}</span>
                        <span className="prof-email">{prof.email || 'E-mail não informado'}</span>
                      </span>
                      <span className="prof-stats">
                        <span className="prof-count">{aulasProfessor.length} {aulasProfessor.length === 1 ? 'aula' : 'aulas'}</span>
                        {aulasHoje.length > 0 && <span className="prof-hoje">{aulasHoje.length} hoje</span>}
                      </span>
                      <span className="prof-expandir material-icons-outlined" aria-hidden="true">expand_more</span>
                    </button>

                    <div id={agendaId} className="prof-aulas" hidden={!isExpanded} aria-labelledby={botaoId}>
                      <div className="prof-agenda-titulo">
                        <span className="material-icons-outlined" aria-hidden="true">event_note</span>
                        <h3>Aulas atribuídas</h3>
                      </div>
                      {aulasProfessor.length === 0 ? (
                        <p className="prof-sem-aulas">Este professor ainda não tem aulas atribuídas.</p>
                      ) : (
                        <ul className="prof-agenda-lista">
                          {aulasProfessor.map((aula) => (
                            <li key={aula.id}>
                              <button type="button" className="prof-aula-item" onClick={() => navigate(`/aulas/${aula.id}`)}>
                                <span className="prof-aula-icone material-icons-outlined" aria-hidden="true">event</span>
                                <span className="prof-aula-info">
                                  <span className="prof-aula-nome">{aula.nome}</span>
                                  <span className="prof-aula-dia">{aula.frequencia || formatarDataAula(aula)}{aula.horarioInicio ? ` · ${aula.horarioInicio}` : ''}</span>
                                </span>
                                <span className="prof-aula-seta material-icons-outlined" aria-hidden="true">chevron_right</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
