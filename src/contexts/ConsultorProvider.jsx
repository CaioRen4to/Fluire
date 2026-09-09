import { useState } from 'react';
import { ConsultorContext } from './ConsultorContext';

export default function ConsultorProvider({ children }) {
  // Rascunho somente em memória: acompanha a navegação e termina com a sessão.
  const [rascunho, setRascunho] = useState('');

  return (
    <ConsultorContext.Provider value={{ rascunho, setRascunho }}>
      {children}
    </ConsultorContext.Provider>
  );
}
