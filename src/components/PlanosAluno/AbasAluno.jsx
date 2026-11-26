import './PlanosAlunoModal.css';

/** Abas acessíveis (setas, Home e End) dos modais de aluno. O painel usa id `${prefixo}-painel-${aba.id}`. */
export default function AbasAluno({ abas, ativa, onMudar, prefixo, desabilitado = false }) {
  const teclar = (evento) => {
    const atual = abas.findIndex((aba) => aba.id === ativa);
    const destinos = { ArrowRight: atual + 1, ArrowLeft: atual - 1, Home: 0, End: abas.length - 1 };
    if (!(evento.key in destinos) || desabilitado) return;
    evento.preventDefault();
    const proxima = abas[(destinos[evento.key] + abas.length) % abas.length];
    onMudar(proxima.id);
    document.getElementById(`${prefixo}-aba-${proxima.id}`)?.focus();
  };

  return (
    <div className="abas-aluno" role="tablist" aria-label="Seções do aluno">
      {abas.map((aba) => (
        <button
          key={aba.id}
          type="button"
          role="tab"
          id={`${prefixo}-aba-${aba.id}`}
          aria-selected={aba.id === ativa}
          aria-controls={`${prefixo}-painel-${aba.id}`}
          tabIndex={aba.id === ativa ? 0 : -1}
          className="abas-aluno__aba"
          disabled={desabilitado}
          onClick={() => onMudar(aba.id)}
          onKeyDown={teclar}
        >
          {aba.rotulo}
        </button>
      ))}
    </div>
  );
}
