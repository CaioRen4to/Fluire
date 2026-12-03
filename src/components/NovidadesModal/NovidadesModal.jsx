import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import useOverlay from '../../hooks/useOverlay';
import { useAuth } from '../../hooks/useAuth';
import { useAtualizacoes } from '../../hooks/useAtualizacoes';
import { agruparItensPorCategoria, deveAbrirAposAtualizacao, deveAbrirNovidadesAutomaticamente } from '../../utils/atualizacoes';
import './NovidadesModal.css';

function formatarData(iso) {
  if (!iso) return '';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

const MENSAGEM_VERIFICACAO = {
  atual: 'Você está na versão mais recente.',
  disponivel: 'Nova versão encontrada.',
  erro: 'Não foi possível verificar agora. Tente de novo em instantes.',
};

const ICONES = {
  novidade: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z',
  melhoria: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  correcao: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-3-.6-.6-3z',
  foguete: 'M12 15l-3-3c1.5-5 5-9 11-9 0 6-4 9.5-9 11zM9 12H4l3-4h4M12 15v5l4-3v-4M5 16c-1.5 1-2 5-2 5s4-.5 5-2',
};

function Icone({ nome }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={ICONES[nome]} />
    </svg>
  );
}

export default function NovidadesModal() {
  const { autenticado } = useAuth();
  const { pathname } = useLocation();
  const titleId = useId();
  const {
    versaoAtual, historico, releaseAtual, aberto, abrir, fechar, lerVista,
    atualizacaoDisponivel, atualizando, atualizar, verificar, verificando, resultadoVerificacao,
    podeSimular, simulada, alternarSimulacao,
  } = useAtualizacoes();
  const [versaoEscolhida, setVersaoEscolhida] = useState(null);

  // Abre sozinho uma vez por versão e por usuário, e sempre logo após uma atualização.
  useEffect(() => {
    if (aberto) return;
    if (deveAbrirAposAtualizacao({ autenticado, pathname, releaseVisivel: releaseAtual, storage: window.sessionStorage })) {
      abrir();
      return;
    }
    const deve = deveAbrirNovidadesAutomaticamente({
      autenticado, pathname, versaoAtual, versaoVista: lerVista(), releaseVisivel: releaseAtual,
    });
    if (deve) abrir();
  }, [aberto, autenticado, pathname, versaoAtual, lerVista, releaseAtual, abrir]);

  const ref = useOverlay(aberto, fechar);

  if (!aberto) return null;

  const release = historico.find((r) => r.versao === versaoEscolhida) ?? releaseAtual ?? historico[0] ?? null;
  const grupos = agruparItensPorCategoria(release?.itens);
  const ehAtual = release?.versao === versaoAtual;

  return createPortal(
    <div className="novidades-overlay" onClick={fechar}>
      <div ref={ref} className="novidades" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header className="novidades__header">
          <span className="novidades__emblema"><Icone nome="foguete" /></span>
          <div className="novidades__titulo-bloco">
            <div className="novidades__meta">
              <span className="novidades__versao">v{release?.versao ?? versaoAtual}</span>
              {release?.data && <span className="novidades__data">{formatarData(release.data)}</span>}
            </div>
            <h2 id={titleId} className="novidades__titulo">
              {ehAtual ? `Novidades da versão v${release.versao}` : `Versão v${release?.versao ?? versaoAtual}`}
            </h2>
          </div>
          <button type="button" className="novidades__fechar" aria-label="Fechar novidades" onClick={fechar}>
            <span aria-hidden="true" className="material-icons">close</span>
          </button>
        </header>

        <div className="novidades__corpo">
          {atualizacaoDisponivel ? (
            <div className="novidades__aviso novidades__aviso--update" role="status">
              <span aria-hidden="true" className="material-icons-outlined">system_update</span>
              <p>{simulada && podeSimular ? 'Prévia: nova versão disponível.' : 'Há uma nova versão do Fluire pronta.'}</p>
              <button type="button" className="novidades__botao novidades__botao--primario" onClick={atualizar} disabled={atualizando}>
                {atualizando ? 'Atualizando…' : 'Atualizar agora'}
              </button>
            </div>
          ) : (
            <p className="novidades__aviso novidades__aviso--ok">
              <span aria-hidden="true" className="material-icons-outlined">check_circle</span>
              Você está na versão mais recente (v{versaoAtual}).
            </p>
          )}

          {historico.length > 1 && (
            <div className="novidades__abas" role="group" aria-label="Ver versão">
              {historico.map((r) => (
                <button
                  key={r.versao}
                  type="button"
                  className="novidades__aba"
                  aria-pressed={r.versao === release?.versao}
                  onClick={() => setVersaoEscolhida(r.versao)}
                >
                  v{r.versao}{r.versao === versaoAtual ? ' · atual' : ''}
                </button>
              ))}
            </div>
          )}

          {grupos.map((grupo) => (
            <section key={grupo.id} className={`novidades__grupo novidades__grupo--${grupo.id}`} aria-labelledby={`${titleId}-${grupo.id}`}>
              <h3 id={`${titleId}-${grupo.id}`} className="novidades__grupo-titulo">
                <span className="novidades__selo">
                  <Icone nome={grupo.id} />
                  {grupo.titulo}
                </span>
                <span className="novidades__contagem">{grupo.itens.length}</span>
              </h3>
              <ul className="novidades__lista">
                {grupo.itens.map((item) => (
                  <li key={item.titulo}>
                    <strong>{item.titulo}</strong>
                    {item.descricao && <span>{item.descricao}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {grupos.length === 0 && <p className="novidades__vazio">Nenhuma novidade registrada para o seu perfil.</p>}
        </div>

        <footer className="novidades__rodape">
          {podeSimular && (
            <div className="novidades__verificar">
              <button type="button" className="novidades__botao" onClick={verificar} disabled={verificando}>
                <span aria-hidden="true" className="material-icons-outlined">refresh</span>
                {verificando ? 'Verificando…' : 'Verificar atualizações'}
              </button>
              <span className="novidades__status" role="status" aria-live="polite">
                {!verificando && resultadoVerificacao ? MENSAGEM_VERIFICACAO[resultadoVerificacao] : ''}
              </span>
            </div>
          )}
          <div className="novidades__acoes">
            {podeSimular && (
              <button type="button" className="novidades__botao novidades__botao--discreto" aria-pressed={simulada} onClick={alternarSimulacao}>
                {simulada ? 'Parar prévia' : 'Prévia de atualização'}
              </button>
            )}
            <button type="button" className="novidades__botao novidades__botao--primario" onClick={fechar}>Entendi</button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
