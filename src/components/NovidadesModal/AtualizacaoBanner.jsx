import { useAtualizacoes } from '../../hooks/useAtualizacoes';
import './AtualizacaoBanner.css';

// Canto inferior direito no desktop (acima dos botões flutuantes); no celular, no fluxo acima do cabeçalho.
export default function AtualizacaoBanner() {
  const { atualizacaoDisponivel, atualizando, avisoDispensado, atualizar, dispensarAviso } = useAtualizacoes();
  if (!atualizacaoDisponivel || atualizando || avisoDispensado) return null;

  return (
    <aside className="aviso-atualizacao" aria-label="Atualização disponível">
      <span aria-hidden="true" className="aviso-atualizacao__icone material-icons-outlined">system_update</span>
      <div className="aviso-atualizacao__texto" role="status">
        <strong className="aviso-atualizacao__titulo">Nova atualização do Fluire</strong>
        <strong className="aviso-atualizacao__titulo-curto">Nova atualização disponível</strong>
        <span className="aviso-atualizacao__detalhe">Atualize para receber as melhorias mais recentes.</span>
      </div>
      <button type="button" className="aviso-atualizacao__botao" onClick={atualizar}>Atualizar</button>
      <button type="button" className="aviso-atualizacao__fechar" aria-label="Adiar atualização" onClick={dispensarAviso}>
        <span aria-hidden="true" className="material-icons">close</span>
      </button>
    </aside>
  );
}
