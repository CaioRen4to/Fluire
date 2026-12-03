import { AuthProvider } from './contexts/AuthContext';
import AtualizacoesProvider from './contexts/AtualizacoesContext';
import RootNavigator from './navigation/RootNavigator';
import './App.css';

export default function App() {
  return (
    <AuthProvider>
      <AtualizacoesProvider>
        <RootNavigator />
      </AtualizacoesProvider>
    </AuthProvider>
  );
}
