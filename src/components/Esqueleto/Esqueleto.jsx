import { ESQUELETOS } from '../../utils/movimento';
import './Esqueleto.css';

// Silhueta do conteúdo enquanto carrega. O texto de carregamento segue para o leitor de tela.
export default function Esqueleto({ tipo, mensagem = 'Carregando...' }) {
  const { linhas } = ESQUELETOS[tipo];
  return (
    <div className={`esqueleto esqueleto--${tipo}`} role="status">
      <span className="leitor-apenas">{mensagem}</span>
      {tipo === 'painel' && <div aria-hidden="true" className="esqueleto__resumo skeleton" />}
      <div className="esqueleto__itens" aria-hidden="true">
        {Array.from({ length: linhas }, (_, i) => (
          <div key={i} className="esqueleto__item">
            <span className="skeleton esqueleto__avatar" />
            <span className="esqueleto__linhas">
              <span className="skeleton skeleton-text" />
              <span className="skeleton skeleton-text esqueleto__curta" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
