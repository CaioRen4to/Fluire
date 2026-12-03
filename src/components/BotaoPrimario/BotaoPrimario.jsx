import './BotaoPrimario.css';

export default function BotaoPrimario({ texto, onClick, carregando = false, icone, disabled = false, tipo = 'button', cor, form, sucesso = false }) {
  return (
    <button
      type={tipo}
      form={form}
      aria-busy={carregando}
      aria-label={carregando || sucesso ? texto : undefined}
      className={`botao-primario ${cor === 'erro' ? 'botao-primario--erro' : ''} ${sucesso && !carregando ? 'botao-primario--sucesso' : ''}`}
      onClick={onClick}
      disabled={carregando || sucesso || disabled}
    >
      {/* O conteúdo continua no lugar: o botão não muda de tamanho entre os estados. */}
      <span className="botao-primario__conteudo">
        {icone && <span aria-hidden="true" className="material-icons-outlined botao-primario__icone">{icone}</span>}
        {texto}
      </span>
      {carregando && <span aria-hidden="true" className="botao-primario__fluxo" />}
      {sucesso && !carregando && (
        <>
          <span aria-hidden="true" className="material-icons botao-primario__check">check</span>
          <span className="leitor-apenas" role="status">Concluído</span>
        </>
      )}
    </button>
  );
}

export function BotaoTexto({ texto, onClick, cor, disabled = false }) {
  return (
    <button
      type="button"
      className={`botao-texto ${cor === 'erro' ? 'botao-texto--erro' : ''}`}
      onClick={onClick}
      disabled={disabled}
    >
      {texto}
    </button>
  );
}

export function BotaoOutline({ texto, onClick, icone, disabled = false }) {
  return (
    <button
      type="button"
      className="botao-outline"
      onClick={onClick}
      disabled={disabled}
    >
      {icone && <span aria-hidden="true" className="material-icons-outlined botao-outline__icone">{icone}</span>}
      {texto}
    </button>
  );
}
