import { useCallback, useEffect, useRef, useState } from 'react';
import { ConsultorContext } from './ConsultorContext';
import { enviarMensagemConsultor, confirmarAlunosConsultor, transcreverAudioConsultor } from '../services/consultorService';
import { extrairErro } from '../services/api';
import {
  LIMITE_AUDIO_BYTES,
  LIMITE_MENSAGEM,
  LIMITE_SILENCIO_AUDIO_MS,
  TEMPO_INATIVIDADE_SESSAO_MS,
  deveFinalizarPorSilencio,
  escolherRotaAudio,
  filtrarSessoes24h,
  gerarTituloSessao,
  normalizarAlunos,
  prepararHistorico,
  validarAlunos,
  validarFoto,
  validarProposta,
} from '../utils/consultor';

const novaMensagem = (autor, texto, relatorio = null) => ({
  id: crypto.randomUUID(),
  autor,
  texto,
  ...(relatorio ? { relatorio } : {}),
});

function lerSessoesStorage(chave) {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const bruto = window.localStorage.getItem(chave);
    if (!bruto) return [];
    return filtrarSessoes24h(JSON.parse(bruto));
  } catch {
    return [];
  }
}

function salvarSessoesStorage(chave, sessoes) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const filtradas = filtrarSessoes24h(sessoes);
    window.localStorage.setItem(chave, JSON.stringify(filtradas));
  } catch {
    /* ignore quota errors */
  }
}

