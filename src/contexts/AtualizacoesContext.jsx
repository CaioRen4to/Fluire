/* global __APP_VERSION__, __APP_BUILT_AT__ */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAuth } from '../hooks/useAuth';
import { CHANGELOG } from '../data/changelog';
import { STORAGE_KEYS } from '../constants/storageKeys';
import {
  CHAVE_AVISO_DISPENSADO,
  CHAVE_POS_ATUALIZACAO,
  buildRemotaNova,
  chaveVersaoVista,
  filtrarHistoricoPorPerfil,
  gravarVersaoVista,
  lerVersaoVista,
  podeUsarControlesDevAtualizacao,
} from '../utils/atualizacoes';
import AtualizacaoOverlay from '../components/NovidadesModal/AtualizacaoOverlay';
import { AtualizacoesContext } from './AtualizacoesState';

// Injetada pelo vite.config.js a partir do package.json.
const VERSAO_ATUAL = typeof __APP_VERSION__ === 'undefined' ? '0.0.0' : __APP_VERSION__;
const BUILT_AT_ATUAL = typeof __APP_BUILT_AT__ === 'undefined' ? null : __APP_BUILT_AT__;
const INTERVALO_VERIFICACAO_MS = 30 * 60 * 1000;
// Se o service worker não assumir o controle, recarrega mesmo assim (a tela não fica presa).
const ESPERA_RECARGA_MS = 4000;

// Espera o service worker novo terminar de instalar, sem prender a tela.
function esperarInstalacao(worker) {
  if (!worker || worker.state !== 'installing') return Promise.resolve();
  return new Promise((resolve) => {
    const limite = setTimeout(resolve, ESPERA_RECARGA_MS);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installing') return;
      clearTimeout(limite);
      resolve();
    });
  });
}

const ehBuildNova = (remota) => buildRemotaNova({
  versaoAtual: VERSAO_ATUAL, builtAtAtual: BUILT_AT_ATUAL, remota, emProducao: import.meta.env.PROD,
});

function lerSessao(chave) {
  try {
    return window.sessionStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravarSessao(chave, valor) {
  try {
    if (valor === null) window.sessionStorage.removeItem(chave);
    else window.sessionStorage.setItem(chave, valor);
  } catch {
    // Sem sessionStorage (bloqueado): segue sem a flag.
  }
}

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
  const [buildRemota, setBuildRemota] = useState(null);
  const [verificando, setVerificando] = useState(false);
  const [resultadoVerificacao, setResultadoVerificacao] = useState(null);
  const [simulada, setSimulada] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [avisoDispensado, setAvisoDispensado] = useState(() => lerSessao(CHAVE_AVISO_DISPENSADO) === '1');

  const perfil = usuario?.perfil;
  const chave = chaveVersaoVista(STORAGE_KEYS.VERSAO_VISTA, usuario?.id);
  const historico = useMemo(() => filtrarHistoricoPorPerfil(CHANGELOG, perfil), [perfil]);
  const releaseAtual = useMemo(
    () => historico.find((release) => release.versao === VERSAO_ATUAL) ?? null,
    [historico],
  );
  const podeSimular = podeUsarControlesDevAtualizacao({ isDev: import.meta.env.DEV });
  const novaBuildRemota = ehBuildNova(buildRemota);
  const dispensadoSessaoRef = useRef(null);
  const atualizacaoDisponivel = precisaAtualizar || novaBuildRemota || (podeSimular && simulada);

  const verificar = useCallback(async () => {
    setVerificando(true);
    try {
      await registroRef.current?.update();
      const resposta = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resposta.ok) throw new Error('version.json indisponível');
      const remota = await resposta.json();
      setBuildRemota(remota);
      const resultado = ehBuildNova(remota) ? 'disponivel' : 'atual';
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

  // O clique só abre a animação; a atualização real roda quando ela termina.
  const atualizar = useCallback(() => {
    if (atualizacaoDisponivel) setAtualizando(true);
  }, [atualizacaoDisponivel]);

  const dispensarAviso = useCallback(() => {
    setAvisoDispensado(true);
    gravarSessao(CHAVE_AVISO_DISPENSADO, '1');
  }, []);

  // Ligar a prévia traz o aviso de volta, mesmo que tenha sido adiado.
  const alternarSimulacao = useCallback(() => {
    if (!simulada) {
      setAvisoDispensado(false);
      gravarSessao(CHAVE_AVISO_DISPENSADO, null);
    }
    setSimulada(!simulada);
  }, [simulada]);

  const aplicarAtualizacao = useCallback(async () => {
    gravarSessao(CHAVE_POS_ATUALIZACAO, '1');
    gravarSessao(CHAVE_AVISO_DISPENSADO, null);
    try {
      if (!precisaAtualizar && novaBuildRemota) {
        await registroRef.current?.update();
        await esperarInstalacao(registroRef.current?.installing);
      }
      if (precisaAtualizar || (novaBuildRemota && registroRef.current?.waiting)) {
        await updateServiceWorker(true);
        setTimeout(() => window.location.reload(), ESPERA_RECARGA_MS);
        return;
      }
    } catch {
      // Falha no service worker: a recarga abaixo busca a build nova.
    }
    // Também é o fim da prévia (dev), que recarrega como o fluxo real.
    window.location.reload();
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
    avisoDispensado,
    dispensarAviso,
    verificar,
    verificando,
    resultadoVerificacao,
    podeSimular,
    simulada,
    alternarSimulacao,
  }), [historico, releaseAtual, aberto, abrir, fechar, lerVista, atualizacaoDisponivel, atualizando, atualizar, avisoDispensado, dispensarAviso, verificar, verificando, resultadoVerificacao, podeSimular, simulada, alternarSimulacao]);

  return (
    <AtualizacoesContext.Provider value={valor}>
      {children}
      {atualizando && (
        <AtualizacaoOverlay
          versaoAtual={VERSAO_ATUAL}
          versaoNova={novaBuildRemota && buildRemota.version !== VERSAO_ATUAL ? buildRemota.version : null}
          onConcluir={aplicarAtualizacao}
        />
      )}
    </AtualizacoesContext.Provider>
  );
}
