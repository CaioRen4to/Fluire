import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { listarAgendaPorData } from '../../services/aulasService';
import { listarAlertasPlanos, listarMensalidades } from '../../services/financeiroService';
import { invalidarCache, versaoDoCache } from '../../services/api';
import { relogioDoEstudio } from '../../utils/dashboardDiario';
import {
  CATEGORIAS, abaPermitida, carregarAvisos, chaveDasVistas, chaveVista, chavesDosAvisos, contarNaoVistas,
  gravarVistas, lerVistas, marcarVistas, montarAbas, montarNotificacoes, podarVistas, rodapeDaAba, secoesDaAba,
} from '../../utils/notificacoes';
import './NotificacoesSino.css';
import { deveBalancarSino } from '../../utils/movimento';

const SERVICOS = { listarAgenda: listarAgendaPorData, listarMensalidades, listarAlertasPlanos };
const VALIDADE_MS = 60_000;
const EVENTO_AVISOS_DESATUALIZADOS = 'fluire:avisos-desatualizados';

// O cabeçalho é remontado a cada tela: o cache evita repetir as consultas a cada navegação.
let cache = { chave: '', em: 0, versao: 0, promessa: null };
const LEITURAS_DO_SINO = ['/turmas/agenda', '/financeiro/mensalidades', '/financeiro/planos/alertas'];

function consultar(usuario, hoje, forcar) {
  const chave = `${usuario?.id}|${usuario?.perfil}|${hoje}`;
  // `versaoDoCache` muda após qualquer gravação: a cópia do sino também envelhece.
  if (forcar || cache.chave !== chave || cache.versao !== versaoDoCache() || Date.now() - cache.em > VALIDADE_MS) {
    // "Atualizar" e abrir o painel ignoram o cache de leitura.
    if (forcar) invalidarCache(LEITURAS_DO_SINO);
    const promessa = carregarAvisos(usuario, hoje, SERVICOS);
    cache = { chave, em: Date.now(), versao: versaoDoCache(), promessa };
    // Falha parcial não fica guardada: a próxima tela tenta de novo.
    promessa.then((dados) => { if (dados.falhas.length && cache.promessa === promessa) cache.em = 0; });
  }
  return cache.promessa;
}

// Avisos da última consulta completa por usuário: sobrevive à troca de tela.
const ultimosAvisos = new Map();

