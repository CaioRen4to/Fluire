import { useEffect } from 'react';

// Adia o início até depois da montagem. A limpeza do StrictMode cancela
// a primeira execução e respostas de telas desmontadas são descartadas.
export default function useInitialLoad(load) {
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) return load(() => active);
    });
    return () => { active = false; };
  }, [load]);
}
