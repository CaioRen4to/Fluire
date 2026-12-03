import { useContext } from 'react';
import { AtualizacoesContext } from '../contexts/AtualizacoesState';

export function useAtualizacoes() {
  const context = useContext(AtualizacoesContext);
  if (!context) {
    throw new Error('useAtualizacoes deve ser usado dentro de um AtualizacoesProvider');
  }
  return context;
}
