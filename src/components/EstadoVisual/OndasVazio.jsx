import './OndasVazio.css';

// Linhas que fluem (traço desenhado uma vez) com o ícone do estado vazio ao centro. Decorativo.
export default function OndasVazio({ icone = 'inbox' }) {
  return (
    <span aria-hidden="true" className="ondas-vazio">
      <svg viewBox="0 0 160 72" focusable="false">
        <path pathLength="1" d="M4 44C28 20 52 20 80 38s52 20 76-6" />
        <path pathLength="1" d="M4 56C32 36 58 38 84 52s48 14 72-4" />
        <path pathLength="1" d="M14 30C34 10 58 8 82 20s44 14 64-4" />
      </svg>
      <span className="material-icons-outlined">{icone}</span>
    </span>
  );
}
