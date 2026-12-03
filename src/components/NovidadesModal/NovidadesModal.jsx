import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import useOverlay from '../../hooks/useOverlay';
import { useAuth } from '../../hooks/useAuth';
import { useAtualizacoes } from '../../hooks/useAtualizacoes';
import { agruparItensPorCategoria, deveAbrirNovidadesAutomaticamente } from '../../utils/atualizacoes';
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

  // Abre sozinho uma vez por versão e por usuário.
  useEffect(() => {
    if (aberto) return;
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
          <div className="novidades__titulo-bloco">
            <span className="novidades__versao">v{release?.versao ?? versaoAtual}{release?.data ? ` · ${formatarData(release.data)}` : ''}</span>
            <h2 id={titleId} className="novidades__titulo">
              {ehAtual ? `Novidades da versão v${release.versao}` : `Versão v${release?.versao}`}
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
            <label className="novidades__seletor">
              <span>Ver versão</span>
              <select value={release?.versao ?? ''} onChange={(e) => setVersaoEscolhida(e.target.value)}>
                {historico.map((r) => (
                  <option key={r.versao} value={r.versao}>
                    v{r.versao}{r.versao === versaoAtual ? ' (atual)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {grupos.map((grupo) => (
            <section key={grupo.id} className={`novidades__grupo novidades__grupo--${grupo.id}`} aria-labelledby={`${titleId}-${grupo.id}`}>
              <h3 id={`${titleId}-${grupo.id}`} className="novidades__grupo-titulo">
                <span aria-hidden="true" className="material-icons-outlined">{grupo.icone}</span>
                {grupo.titulo}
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
          <div className="novidades__verificar">
            <button type="button" className="novidades__botao" onClick={verificar} disabled={verificando}>
              <span aria-hidden="true" className="material-icons-outlined">refresh</span>
              {verificando ? 'Verificando…' : 'Verificar atualizações'}
            </button>
            <span className="novidades__status" role="status" aria-live="polite">
              {!verificando && resultadoVerificacao ? MENSAGEM_VERIFICACAO[resultadoVerificacao] : ''}
            </span>
          </div>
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
