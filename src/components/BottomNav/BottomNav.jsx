import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { temAcesso } from '../../services/authService';
import './BottomNav.css';

const ITEMS = [
  { path: '/dashboard', icon: 'dashboard', iconActive: 'dashboard', label: 'Inicial' },
  { path: '/aulas', icon: 'event_note', iconActive: 'event_note', label: 'Aulas' },
  { path: '/alunos', icon: 'people_outline', iconActive: 'people', label: 'Alunos' },
  { path: '/historico', icon: 'history', iconActive: 'history', label: 'Auditoria', perfis: ['admin', 'dev'] },
  { path: '/financeiro', icon: 'account_balance_wallet', iconActive: 'account_balance_wallet', label: 'Financeiro', perfis: ['admin', 'dev'] },
];

let ultimoIndiceAtivo = null;

export default function BottomNav() {
  const { usuario } = useAuth();
  const location = useLocation();
  const itensVisiveis = ITEMS.filter((item) => temAcesso(usuario?.perfil, item.perfis));
  const activeIndex = itensVisiveis.findIndex(
    (item) => location.pathname === item.path || location.pathname.startsWith(`${item.path}/`),
  );
  const [transicao] = useState(() => {
    // O menu encolhe conforme o perfil: um índice guardado fora dos itens atuais é descartado.
    const indiceAnterior = ultimoIndiceAtivo !== null && ultimoIndiceAtivo < itensVisiveis.length
      ? ultimoIndiceAtivo
      : activeIndex;
    return {
      indiceAnterior,
      animar: indiceAnterior >= 0 && activeIndex >= 0 && indiceAnterior !== activeIndex,
    };
  });

  useEffect(() => {
    ultimoIndiceAtivo = activeIndex >= 0 ? activeIndex : null;
  }, [activeIndex]);

  const navStyle = {
    '--bottom-nav-columns': itensVisiveis.length,
    ...(activeIndex >= 0
      ? {
          '--bottom-nav-indicator-from': `${transicao.indiceAnterior * 100}%`,
          '--bottom-nav-indicator-to': `${activeIndex * 100}%`,
        }
      : {}),
  };

  return (
    <nav
      className={`bottom-nav ${transicao.animar ? 'bottom-nav--transitioning' : ''}`}
      aria-label="Navegação principal"
      style={navStyle}
    >
      {activeIndex >= 0 && <span className="bottom-nav__active-indicator" aria-hidden="true" />}
      {itensVisiveis.map((item, index) => {
        const active = index === activeIndex;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            className={`bottom-nav__item ${active ? 'bottom-nav__item--active' : ''}`}
          >
            <span className="bottom-nav__icon" aria-hidden="true">
              <span className="material-icons">{active ? item.iconActive : item.icon}</span>
            </span>
            <span className="bottom-nav__label">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
