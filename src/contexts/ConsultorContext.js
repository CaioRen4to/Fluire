import { createContext, useContext } from 'react';

export const ConsultorContext = createContext(null);

export function useConsultor() {
  return useContext(ConsultorContext);
}
