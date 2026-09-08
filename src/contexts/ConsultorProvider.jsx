import { useEffect, useRef, useState } from 'react';
import { ConsultorContext } from './ConsultorContext';

export default function ConsultorProvider({ children }) {
  // Rascunho somente em memória: acompanha a navegação e termina com a sessão.
  const [rascunho, setRascunho] = useState('');
  const [mensagens, setMensagens] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const timerRef = useRef(null);
  const idRef = useRef(0);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const enviarMensagem = (texto) => {
    if (!texto.trim() || timerRef.current !== null) return;
    const pergunta = texto.trim();
    const perguntaId = ++idRef.current;
    setMensagens(prev => [...prev, { id: perguntaId, autor: 'usuario', texto: pergunta }]);
    setRascunho('');
    setEnviando(true);
    // Apenas um exemplo local. A integração real substituirá este manipulador.
    timerRef.current = setTimeout(() => {
      const respostaId = ++idRef.current;
      setMensagens(prev => [...prev, { id: respostaId, autor: 'consultor', texto: respostaDemonstrativa(pergunta) }]);
      setEnviando(false);
      timerRef.current = null;
    }, 650);
  };

  const reiniciar = () => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    setMensagens([]);
    setRascunho('');
    setEnviando(false);
  };

  return (
    <ConsultorContext.Provider value={{ rascunho, setRascunho, mensagens, enviando, enviarMensagem, reiniciar }}>
      {children}
    </ConsultorContext.Provider>
  );
}

function respostaDemonstrativa(texto) {
  const pergunta = texto.toLocaleLowerCase('pt-BR');
  if (/respira/.test(pergunta)) return 'Vamos explorar esse tema juntos. O que você gostaria de entender sobre a respiração durante a prática?';
  if (/rotina|organizar|semana/.test(pergunta)) return 'Vamos começar pela sua rotina: em quais dias você gostaria de reservar um momento para o Pilates?';
  if (/movimento|princípio/.test(pergunta)) return 'Qual movimento desperta a sua curiosidade? Conte o nome e o que você gostaria de entender sobre ele.';
  if (/começar|conhecer|inician/.test(pergunta)) return 'Podemos começar pelos seus objetivos. Você está conhecendo o Pilates agora ou já tem experiência com a prática?';
  return 'Obrigada por compartilhar! Este é um exemplo de como nossa conversa poderá acontecer. Você gostaria de explorar sua rotina, os movimentos ou a respiração no Pilates?';
}
