import { useCallback, useEffect, useRef, useState } from 'react';
import { ConsultorContext } from './ConsultorContext';
import { enviarOtimista, restaurarPendentes } from './envioConsultor';
import { enviarMensagemConsultor, confirmarAlunosConsultor, transcreverAudioConsultor } from '../services/consultorService';
import * as alunosService from '../services/alunosService';
import * as aulasService from '../services/aulasService';
import * as aulaAlunoService from '../services/aulaAlunoService';
import * as financeiroService from '../services/financeiroService';
import {
  criarChavesIdempotencia, mensagemErroPagamento, montarPayloadPagamento, problemaNaRespostaDePagamento,
} from '../utils/pagamentos';
import { extrairErro } from '../services/api';
import {
  LIMITE_AUDIO_BYTES,
  LIMITE_MENSAGEM,
  LIMITE_SILENCIO_AUDIO_MS,
  TEMPO_INATIVIDADE_SESSAO_MS,
  contarItensLote,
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

const novaMensagem = (autor, texto, relatorio = null, consulta = null) => ({
  id: crypto.randomUUID(),
  autor,
  texto,
  ...(relatorio ? { relatorio } : {}),
  ...(consulta ? { consulta } : {}),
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
  // Último envio que falhou (texto e foto), para "Tentar novamente".
  const [falha, setFalha] = useState(null);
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
  const [chavesPagamento] = useState(() => criarChavesIdempotencia());
  const ultimoSomAudioRef = useRef(0);
  const rascunhoBaseAudioRef = useRef('');
  const transcricaoNativaRef = useRef('');
  const ultimaInteracaoRef = useRef(0);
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
    if (mensagens.length === 0 && !proposta) return undefined;
    let ativo = true;
    const agora = Date.now();
    Promise.resolve().then(() => {
      if (!ativo || !montado.current) return;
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
    });
    return () => {
      ativo = false;
    };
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
    setFalha(null);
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
    setFalha(null);
    setImagem(null);
    setRascunhoState('');
    setSessaoId(alvo.id);
    setMensagens(Array.isArray(alvo.mensagens) ? restaurarPendentes(alvo.mensagens) : []);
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
      if (!ultimaInteracaoRef.current) {
        ultimaInteracaoRef.current = Date.now();
        return;
      }
      if ((Date.now() - ultimaInteracaoRef.current) >= TEMPO_INATIVIDADE_SESSAO_MS) {
        novaSessao();
      }
    }, 5000);
    return () => clearInterval(intervalo);
  }, [mensagens.length, proposta, erro, gravandoAudio, transcrevendoAudio, novaSessao]);

  useEffect(() => {
    montado.current = true;
    ultimaInteracaoRef.current = Date.now();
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

  async function enviar(texto, novaTentativa = null) {
    if (operacao.current || leitura.current || proposta) return;
    registrarInteracao();
    const mensagem = novaTentativa ? novaTentativa.mensagem : texto.trim();
    const foto = novaTentativa ? novaTentativa.foto : imagem;
    if (!mensagem && !foto) return;
    if (mensagem.length > LIMITE_MENSAGEM) { setErro('A mensagem deve ter até 6.000 caracteres.'); return; }
    const controlador = new AbortController();
    operacao.current = controlador;
    setEnviando(true);
    setErro('');
    setFalha(null);
    try {
      const resultado = await enviarOtimista({
        bolha: novaMensagem('usuario', mensagem + (foto ? `${mensagem ? '\n' : ''}[Foto enviada]` : '')),
        texto: mensagem,
        foto,
        mensagens,
        novaTentativa,
        atualizar: setMensagens,
        limparCompositor: () => { setRascunhoState(''); setImagem(null); },
        cancelado: () => !montado.current || controlador.signal.aborted,
        chamarApi: async (pedido) => {
          const retorno = await enviarMensagemConsultor({
            mensagem: pedido.mensagem,
            historico: prepararHistorico(pedido.historico),
            ...(pedido.foto ? { imagem: pedido.foto.dados } : {}),
          }, controlador.signal);
          if (typeof retorno?.mensagem !== 'string' || (retorno.proposta && !validarProposta(retorno.proposta))) {
            throw new Error('A FluirIA retornou uma resposta inválida. Tente novamente.');
          }
          return retorno;
        },
      });
      if (resultado.cancelado) return;
      if (resultado.falha) {
        setFalha(resultado.falha);
        setErro(extrairErro(resultado.erro, 'Não foi possível conversar com a FluirIA.'));
        return;
      }
      const { resposta } = resultado;
      registrarInteracao();
      setMensagens(anteriores => [...anteriores, novaMensagem('consultor', resposta.mensagem)]);
      setProposta(resposta.proposta ? {
        ...resposta.proposta,
        alunos: normalizarAlunos(resposta.proposta.alunos || []),
        tipo_acao: resposta.proposta.tipo_acao || 'cadastrar_alunos',
        explicacao: resposta.proposta.explicacao || '',
        dados: resposta.proposta.dados || {}
      } : null);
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

  function editarItemLote(secao, indice, campo, valor) {
    if (operacao.current || !secao) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(atual => {
      if (!atual || !atual.dados || !Array.isArray(atual.dados[secao])) return atual;
      return {
        ...atual,
        dados: {
          ...atual.dados,
          [secao]: atual.dados[secao].map((item, i) => (
            i === indice && item && typeof item === 'object' ? { ...item, [campo]: valor } : item
          )),
        },
      };
    });
    setErro('');
  }

  function removerItemLote(secao, indice) {
    if (operacao.current || !secao) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(atual => {
      if (!atual || !atual.dados || !Array.isArray(atual.dados[secao])) return atual;
      return {
        ...atual,
        dados: {
          ...atual.dados,
          [secao]: atual.dados[secao].filter((_, i) => i !== indice),
        },
      };
    });
    setErro('');
  }

  function editarDadosProposta(campo, valor) {
    if (operacao.current || !campo) return;
    registrarInteracao();
    tentativaConfirmacao.current = null;
    setConfirmacaoPendente(false);
    setProposta(atual => atual && ({
      ...atual,
      dados: {
        ...(atual.dados || {}),
        [campo]: valor,
      },
    }));
    setErro('');
  }

  function atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, transformador) {
    setMensagens(anteriores => anteriores.map(msg => {
      if (msg.id !== mensagemId) return msg;
      if (ehRelatorio) {
        if (!msg.relatorio?.dados_interativos) return msg;
        return {
          ...msg,
          relatorio: {
            ...msg.relatorio,
            dados_interativos: transformador(msg.relatorio.dados_interativos),
          },
        };
      }
      if (!msg.consulta) return msg;
      return {
        ...msg,
        consulta: transformador(msg.consulta),
      };
    }));
  }

  async function executarAcaoCardConsulta({
    mensagemId,
    ehRelatorio = false,
    entidade,
    metodo,
    item = {},
    turmaId = null,
    alunoId = null,
    matriculaId = null,
  }) {
    registrarInteracao();
    setErro('');
    try {
      if (entidade === 'aluno') {
        if (metodo === 'PUT') {
          const payload = {
            id: item.id,
            nome: String(item.nome || '').trim(),
            email: String(item.email || '').trim(),
            telefone: String(item.telefone || '').trim(),
            ativo: item.ativo !== false,
          };
          await alunosService.atualizar(payload);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            alunos: (est.alunos || []).map(a => Number(a.id) === Number(item.id) ? { ...a, ...payload } : a),
          }));
          window.dispatchEvent(new CustomEvent('fluire:alunos-atualizados'));
        } else if (metodo === 'DELETE') {
          await alunosService.remover(item.id);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            alunos: (est.alunos || []).filter(a => Number(a.id) !== Number(item.id)),
          }));
          window.dispatchEvent(new CustomEvent('fluire:alunos-atualizados'));
        } else if (metodo === 'POST') {
          const criado = await alunosService.criar({
            nome: String(item.nome || '').trim(),
            email: String(item.email || '').trim(),
            telefone: String(item.telefone || '').trim(),
          });
          const novoRegistro = {
            id: Number(criado.id) || criado.id,
            nome: criado.nome || String(item.nome || '').trim(),
            email: criado.email || '',
            telefone: criado.telefone || '',
          };
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            alunos: [...(est.alunos || []), novoRegistro],
          }));
          window.dispatchEvent(new CustomEvent('fluire:alunos-atualizados'));
        }
        return { ok: true };
      }

      if (entidade === 'aula') {
        const hojeIso = new Date().toISOString().slice(0, 10);
        if (metodo === 'PUT') {
          const aulaAtualizada = await aulasService.atualizar({
            ...item,
            id: item.id,
            nome: String(item.nome || '').trim(),
            horarioInicio: String(item.horario_inicio || '').trim(),
            horarioFim: String(item.horario_fim || '').trim(),
            dataInicio: item.data_inicio || hojeIso,
          });
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            aulas: (est.aulas || []).map(a => Number(a.id) === Number(item.id) ? {
              ...a,
              nome: aulaAtualizada.nome || item.nome,
              horario_inicio: aulaAtualizada.horarioInicio || item.horario_inicio,
              horario_fim: aulaAtualizada.horarioFim || item.horario_fim,
              dias_semana: aulaAtualizada.diasSemana || a.dias_semana,
              dias_semana_nomes: aulaAtualizada.diasSemanaNomes || a.dias_semana_nomes,
              data_inicio: aulaAtualizada.dataInicio || a.data_inicio,
            } : a),
          }));
          window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas'));
        } else if (metodo === 'DELETE') {
          await aulasService.remover(item.id);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            aulas: (est.aulas || []).filter(a => Number(a.id) !== Number(item.id)),
          }));
          window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas'));
        } else if (metodo === 'POST') {
          const dataInicio = item.data_inicio || hojeIso;
          const criada = await aulasService.criar({
            nome: String(item.nome || '').trim(),
            horarioInicio: String(item.horario_inicio || '09:00').trim(),
            horarioFim: String(item.horario_fim || '').trim(),
            tipoRecorrencia: item.tipo_recorrencia || 'semanal',
            diasSemana: item.dias_semana,
            dataInicio,
          });
          const novaAula = {
            id: Number(criada.id) || criada.id,
            nome: criada.nome || String(item.nome || '').trim(),
            horario_inicio: criada.horarioInicio || item.horario_inicio || '09:00',
            horario_fim: criada.horarioFim || item.horario_fim || '',
            tipo_recorrencia: criada.tipoRecorrencia || 'semanal',
            dias_semana: criada.diasSemana || [],
            dias_semana_nomes: criada.diasSemanaNomes || [],
            data_inicio: criada.dataInicio || dataInicio,
            data_fim: criada.dataFim || null,
            usuario_id: Number(criada.usuarioId) || null,
            alunos: [],
          };
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            aulas: [...(est.aulas || []), novaAula],
          }));
          window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas'));
        }
        return { ok: true };
      }

      if (entidade === 'matricula') {
        if (metodo === 'POST') {
          const nomeBusca = String(item.nome || '').trim();
          if (!nomeBusca) throw new Error('Informe o nome do aluno.');
          const todosAlunos = await alunosService.listar();
          const exato = todosAlunos.find(a => (a.nome || '').trim().toLowerCase() === nomeBusca.toLowerCase());
          let alunoRes = exato;
          if (!alunoRes) {
            alunoRes = await alunosService.criar({ nome: nomeBusca, email: '', telefone: '' });
          }
          const alunoResId = Number(alunoRes.id);
          const hojeIso = new Date().toISOString().slice(0, 10);
          const resMat = await aulaAlunoService.associar(turmaId, alunoResId, {
            tipo_recorrencia: item.tipo_recorrencia || 'semanal',
            dias_semana: item.dias_semana,
            data_inicio: item.data_inicio || hojeIso,
          });
          const novaMatriculaId = resMat?.id ?? resMat?.dados?.id ?? null;
          const novoAlunoCard = {
            id: alunoResId,
            aluno_id: alunoResId,
            matricula_id: novaMatriculaId,
            nome: alunoRes.nome || nomeBusca,
          };
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            aulas: (est.aulas || []).map(a => Number(a.id) === Number(turmaId) ? {
              ...a,
              alunos: [...(a.alunos || []).filter(al => Number(al.aluno_id ?? al.id) !== alunoResId), novoAlunoCard],
            } : a),
          }));
          window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas'));
          window.dispatchEvent(new CustomEvent('fluire:alunos-atualizados'));
        } else if (metodo === 'DELETE') {
          await aulaAlunoService.remover(turmaId, alunoId, matriculaId);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            aulas: (est.aulas || []).map(a => Number(a.id) === Number(turmaId) ? {
              ...a,
              alunos: (a.alunos || []).filter(al => {
                if (matriculaId != null && al.matricula_id != null) {
                  return Number(al.matricula_id) !== Number(matriculaId);
                }
                return Number(al.aluno_id ?? al.id) !== Number(alunoId);
              }),
            } : a),
          }));
          window.dispatchEvent(new CustomEvent('fluire:turmas-atualizadas'));
        }
        return { ok: true };
      }

      if (entidade === 'mensalidade') {
        if (metodo === 'POST') {
          // Sempre o saldo em aberto (`saldo ?? valor`): não há pagamento parcial.
          const payload = montarPayloadPagamento({
            meio: item.meio,
            mensalidades: [item],
            observacao: item.observacao || 'Registrado via card da FluirIA',
          });
          const idCard = `${mensagemId}:${item.id}`;
          let recibo;
          try {
            recibo = await financeiroService.registrarPagamento(item.aluno_id, payload, {
              idempotencyKey: chavesPagamento.obter(idCard),
            });
          } catch (e) {
            throw new Error(mensagemErroPagamento(e), { cause: e });
          }
          const problema = problemaNaRespostaDePagamento(recibo);
          if (problema) throw new Error(problema);
          chavesPagamento.liberar(idCard);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            mensalidades: (est.mensalidades || []).map(m => Number(m.id) === Number(item.id)
              ? { ...m, status_pagamento: 'pago', saldo: 0 }
              : m),
          }));
          window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado'));
        } else if (metodo === 'DELETE') {
          await financeiroService.excluirMensalidade(item.id);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            mensalidades: (est.mensalidades || []).filter(m => Number(m.id) !== Number(item.id)),
          }));
          window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado'));
        }
        return { ok: true };
      }

      if (entidade === 'plano') {
        const valorNum = Number.parseFloat(String(item.valor_ciclo ?? '0').replace('R$', '').replace(',', '.').trim());
        const duracao = Number.parseInt(item.duracao_meses, 10) || 1;
        if (metodo === 'PUT') {
          if (!Number.isFinite(valorNum) || valorNum < 0) throw new Error('Valor do plano inválido.');
          const valorCicloStr = valorNum.toFixed(2);
          const atualizado = await financeiroService.atualizarPlano(item.id, {
            nome: String(item.nome || '').trim(),
            descricao: String(item.descricao || '').trim(),
            duracao_meses: duracao,
            valor_ciclo: valorCicloStr,
            ativo: item.ativo !== false,
          });
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            planos: (est.planos || []).map(p => Number(p.id) === Number(item.id) ? {
              ...p,
              ...atualizado,
              valor_ciclo: valorCicloStr,
              valor_formatado: `R$ ${valorCicloStr.replace('.', ',')}`,
            } : p),
          }));
          window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado'));
        } else if (metodo === 'DELETE') {
          await financeiroService.desativarPlano(item.id);
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            planos: (est.planos || []).filter(p => Number(p.id) !== Number(item.id)),
          }));
          window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado'));
        } else if (metodo === 'POST') {
          if (!Number.isFinite(valorNum) || valorNum < 0) throw new Error('Valor do plano inválido.');
          const valorCicloStr = valorNum.toFixed(2);
          const criado = await financeiroService.criarPlano({
            nome: String(item.nome || '').trim(),
            descricao: String(item.descricao || '').trim(),
            duracao_meses: duracao,
            valor_ciclo: valorCicloStr,
          });
          const novoPlano = {
            id: Number(criado.id) || criado.id,
            nome: criado.nome || String(item.nome || '').trim(),
            descricao: criado.descricao || '',
            duracao_meses: Number(criado.duracao_meses) || duracao,
            valor_ciclo: valorCicloStr,
            valor_formatado: `R$ ${valorCicloStr.replace('.', ',')}`,
            ativo: true,
          };
          atualizarEstruturaCardMensagem(mensagemId, ehRelatorio, est => ({
            ...est,
            planos: [...(est.planos || []), novoPlano],
          }));
          window.dispatchEvent(new CustomEvent('fluire:financeiro-atualizado'));
        }
        return { ok: true };
      }

      return { ok: false, erro: 'Ação não suportada.' };
    } catch (error) {
      const msgErro = extrairErro(error, 'Não foi possível concluir a alteração no card.');
      throw new Error(msgErro, { cause: error });
    }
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
    } else if (tipo === 'executar_lote' || tipo === 'matricular_alunos') {
      const dadosLote = { ...(proposta.dados || {}) };
      if (contarItensLote(dadosLote) === 0) {
        setErro('Todos os itens do lote foram removidos. Cancele para enviar uma nova solicitação.');
        return;
      }
      if (Array.isArray(dadosLote.alunos_cadastrar) && dadosLote.alunos_cadastrar.length > 0) {
        const alunosNorm = normalizarAlunos(dadosLote.alunos_cadastrar);
        const erroAlunos = validarAlunos(alunosNorm);
        if (erroAlunos) { setErro(erroAlunos); return; }
        dadosLote.alunos_cadastrar = alunosNorm;
      }
      dados = tentativaConfirmacao.current || { proposta_id: proposta.id, confirmar: true, dados: dadosLote };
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
      setMensagens(anteriores => [
        ...anteriores,
        novaMensagem('consultor', mensagemRetorno, resultado.relatorio || null, resultado.consulta || null),
      ]);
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
      falhaId: falha?.id,
      tentarNovamente: () => (falha ? enviar('', falha) : undefined),
      selecionarImagem,
      alternarGravacaoAudio,
      editarAluno,
      removerAluno,
      editarItemLote,
      removerItemLote,
      editarDadosProposta,
      executarAcaoCardConsulta,
      cancelarProposta,
      confirmar,
    }}>
      {children}
    </ConsultorContext.Provider>
  );
}
