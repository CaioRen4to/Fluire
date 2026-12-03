import { createPortal } from 'react-dom';
import useOverlay from '../../hooks/useOverlay';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useAtualizacoes } from '../../hooks/useAtualizacoes';
import { temAcesso } from '../../services/authService';
import logoFluire from '../../assets/images/logo-icon.webp';
import './SideMenu.css';

const ITEMS = [
  { path: '/dashboard', icon: 'dashboard', label: 'Inicial' },
  { path: '/alunos', icon: 'people_outline', label: 'Alunos' },
  { path: '/aulas', icon: 'event_note', label: 'Aulas' },
  { path: '/historico', icon: 'history', label: 'Auditoria', perfis: ['admin', 'dev'] },
  { path: '/professores', icon: 'school', label: 'Professores', perfis: ['admin', 'dev'] },
  { path: '/financeiro', icon: 'account_balance_wallet', label: 'Financeiro', perfis: ['admin', 'dev'] },
  { path: '/cadastro', icon: 'person_add', label: 'Novo administrador', perfis: ['dev'] },
  { path: '/perfil', icon: 'person_outline', label: 'Perfil' },
];

export default function SideMenu({ open, onClose, permanente = false }) {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { versaoAtual, abrir, atualizacaoDisponivel, atualizando, atualizar } = useAtualizacoes();
  const itensVisiveis = ITEMS.filter((item) => temAcesso(usuario?.perfil, item.perfis));

  const ref = useOverlay(open && !permanente, onClose);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleNav = () => {
    if (!permanente && onClose) onClose();
  };

  if (!open && !permanente) return null;

  const content = (
    <>
      {!permanente && open && <div className="side-menu-overlay" onClick={onClose} />}
      <aside ref={ref} role={permanente ? undefined : "dialog"} aria-modal={permanente ? undefined : true} aria-label="Menu principal" tabIndex={-1} className={`side-menu ${permanente ? 'side-menu--permanente' : ''} ${open ? 'side-menu--open' : ''}`}>
        <div className="side-menu__header">
          <div className="side-menu__logo">
            <img src={logoFluire} alt="Fluire" className="side-menu__logo-img" />
          </div>
          <div className="side-menu__brand">
            <span className="side-menu__title">Fluire</span>
            <span className="side-menu__caption">Gestão do estúdio</span>
          </div>
          {!permanente && <button type="button" className="modal-fechar" aria-label="Fechar menu" onClick={onClose}><span aria-hidden="true" className="material-icons">close</span></button>}
        </div>
        <div className="side-menu__divider" />
        <nav className="side-menu__nav">
          {itensVisiveis.map((item) => {
            const active = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`side-menu__item ${active ? 'side-menu__item--active' : ''}`}
                onClick={handleNav}
              >
                <span aria-hidden="true" className="material-icons-outlined">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="side-menu__spacer" />
        <div className="side-menu__divider" />
        <div className="side-menu__versao">
          <button
            type="button"
            className="side-menu__versao-btn"
            aria-haspopup="dialog"
            onClick={() => { handleNav(); abrir(); }}
          >
            <span>v{versaoAtual} · Novidades</span>
            {atualizacaoDisponivel && <span className="side-menu__versao-ponto" aria-hidden="true" />}
          </button>
          {atualizacaoDisponivel && (
            <button type="button" className="side-menu__atualizar" onClick={atualizar} disabled={atualizando}>
              <span aria-hidden="true" className="material-icons-outlined">system_update</span>
              {atualizando ? 'Atualizando…' : 'Atualizar'}
            </button>
          )}
        </div>
        <button className="side-menu__item side-menu__logout" onClick={handleLogout}>
          <span aria-hidden="true" className="material-icons">logout</span>
          <span>Sair</span>
        </button>
      </aside>
    </>
  );
  return permanente ? content : createPortal(content, document.body);
}