export default function ConsultorProvider({ children, usuarioId = 'visitante' }) {
  const chaveStorage = `fluire:fluiria-sessoes:${usuarioId}`;
  const [sessaoId, setSessaoId] = useState(() => crypto.randomUUID());
  const [sessoesRecentes, setSessoesRecentes] = useState(() => lerSessoesStorage(chaveStorage));
  const [rascunho, setRascunhoState] = useState('');
  const [mensagens, setMensagens] = useState([]);
  const [imagem, setImagem] = useState(null);
  const [proposta, setProposta] = useState(null);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [lendoImagem, setLendoImagem] = useState(false);
  const [confirmacaoPendente, setConfirmacaoPendente] = useState(false);
  const [gravandoAudio, setGravandoAudio] = useState(false);
  const [transcrevendoAudio, setTranscrevendoAudio] = useState(false);
  const [segundosAudio, setSegundosAudio] = useState(0);
  const operacao = useRef(null);
  const leitura = useRef(null);
  const tentativaConfirmacao = useRef(null);
  const reconhecimentoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamAudioRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserAudioRef = useRef(null);
  const chunksAudioRef = useRef([]);
  const timerAudioRef = useRef(null);
  const inicioAudioRef = useRef(0);
  const ultimoSomAudioRef = useRef(0);
  const rascunhoBaseAudioRef = useRef('');
  const transcricaoNativaRef = useRef('');
  const ultimaInteracaoRef = useRef(Date.now());
  const montado = useRef(true);

  const registrarInteracao = useCallback(() => {
    ultimaInteracaoRef.current = Date.now();
  }, []);

  const setRascunho = useCallback((valor) => {
    ultimaInteracaoRef.current = Date.now();
    setRascunhoState(valor);
  }, []);

  function limparRecursosAudio() {
    if (timerAudioRef.current) {
      clearInterval(timerAudioRef.current);
      timerAudioRef.current = null;
    }
    try { reconhecimentoRef.current?.stop(); } catch { /* ignore */ }
    reconhecimentoRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    mediaRecorderRef.current = null;
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    analyserAudioRef.current = null;
    if (streamAudioRef.current) {
      streamAudioRef.current.getTracks().forEach(t => t.stop());
      streamAudioRef.current = null;
    }
  }

  function pararGravacaoAudio() {
    setGravandoAudio(false);
    if (timerAudioRef.current) {
      clearInterval(timerAudioRef.current);
      timerAudioRef.current = null;
    }
    try { reconhecimentoRef.current?.stop(); } catch { /* ignore */ }
    reconhecimentoRef.current = null;
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch { /* ignore */ }
      audioContextRef.current = null;
    }
    analyserAudioRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch { /* ignore */ }
    } else {
      limparRecursosAudio();
    }
  }

  // Persiste a sessão ativa no histórico de 24 horas sempre que houver mensagens ou proposta
  useEffect(() => {
    if (mensagens.length === 0 && !proposta) return;
    const agora = Date.now();
    setSessoesRecentes(anteriores => {
      const registro = {
        id: sessaoId,
        titulo: gerarTituloSessao(mensagens, proposta),
        atualizadoEm: agora,
        mensagens,
        proposta,
      };
      const semAtual = anteriores.filter(item => item.id !== sessaoId);
      const atualizadas = filtrarSessoes24h([registro, ...semAtual], agora);
      salvarSessoesStorage(chaveStorage, atualizadas);
      return atualizadas;
    });
  }, [mensagens, proposta, sessaoId, chaveStorage]);

  const novaSessao = useCallback(() => {
    operacao.current?.abort();
    operacao.current = null;
    leitura.current?.abort();
    leitura.current = null;
    tentativaConfirmacao.current = null;
    limparRecursosAudio();
    ultimaInteracaoRef.current = Date.now();
    setEnviando(false);
    setConfirmando(false);
    setLendoImagem(false);
    setConfirmacaoPendente(false);
    setGravandoAudio(false);
    setTranscrevendoAudio(false);
    setSegundosAudio(0);
    setErro('');
    setImagem(null);
    setRascunhoState('');
    setProposta(null);
    setMensagens([]);
    setSessaoId(crypto.randomUUID());
    setSessoesRecentes(atuais => {
      const filtradas = filtrarSessoes24h(atuais);
      salvarSessoesStorage(chaveStorage, filtradas);
      return filtradas;
    });
  }, [chaveStorage]);

  const carregarSessao = useCallback((idSessao) => {
    const filtradas = filtrarSessoes24h(lerSessoesStorage(chaveStorage));
    const alvo = filtradas.find(item => item.id === idSessao);
    if (!alvo) return;
    operacao.current?.abort();
    operacao.current = null;
    leitura.current?.abort();
    leitura.current = null;
    tentativaConfirmacao.current = null;
    limparRecursosAudio();
    ultimaInteracaoRef.current = Date.now();
    setEnviando(false);
    setConfirmando(false);
    setLendoImagem(false);
    setConfirmacaoPendente(false);
    setGravandoAudio(false);
    setTranscrevendoAudio(false);
    setSegundosAudio(0);
    setErro('');
    setImagem(null);
    setRascunhoState('');
    setSessaoId(alvo.id);
    setMensagens(Array.isArray(alvo.mensagens) ? alvo.mensagens : []);
    setProposta(alvo.proposta || null);
    setSessoesRecentes(filtradas);
  }, [chaveStorage]);

  // Timer de 1 minuto de inatividade: gera nova sessão mantendo histórico de 24h salvo
  useEffect(() => {
    const intervalo = setInterval(() => {
      if (!montado.current) return;
      const temConteudoAtivo = mensagens.length > 0 || Boolean(proposta) || Boolean(erro);
      const emExecucao = Boolean(operacao.current) || Boolean(leitura.current) || gravandoAudio || transcrevendoAudio;
      if (!temConteudoAtivo || emExecucao) return;
      if ((Date.now() - ultimaInteracaoRef.current) >= TEMPO_INATIVIDADE_SESSAO_MS) {
        novaSessao();
      }
    }, 5000);
    return () => clearInterval(intervalo);
  }, [mensagens.length, proposta, erro, gravandoAudio, transcrevendoAudio, novaSessao]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      operacao.current?.abort();
      leitura.current?.abort();
      limparRecursosAudio();
    };
  }, []);

  function selecionarImagem(arquivo) {
    if (operacao.current || proposta) return;
    registrarInteracao();
    leitura.current?.abort();
    leitura.current = null;
    setLendoImagem(false);
    setImagem(null);
    setErro('');
    if (!arquivo) return;
    const erroFoto = validarFoto(arquivo);
    if (erroFoto) { setErro(erroFoto); return; }
    const leitor = new FileReader();
    leitura.current = leitor;
    setLendoImagem(true);
    const terminar = () => {
      if (!montado.current || leitura.current !== leitor) return false;
      leitura.current = null;
      setLendoImagem(false);
      return true;
    };
    leitor.onload = () => {
      if (!terminar()) return;
      if (typeof leitor.result !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(leitor.result)) {
        setErro('Não foi possível ler essa foto. Escolha outro arquivo.');
        return;
      }
      setImagem({ nome: arquivo.name, dados: leitor.result });
    };
    leitor.onerror = () => { if (terminar()) setErro('Não foi possível ler a foto. Tente novamente.'); };
    leitor.onabort = terminar;
    leitor.readAsDataURL(arquivo);
  }

  async function enviar(texto) {
    if (operacao.current || leitura.current || proposta) return;
    registrarInteracao();
    const mensagem = texto.trim();
    if (!mensagem && !imagem) return;
    if (mensagem.length > LIMITE_MENSAGEM) { setErro('A mensagem deve ter até 6.000 caracteres.'); return; }
    const controlador = new AbortController();
    operacao.current = controlador;
    setEnviando(true);
    setErro('');
    const foto = imagem;
    try {
      const resposta = await enviarMensagemConsultor({
        mensagem, historico: prepararHistorico(mensagens), ...(foto ? { imagem: foto.dados } : {}),
      }, controlador.signal);
      if (!montado.current || controlador.signal.aborted) return;
      if (typeof resposta?.mensagem !== 'string' || (resposta.proposta && !validarProposta(resposta.proposta))) {
        throw new Error('A FluirIA retornou uma resposta inválida. Tente novamente.');
      }
      registrarInteracao();
      setMensagens(anteriores => [...anteriores,
        novaMensagem('usuario', mensagem + (foto ? `${mensagem ? '\n' : ''}[Foto enviada]` : '')),
        novaMensagem('consultor', resposta.mensagem),
      ]);
      setProposta(resposta.proposta ? {
        ...resposta.proposta,
        alunos: normalizarAlunos(resposta.proposta.alunos || []),
        tipo_acao: resposta.proposta.tipo_acao || 'cadastrar_alunos',
        explicacao: resposta.proposta.explicacao || '',
        dados: resposta.proposta.dados || {}
      } : null);
      setRascunhoState('');
      setImagem(null);
    } catch (error) {
      if (montado.current && !controlador.signal.aborted) setErro(extrairErro(error, 'Não foi possível conversar com a FluirIA.'));
    } finally {
      if (operacao.current === controlador) operacao.current = null;
      if (montado.current) setEnviando(false);
    }
  }

  function editarAluno(indice, campo, valor) {
    if (operacao.current || !['nome', 'email', 'telefone'].includes(campo)) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(atual => atual && ({ ...atual, alunos: atual.alunos.map((aluno, i) => i === indice ? { ...aluno, [campo]: valor } : aluno) }));
    setErro('');
  }

  function removerAluno(indice) {
    if (operacao.current) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(atual => atual && ({ ...atual, alunos: atual.alunos.filter((_, i) => i !== indice) }));
    setErro('');
  }

  function cancelarProposta() {
    if (operacao.current) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(null);
    setErro('');
    setMensagens(anteriores => [...anteriores, novaMensagem('consultor', 'Revisão cancelada. Nenhuma ação foi realizada no sistema.')]);
  }

  async function confirmar() {
    if (operacao.current || !proposta) return;
    registrarInteracao();
    const tipo = proposta.tipo_acao || 'cadastrar_alunos';
    let dados;
    if (tipo === 'cadastrar_alunos') {
      const alunos = normalizarAlunos(proposta.alunos || []);
      const erroAlunos = validarAlunos(alunos);
      if (erroAlunos) { setErro(erroAlunos); return; }
      dados = tentativaConfirmacao.current || { proposta_id: proposta.id, confirmar: true, alunos };
    } else {
      dados = tentativaConfirmacao.current || { proposta_id: proposta.id, confirmar: true, dados: proposta.dados };
    }
    tentativaConfirmacao.current = dados;
    const controlador = new AbortController();
    operacao.current = controlador;
    setConfirmando(true);
    setConfirmacaoPendente(true);
    setErro('');
    try {
      const resultado = await confirmarAlunosConsultor(dados, controlador.signal);
      if (!montado.current || controlador.signal.aborted) return;
      registrarInteracao();
      tentativaConfirmacao.current = null;
      setConfirmacaoPendente(false);
      setProposta(null);
      const mensagemRetorno = resultado.mensagem || 'Ação concluída com sucesso no estúdio.';
      setMensagens(anteriores => [...anteriores, novaMensagem('consultor', mensagemRetorno, resultado.relatorio || null)]);
      window.dispatchEvent(new CustomEvent('fluire:alunos-atualizados', { detail: resultado }));
      window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas', { detail: resultado }));
      window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado', { detail: resultado }));
    } catch (error) {
      if (!montado.current || controlador.signal.aborted) return;
      const status = error.response?.status;
      if (status >= 400 && status < 500) {
        tentativaConfirmacao.current = null;
        setConfirmacaoPendente(false);
      }
      setErro(extrairErro(error, 'Não foi possível confirmar a ação.'));
    } finally {
      if (operacao.current === controlador) operacao.current = null;
      if (montado.current) setConfirmando(false);
    }
  }

  async function alternarGravacaoAudio() {
    if (operacao.current || leitura.current || proposta || transcrevendoAudio) return;
    registrarInteracao();

    if (gravandoAudio) {
      pararGravacaoAudio();
      return;
    }

    setErro('');
    rascunhoBaseAudioRef.current = rascunho.trim();
    transcricaoNativaRef.current = '';
    chunksAudioRef.current = [];
    const agoraInicio = Date.now();
    inicioAudioRef.current = agoraInicio;
    ultimoSomAudioRef.current = agoraInicio;
    setSegundosAudio(0);

    const SpeechRecognition = typeof window !== 'undefined'
      ? (window.SpeechRecognition || window.webkitSpeechRecognition)
      : null;
    const suportaWebSpeech = Boolean(SpeechRecognition);
    const suportaMediaRecorder = typeof navigator !== 'undefined'
      && Boolean(navigator.mediaDevices?.getUserMedia)
      && typeof window !== 'undefined'
      && typeof window.MediaRecorder !== 'undefined';

    if (!suportaWebSpeech && !suportaMediaRecorder) {
      setErro('Seu navegador não possui suporte para captura de áudio.');
      return;
    }

    if (suportaMediaRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!montado.current) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamAudioRef.current = stream;

        // Analisador de volume em tempo real para detectar silêncio > 5 segundos
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const fonte = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            fonte.connect(analyser);
            audioContextRef.current = ctx;
            analyserAudioRef.current = analyser;
          }
        } catch {
          /* ignore if AudioContext unavailable */
        }

        const mimePreferido = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
          .find(tipo => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(tipo)) || '';
        const recorder = mimePreferido ? new MediaRecorder(stream, { mimeType: mimePreferido }) : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (evento) => {
          if (evento.data && evento.data.size > 0) chunksAudioRef.current.push(evento.data);
        };

        recorder.onstop = async () => {
          const duracaoSegundos = Math.max(1, Math.round((Date.now() - inicioAudioRef.current) / 1000));
          const blob = new Blob(chunksAudioRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (audioContextRef.current) {
            try { audioContextRef.current.close(); } catch { /* ignore */ }
            audioContextRef.current = null;
          }
          analyserAudioRef.current = null;
          if (streamAudioRef.current) {
            streamAudioRef.current.getTracks().forEach(t => t.stop());
            streamAudioRef.current = null;
          }
          const textoNativo = transcricaoNativaRef.current.trim();
          const rota = escolherRotaAudio({
            duracaoSegundos,
            suportaWebSpeech,
            transcricaoNativa: textoNativo,
          });

          if (rota === 'web_speech' || blob.size === 0) {
            if (!textoNativo && !rascunhoBaseAudioRef.current && montado.current) {
              setErro('Não foi possível ouvir sua fala. Tente falar mais próximo ao microfone.');
            }
            return;
          }

          if (blob.size > LIMITE_AUDIO_BYTES) {
            if (montado.current) setErro('O áudio gravado excedeu o limite de 5 MB. Grave um áudio mais curto.');
            return;
          }

          if (montado.current) setTranscrevendoAudio(true);
          try {
            const dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error('Falha ao ler áudio'));
              reader.readAsDataURL(blob);
            });
            const resposta = await transcreverAudioConsultor({ audio: dataUrl });
            if (!montado.current) return;
            const textoWhisper = String(resposta?.texto || '').trim();
            if (textoWhisper) {
              const prefixo = rascunhoBaseAudioRef.current ? `${rascunhoBaseAudioRef.current} ` : '';
              setRascunho((prefixo + textoWhisper).slice(0, LIMITE_MENSAGEM));
            }
          } catch (error) {
            if (!montado.current) return;
            if (!textoNativo) {
              setErro(extrairErro(error, 'Não foi possível transcrever o áudio.'));
            }
          } finally {
            if (montado.current) setTranscrevendoAudio(false);
          }
        };

        recorder.start(250);
      } catch {
        if (!suportaWebSpeech) {
          setErro('Permita o acesso ao microfone no navegador para falar com a FluirIA.');
          return;
        }
      }
    }

    if (suportaWebSpeech) {
      try {
        const rec = new SpeechRecognition();
        rec.lang = 'pt-BR';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onsoundstart = () => { ultimoSomAudioRef.current = Date.now(); };
        rec.onspeechstart = () => { ultimoSomAudioRef.current = Date.now(); };
        rec.onresult = (event) => {
          ultimoSomAudioRef.current = Date.now();
          registrarInteracao();
          let acumulado = '';
          for (let i = 0; i < event.results.length; i += 1) {
            acumulado += event.results[i][0].transcript + ' ';
          }
          const limpo = acumulado.trim();
          transcricaoNativaRef.current = limpo;
          if (montado.current && limpo) {
            const prefixo = rascunhoBaseAudioRef.current ? `${rascunhoBaseAudioRef.current} ` : '';
            setRascunho((prefixo + limpo).slice(0, LIMITE_MENSAGEM));
          }
        };
        rec.onerror = () => {
          if (!mediaRecorderRef.current && montado.current) {
            setGravandoAudio(false);
            limparRecursosAudio();
          }
        };
        rec.onend = () => {
          if (!mediaRecorderRef.current && montado.current) {
            setGravandoAudio(false);
            if (timerAudioRef.current) {
              clearInterval(timerAudioRef.current);
              timerAudioRef.current = null;
            }
          }
        };
        reconhecimentoRef.current = rec;
        rec.start();
      } catch {
        if (!mediaRecorderRef.current) {
          setErro('Não foi possível iniciar o reconhecimento de voz neste navegador.');
          return;
        }
      }
    }

    setGravandoAudio(true);
    const bufferAudio = analyserAudioRef.current
      ? new Uint8Array(analyserAudioRef.current.fftSize)
      : null;

    timerAudioRef.current = setInterval(() => {
      if (!montado.current) return;
      const agora = Date.now();
      setSegundosAudio(Math.floor((agora - inicioAudioRef.current) / 1000));

      if (analyserAudioRef.current && bufferAudio) {
        try {
          analyserAudioRef.current.getByteTimeDomainData(bufferAudio);
          let somaQuadrados = 0;
          for (let i = 0; i < bufferAudio.length; i += 1) {
            const normalizado = (bufferAudio[i] - 128) / 128;
            somaQuadrados += normalizado * normalizado;
          }
          const rms = Math.sqrt(somaQuadrados / bufferAudio.length);
          if (rms > 0.025) {
            ultimoSomAudioRef.current = agora;
            registrarInteracao();
          }
        } catch {
          /* ignore */
        }
      }

      if (deveFinalizarPorSilencio(ultimoSomAudioRef.current, agora, LIMITE_SILENCIO_AUDIO_MS)) {
        pararGravacaoAudio();
      }
    }, 250);
  }

  return (
    <ConsultorContext.Provider value={{
      rascunho,
      setRascunho,
      mensagens,
      imagem,
      proposta,
      erro,
      enviando,
      confirmando,
      lendoImagem,
      confirmacaoPendente,
      gravandoAudio,
      transcrevendoAudio,
      segundosAudio,
      sessaoId,
      sessoesRecentes,
      novaSessao,
      carregarSessao,
      registrarInteracao,
      enviar,
      selecionarImagem,
      alternarGravacaoAudio,
      editarAluno,
      removerAluno,
      cancelarProposta,
      confirmar,
    }}>
      {children}
    </ConsultorContext.Provider>
  );
}