// Só o acesso a window.localStorage já pode lançar (armazenamento bloqueado).
function armazenamento() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export default function NotificacoesSino() {
  const { usuario } = useAuth();
  const [dados, setDados] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [abaPedida, setAbaPedida] = useState('todas');
  const [atualizando, setAtualizando] = useState(false);
  const [balancando, setBalancando] = useState(false);
  const [, setMarcacoes] = useState(0);
  const raiz = useRef(null);
  const botao = useRef(null);
  const painel = useRef(null);
  const consultaAtual = useRef(0);
  const painelId = useId();
  const usuarioId = usuario?.id;
  const perfil = usuario?.perfil;

  const atualizar = useCallback(async (forcar = false) => {
    if (!usuarioId && !perfil) return;
    consultaAtual.current += 1;
    const numero = consultaAtual.current;
    setAtualizando(true);
    const resultado = await consultar({ id: usuarioId, perfil }, relogioDoEstudio().hoje, forcar);
    if (numero !== consultaAtual.current) return;
    const relogio = relogioDoEstudio();
    const avisos = montarNotificacoes(resultado, relogio.hoje, relogio.hora).grupos;
    const chaveStorage = chaveDasVistas(usuarioId);
    const vistas = lerVistas(armazenamento(), chaveStorage);
    const podadas = podarVistas(vistas, avisos, resultado.falhas);
    if (podadas.length !== vistas.length) gravarVistas(armazenamento(), chaveStorage, podadas);
    // Consulta com falha parcial não conta: a volta dos dados não é aviso novo.
    if (!resultado.falhas.length) {
      const chave = `${usuarioId}|${perfil}`;
      const atuais = chavesDosAvisos(avisos);
      if (deveBalancarSino(ultimosAvisos.get(chave), atuais, podadas)) setBalancando(true);
      ultimosAvisos.set(chave, atuais);
    }
    setDados({ ...resultado, relogio });
    setAtualizando(false);
  }, [usuarioId, perfil]);

  useEffect(() => {
    Promise.resolve().then(() => atualizar());
    const desatualizado = () => atualizar(true);
    const eventos = [EVENTO_AVISOS_DESATUALIZADOS, 'fluire:financeiro-atualizado', 'fluire:turmas-atualizadas'];
    eventos.forEach((nome) => window.addEventListener(nome, desatualizado));
    return () => {
      consultaAtual.current += 1;
      eventos.forEach((nome) => window.removeEventListener(nome, desatualizado));
    };
  }, [atualizar]);

  useEffect(() => {
    if (!aberto) return undefined;
    painel.current?.focus();
    const fora = (evento) => { if (!raiz.current?.contains(evento.target)) setAberto(false); };
    const tecla = (evento) => {
      if (evento.key !== 'Escape') return;
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  const alternar = () => {
    if (!aberto) {
      setAbaPedida('todas');
      atualizar(true);
    }
    setAberto(!aberto);
  };

  const { grupos, total } = dados
    ? montarNotificacoes(dados, dados.relogio.hoje, dados.relogio.hora)
    : { grupos: [], total: 0 };
  const vistas = lerVistas(armazenamento(), chaveDasVistas(usuarioId));
  const conjuntoVistas = new Set(vistas);
  const naoVistas = contarNaoVistas(grupos, vistas);
  const rotulo = !dados ? 'Notificações'
    : total === 0 ? 'Notificações: nenhum aviso'
      : naoVistas === 0 ? 'Notificações: nenhum aviso não visto'
        : `Notificações: ${naoVistas} ${naoVistas === 1 ? 'aviso não visto' : 'avisos não vistos'}`;
  const marcar = (chaves) => {
    const chaveStorage = chaveDasVistas(usuarioId);
    gravarVistas(armazenamento(), chaveStorage, marcarVistas(lerVistas(armazenamento(), chaveStorage), chaves));
    setMarcacoes((n) => n + 1);
  };
  const marcarTodas = () => {
    marcar(chavesDosAvisos(grupos));
    // O botão some em seguida: o foco volta para o painel.
    painel.current?.focus();
  };
  // Sem dados não há perfil confirmado pela consulta: nenhuma aba é desenhada.
  const abas = dados ? montarAbas({ gestao: dados.gestao, grupos, falhas: dados.falhas }) : [];
  const abaAtiva = dados ? abaPermitida(abas, abaPedida) : '';
  const abaAtual = abas.find((item) => item.id === abaAtiva);
  const secoes = dados ? secoesDaAba(grupos, abas, abaAtiva) : [];
  const rodape = dados ? rodapeDaAba(abaAtiva, dados.gestao, dados.relogio.hoje) : null;
  const resumo = !dados ? 'Carregando...' : total === 0 ? 'Nenhuma pendência' : `${total} ${total === 1 ? 'pendência' : 'pendências'}`;

  const idDaAba = (id) => `${painelId}-aba-${id}`;
  const selecionarAba = (id) => {
    setAbaPedida(id);
    // O controle que chamou pode sumir ("Ver todos em"): o foco vai para a aba escolhida.
    document.getElementById(idDaAba(id))?.focus();
  };
  const teclaNasAbas = (evento) => {
    const atual = abas.findIndex((item) => item.id === abaAtiva);
    const destino = {
      'ArrowRight': (atual + 1) % abas.length,
      'ArrowLeft': (atual - 1 + abas.length) % abas.length,
      'Home': 0,
      'End': abas.length - 1,
    }[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    selecionarAba(abas[destino].id);
  };
  const fechar = () => { setAberto(false); botao.current?.focus(); };

  return (
    <div
      className="sino"
      ref={raiz}
      // Ao sair do painel com Tab, ele fecha sozinho.
      onBlur={(evento) => { if (evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget)) setAberto(false); }}
    >
      <button ref={botao} type="button" className="sino__botao" aria-label={rotulo} aria-haspopup="dialog" aria-expanded={aberto} aria-controls={aberto ? painelId : undefined} onClick={alternar}>
        <span aria-hidden="true" className={`material-icons-outlined${balancando ? ' sino__balanco' : ''}`} onAnimationEnd={() => setBalancando(false)}>notifications</span>
        {naoVistas > 0 && <span key={naoVistas} className="sino__selo" aria-hidden="true">{naoVistas > 99 ? '99+' : naoVistas}</span>}
      </button>

      {aberto && (
        <div ref={painel} id={painelId} className="sino__painel" role="dialog" aria-labelledby={`${painelId}-titulo`} tabIndex={-1}>
          <div className="sino__topo">
            <div className="sino__titulo">
              <h2 id={`${painelId}-titulo`}>Notificações</h2>
              <p role="status">{resumo}</p>
            </div>
            {/* aria-disabled mantém o foco no botão enquanto atualiza. */}
            <button type="button" className={`sino__icone${atualizando ? ' sino__icone--girando' : ''}`} aria-label="Atualizar notificações" title="Atualizar" aria-disabled={atualizando} aria-busy={atualizando} onClick={() => { if (!atualizando) atualizar(true); }}>
              <span aria-hidden="true" className="material-icons">refresh</span>
            </button>
            <button type="button" className="sino__icone" aria-label="Fechar notificações" title="Fechar" onClick={fechar}>
              <span aria-hidden="true" className="material-icons">close</span>
            </button>
          </div>

          {naoVistas > 0 && (
            <div className="sino__acoes">
              <span>{naoVistas} {naoVistas === 1 ? 'não vista' : 'não vistas'}</span>
              <button type="button" onClick={marcarTodas}>Marcar todas como vistas</button>
            </div>
          )}

          {abas.length > 0 && (
            <div className="sino__abas" role="tablist" aria-label="Categorias de notificações" onKeyDown={teclaNasAbas}>
              {abas.map((item) => {
                const selecionada = item.id === abaAtiva;
                const contagem = item.falhou && item.total === 0 ? '!' : item.total;
                return (
                  <button key={item.id} id={idDaAba(item.id)} type="button" role="tab" className="sino__aba" aria-selected={selecionada} aria-controls={`${painelId}-lista`} tabIndex={selecionada ? 0 : -1} onClick={() => setAbaPedida(item.id)}>
                    {item.rotulo} <span className="sino__contagem">{contagem}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* A chave por aba faz cada categoria começar no topo. */}
          <div key={abaAtiva} className="sino__lista" id={`${painelId}-lista`} role={dados ? 'tabpanel' : undefined} aria-labelledby={dados ? idDaAba(abaAtiva) : undefined} tabIndex={dados ? 0 : undefined}>
            {!dados && <p className="sino__carregando" role="status">Carregando avisos...</p>}
            {dados?.falhas.length > 0 && abaAtual?.falhou && (
              <div className="sino__falha" role="alert">
                <p>Parte dos avisos não pôde ser carregada.</p>
                <button type="button" onClick={() => atualizar(true)}>Tentar novamente</button>
              </div>
            )}
            {dados && secoes.length === 0 && !abaAtual?.falhou && (
              <div className="sino__vazio">
                <span aria-hidden="true" className="material-icons-outlined">task_alt</span>
                <strong>Tudo em dia por aqui</strong>
                <p>Nenhum aviso nesta categoria por agora.</p>
              </div>
            )}
            {secoes.map((secao) => (
              <section key={secao.id} className={`sino__grupo sino__grupo--${secao.id}`} aria-label={`${CATEGORIAS[secao.id].titulo}: ${secao.total}`}>
                <h3>{CATEGORIAS[secao.id].titulo}</h3>
                <ul>
                  {secao.itens.map((item) => {
                    const visto = conjuntoVistas.has(chaveVista(item));
                    return (
                    <li key={item.id}>
                      <Link to={item.destino} className={`sino__item ${visto ? 'sino__item--visto' : 'sino__item--novo'}`} onClick={() => { marcar([chaveVista(item)]); setAberto(false); }}>
                        {!visto && <span className="sino__ponto" role="img" aria-label="Não visto" />}
                        <span aria-hidden="true" className="sino__marca material-icons-outlined">{CATEGORIAS[secao.id].icone}</span>
                        <span className="sino__texto">
                          <span className="sino__linha"><strong>{item.titulo}</strong><span className="sino__meta">{item.meta}</span></span>
                          <span className="sino__detalhe">{item.detalhe}</span>
                        </span>
                        <span aria-hidden="true" className="sino__seta material-icons">chevron_right</span>
                      </Link>
                    </li>
                    );
                  })}
                </ul>
                {secao.total > secao.itens.length && (
                  <button type="button" className="sino__ver-todos" onClick={() => selecionarAba(secao.id)}>
                    Ver todos em {CATEGORIAS[secao.id].rotulo} ({secao.total})
                  </button>
                )}
              </section>
            ))}
          </div>

          {rodape && (
            <div className="sino__rodape">
              <Link to={rodape.destino} onClick={() => setAberto(false)}>
                {rodape.rotulo}<span aria-hidden="true" className="material-icons">arrow_forward</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
