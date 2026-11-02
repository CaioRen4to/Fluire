import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useConsultor } from '../../contexts/ConsultorContext';
import ConsultorIcon from '../ConsultorIA/ConsultorIcon';
import ConsultorModal from '../ConsultorIA/ConsultorModal';
import BottomNav from '../BottomNav/BottomNav';
import SideMenu from '../SideMenu/SideMenu';
import './AppLayout.css';

const DESCRICOES = {
  dashboard: 'Visão geral do estúdio',
  alunos: 'Cadastros e acompanhamento',
  aulas: 'Agenda e organização de turmas',
  frequencia: 'Controle de presença',
  historico: 'Atividades e registros da equipe',
  professores: 'Equipe e distribuição de aulas',
  financeiro: 'Receitas, despesas e mensalidades',
  perfil: 'Sua conta de trabalho',
};

export default function AppLayout({
  titulo,
  subtitulo,
  children,
  mostrarBottomNav = true,
  acaoFlutuante,
  headerAcoes,
  compactHeader = false,
  className = '',
  onVoltar,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [consultorOpen, setConsultorOpen] = useState(false);
  const { pathname } = useLocation();
  const descricaoPadrao = DESCRICOES[pathname.split('/')[1]];
  const descricao = subtitulo === false ? null : (subtitulo ?? descricaoPadrao);
  const { rascunho, setRascunho } = useConsultor();
  const mostrarConsultor = pathname !== '/frequencia' && !pathname.startsWith('/frequencia/');
  const temFlutuante = acaoFlutuante || mostrarConsultor;
  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 900);

  useEffect(() => {
    const handler = () => {
      setIsDesktop(window.innerWidth >= 900);
      if (window.innerWidth >= 900) setMenuOpen(false);
    };
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  return (
    <div className={`app-layout ${isDesktop ? 'app-layout--desktop' : ''} ${temFlutuante ? 'app-layout--with-fab' : ''} ${acaoFlutuante && mostrarConsultor ? 'app-layout--two-fabs' : ''} ${!mostrarBottomNav ? 'app-layout--without-nav' : ''} ${className}`}>
      {/* Sidebar permanente no desktop */}
      {isDesktop && mostrarBottomNav && (
        <SideMenu permanente open />
      )}

      {/* Sidebar drawer no mobile */}
      {!isDesktop && mostrarBottomNav && (
        <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
      )}

      <div className="app-layout__main">
        {/* Header */}
        <header className={`app-layout__header ${compactHeader ? 'app-layout__header--compact' : ''}`}>
          {onVoltar ? (
            <button type="button" aria-label="Voltar" className="app-layout__menu-btn app-layout__back-btn" onClick={onVoltar}>
              <span aria-hidden="true" className="material-icons">arrow_back</span>
            </button>
          ) : (
            !isDesktop && mostrarBottomNav && (
              <button type="button" aria-label="Abrir menu" aria-expanded={menuOpen} className="app-layout__menu-btn" onClick={() => setMenuOpen(true)}>
                <span aria-hidden="true" className="material-icons">menu</span>
              </button>
            )
          )}
          <div className="app-layout__heading">
            <h1 className="app-layout__title">{titulo}</h1>
            {descricao && <p className="app-layout__subtitle">{descricao}</p>}
          </div>
          {headerAcoes ? (
            <div className="app-layout__header-acoes">{headerAcoes}</div>
          ) : (
            <div className="app-layout__header-spacer" />
          )}
        </header>

        {/* Content */}
        <main className="app-layout__content">
          {children}
        </main>

        {/* FAB */}
        {temFlutuante && (
          <div className="app-layout__fab">
            {acaoFlutuante}
            {mostrarConsultor && (
              <button type="button" className="consultor-fab" aria-label="Abrir consultor de Pilates" aria-haspopup="dialog" aria-expanded={consultorOpen} onClick={() => setConsultorOpen(true)}>
                <ConsultorIcon nome="auto_awesome" />
                <span className="consultor-fab__texto">Consultor IA</span>
                <span className="consultor-fab__selo" aria-hidden="true">IA</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Nav mobile */}
      {mostrarBottomNav && <BottomNav />}
      {mostrarConsultor && <ConsultorModal aberto={consultorOpen} onFechar={() => setConsultorOpen(false)} rascunho={rascunho} onRascunhoChange={setRascunho} />}
    </div>
  );
}
