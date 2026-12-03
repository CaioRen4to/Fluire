/* global __APP_VERSION__ */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAuth } from '../hooks/useAuth';
import { CHANGELOG } from '../data/changelog';
import { STORAGE_KEYS } from '../constants/storageKeys';
import {
  chaveVersaoVista,
  filtrarHistoricoPorPerfil,
  gravarVersaoVista,
  lerVersaoVista,
  podeSimularAtualizacao,
  versaoRemotaMaisNova,
} from '../utils/atualizacoes';
import { AtualizacoesContext } from './AtualizacoesState';

// Injetada pelo vite.config.js a partir do package.json.
const VERSAO_ATUAL = typeof __APP_VERSION__ === 'undefined' ? '0.0.0' : __APP_VERSION__;
const INTERVALO_VERIFICACAO_MS = 30 * 60 * 1000;

export default function AtualizacoesProvider({ children }) {
  const { usuario } = useAuth();
  const registroRef = useRef(null);
  const {
    needRefresh: [precisaAtualizar],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      registroRef.current = registro ?? null;
    },
    onRegisterError() {
      registroRef.current = null;
    },
  });

  const [aberto, setAberto] = useState(false);
  const [versaoRemota, setVersaoRemota] = useState(null);
  const [verificando, setVerificando] = useState(false);
  const [resultadoVerificacao, setResultadoVerificacao] = useState(null);
  const [simulada, setSimulada] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  const perfil = usuario?.perfil;
  const chave = chaveVersaoVista(STORAGE_KEYS.VERSAO_VISTA, usuario?.id);
  const historico = useMemo(() => filtrarHistoricoPorPerfil(CHANGELOG, perfil), [perfil]);
  const releaseAtual = useMemo(
    () => historico.find((release) => release.versao === VERSAO_ATUAL) ?? null,
    [historico],
  );
  const podeSimular = podeSimularAtualizacao({ emDesenvolvimento: import.meta.env.DEV, perfil });
  const novaBuildRemota = versaoRemotaMaisNova(VERSAO_ATUAL, versaoRemota);
  const dispensadoSessaoRef = useRef(null);
  const atualizacaoDisponivel = precisaAtualizar || novaBuildRemota || (podeSimular && simulada);

  const verificar = useCallback(async () => {
    setVerificando(true);
    try {
      await registroRef.current?.update();
      const resposta = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resposta.ok) throw new Error('version.json indisponível');
      const { version } = await resposta.json();
      setVersaoRemota(version);
      const resultado = versaoRemotaMaisNova(VERSAO_ATUAL, version) ? 'disponivel' : 'atual';
      setResultadoVerificacao(resultado);
      return resultado;
    } catch {
      setResultadoVerificacao('erro');
      return 'erro';
    } finally {
      setVerificando(false);
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return undefined;
    const checar = () => { if (document.visibilityState === 'visible') verificar(); };
    const primeira = setTimeout(checar, 5000);
    const intervalo = setInterval(checar, INTERVALO_VERIFICACAO_MS);
    document.addEventListener('visibilitychange', checar);
    return () => {
      clearTimeout(primeira);
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', checar);
    };
  }, [verificar]);

  const atualizar = useCallback(async () => {
    if (!precisaAtualizar && !novaBuildRemota) {
      // Prévia (dev): sem build nova de verdade, só encerra o estado simulado.
      setSimulada(false);
      return;
    }
    setAtualizando(true);
    try {
      if (precisaAtualizar) {
        await updateServiceWorker(true);
      } else {
        await registroRef.current?.update();
        if (registroRef.current?.waiting) {
          await updateServiceWorker(true);
          return;
        }
        window.location.reload();
      }
    } finally {
      setAtualizando(false);
    }
  }, [precisaAtualizar, novaBuildRemota, updateServiceWorker]);

  const abrir = useCallback(() => setAberto(true), []);
  const fechar = useCallback(() => {
    setAberto(false);
    dispensadoSessaoRef.current = `${chave}:${VERSAO_ATUAL}`;
    gravarVersaoVista(window.localStorage, chave, VERSAO_ATUAL);
  }, [chave]);

  // Se o storage falhar (modo privado, cota cheia), a versão dispensada vale ao menos na sessão.
  const lerVista = useCallback(
    () => (dispensadoSessaoRef.current === `${chave}:${VERSAO_ATUAL}` ? VERSAO_ATUAL : lerVersaoVista(window.localStorage, chave)),
    [chave],
  );

  const valor = useMemo(() => ({
    versaoAtual: VERSAO_ATUAL,
    historico,
    releaseAtual,
    aberto,
    abrir,
    fechar,
    lerVista,
    atualizacaoDisponivel,
    atualizando,
    atualizar,
    verificar,
    verificando,
    resultadoVerificacao,
    podeSimular,
    simulada,
    alternarSimulacao: () => setSimulada((atual) => !atual),
  }), [historico, releaseAtual, aberto, abrir, fechar, lerVista, atualizacaoDisponivel, atualizando, atualizar, verificar, verificando, resultadoVerificacao, podeSimular, simulada]);

  return <AtualizacoesContext.Provider value={valor}>{children}</AtualizacoesContext.Provider>;
}
