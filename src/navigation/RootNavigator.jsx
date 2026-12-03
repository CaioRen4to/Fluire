import { BrowserRouter, Routes, Route, Navigate, useLocation, matchPath } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { mensagemAcessoNegado, temAcesso } from '../services/authService';
import Loading from '../components/Loading/Loading';
import TransicaoDeTelas from '../components/TransicaoDeTelas/TransicaoDeTelas';
import { authRoutes } from './AuthNavigator';
import { appRoutes } from './AppNavigator';
import ConsultorProvider from '../contexts/ConsultorProvider';
import CarregandoTela from '../components/CarregandoTela/CarregandoTela';
import telaSobDemanda from './telaSobDemanda';

const ReagendamentoAlunoScreen = telaSobDemanda(() => import('../screens/ReagendamentoAluno/ReagendamentoAlunoScreen'));

// Baixa a tela de destino de um link antes da transição.
function precarregarRota(destino) {
  const caminho = destino.split(/[?#]/)[0];
  return appRoutes.find(({ path }) => matchPath(path, caminho))?.Screen.precarregar();
}

export function ProtectedRoute({ children, perfis }) {
  const { autenticado, loading, usuario } = useAuth();

  if (loading) {
    return <Loading visivel texto="Carregando..." />;
  }

  if (!autenticado) {
    return <Navigate to="/login" replace />;
  }

  if (!temAcesso(usuario?.perfil, perfis)) {
    return <Navigate to="/dashboard" replace state={{ acessoNegado: mensagemAcessoNegado(usuario?.perfil) }} />;
  }

  return children;
}

export function PublicRoute({ children }) {
  const { loading } = useAuth();

  if (loading) return null;

  return children;
}

function RouteScreen({ Screen }) {
  const location = useLocation();
  return (
    <CarregandoTela key={location.pathname}>
      <Screen />
    </CarregandoTela>
  );
}

export default function RootNavigator() {
  const { usuario } = useAuth();
  return (
    /* Navegação síncrona: a View Transition precisa da tela nova já no DOM. */
    <BrowserRouter useTransitions={false}>
      <TransicaoDeTelas precarregar={precarregarRota} />
      <ConsultorProvider key={usuario?.id ?? 'visitante'} usuarioId={usuario?.id ?? 'visitante'}>
        <Routes>
          <Route path="/reagendar" element={<RouteScreen Screen={ReagendamentoAlunoScreen} />} />
          <Route path="/reagendar/:token" element={<RouteScreen Screen={ReagendamentoAlunoScreen} />} />
          <Route path="/r/:token" element={<RouteScreen Screen={ReagendamentoAlunoScreen} />} />

          {authRoutes.map(({ path, Screen }) => (
            <Route
              key={path}
              path={path}
              element={<PublicRoute><Screen /></PublicRoute>}
            />
          ))}

          {appRoutes.map(({ path, Screen, perfis }) => (
            <Route
              key={path}
              path={path}
              element={<ProtectedRoute perfis={perfis}><RouteScreen Screen={Screen} /></ProtectedRoute>}
            />
          ))}

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </ConsultorProvider>
    </BrowserRouter>
  );
}
