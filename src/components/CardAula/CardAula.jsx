import { CAPACIDADE_MAXIMA_AULA } from '../../constants/agenda.js';
import { resumoCapacidade } from '../../utils/agendaAulas.js';
import './CardAula.css';
import { fracaoLotacao } from '../../utils/movimento';

export default function CardAula({
  aula,
  totalAlunos,
  capacidade = CAPACIDADE_MAXIMA_AULA,
  onDetalhes,
  onFrequencia,
  onEditar,
  onAlunos,
  horarioSlot,
  vazio = false,
  onAbrirTurma,
}) {
  if (vazio) {
    const horarioTexto = horarioSlot ? `${horarioSlot.inicio} – ${horarioSlot.fim}` : '1 hora';
    return (
      <div className="card-aula card-aula--vazio">
        <div
          className="card-aula__top"
          onClick={onAbrirTurma}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onAbrirTurma?.()}
          aria-label={`Horário livre das ${horarioTexto}. Clique para abrir turma.`}
        >
          <div className="card-aula__icon-wrap card-aula__icon-wrap--vazio">
            <span aria-hidden="true" className="material-icons-outlined">schedule</span>
          </div>
          <div className="card-aula__info">
            <span className="card-aula__nome card-aula__nome--vazio">Horário disponível</span>
            <span className="card-aula__horario">{horarioTexto}</span>
            <span className="card-aula__vagas-livres">{capacidade} vagas disponíveis</span>
          </div>
          <div className="card-aula__right">
            <span className="card-aula__alunos card-aula__alunos--livre">0/{capacidade}</span>
          </div>
        </div>
        <div className="card-aula__actions">
          <button type="button" className="card-aula__btn card-aula__btn--abrir" onClick={onAbrirTurma}>
            <span aria-hidden="true" className="material-icons-outlined">add</span> Abrir turma
          </button>
        </div>
      </div>
    );
  }

  const capEfetiva = aula?.capacidadeMaxima || capacidade;
  const totalEfetivo = aula?.vagasOcupadas ?? totalAlunos ?? aula?.alunos?.length ?? aula?.alunoIds?.length ?? 0;
  const ocupacao = resumoCapacidade(totalEfetivo, capEfetiva);
  const nomesAlunosTexto = aula?.alunos?.map((a) => {
    const base = a.nome || a.aluno_nome;
    if (!base) return '';
    const tipo = (a.tipoRecorrencia || a.tipo_recorrencia || '').toLowerCase();
    if (tipo === 'reposicao') return `${base} (Reposição)`;
    if (tipo === 'avulsa') return `${base} (Avulsa)`;
    return base;
  }).filter(Boolean).join(', ') ||
    (Array.isArray(aula?.alunosNomes) ? aula.alunosNomes.join(', ') : '');

  return (
    <div className={`card-aula card-aula--agendada ${ocupacao.lotada ? 'card-aula--lotada' : ''}`}>
      <div
        className="card-aula__top"
        onClick={onDetalhes}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onDetalhes?.()}
        aria-label={`Turma ${aula?.nome}. ${ocupacao.texto} alunos.`}
      >
        <div className="card-aula__icon-wrap card-aula__icon-wrap--agendada">
          <span aria-hidden="true" className="material-icons">event_note</span>
        </div>
        <div className="card-aula__info">
          <div className="card-aula__cabecalho-nome">
            <span className="card-aula__nome">{aula?.nome}</span>
            {ocupacao.lotada && (
              <span className="card-aula__tag-lotada" title="Capacidade máxima atingida">
                Lotada
              </span>
            )}
          </div>
          <span className="card-aula__horario">
            {aula?.horarioInicio} – {aula?.horarioFim}
            {aula?.frequencia ? ` · ${aula.frequencia}` : ''}
          </span>

          {aula?.professorNome && (
            <span className="card-aula__professor">
              <span aria-hidden="true" className="material-icons">person</span>
              Prof. {aula.professorNome}
            </span>
          )}

          {/* Exibição direta dos alunos matriculados */}
          {nomesAlunosTexto && (
            <div className="card-aula__alunos-lista" title={`Alunos: ${nomesAlunosTexto}`}>
              <span aria-hidden="true" className="material-icons card-aula__alunos-icone">groups</span>
              <span className="card-aula__alunos-nomes">{nomesAlunosTexto}</span>
            </div>
          )}
        </div>
        <div className="card-aula__right">
          <span className={`card-aula__alunos card-aula__alunos--ocupada ${ocupacao.lotada ? 'card-aula__alunos--lotada' : ''}`}>
            {ocupacao.texto}
            <small>{ocupacao.lotada ? 'Lotada' : `${ocupacao.vagas} ${ocupacao.vagas === 1 ? 'vaga' : 'vagas'}`}</small>
            <span aria-hidden="true" className="card-aula__barra">
              <span style={{ transform: `scaleX(${fracaoLotacao(ocupacao.total, ocupacao.capacidade)})` }} />
            </span>
          </span>
        </div>
      </div>
      <div className="card-aula__actions">
        {onFrequencia && (
          <button type="button" className="card-aula__btn" onClick={onFrequencia} title="Fazer chamada da turma">
            <span aria-hidden="true" className="material-icons-outlined">fact_check</span> Chamada
          </button>
        )}
        {onAlunos && (
          <button
            type="button"
            className="card-aula__btn card-aula__btn--alunos"
            onClick={onAlunos}
            title="Adicionar ou remover alunos desta turma"
          >
            <span aria-hidden="true" className="material-icons-outlined">person_add</span> Alunos
          </button>
        )}
        {onEditar && (
          <button type="button" className="card-aula__btn" onClick={onEditar} title="Editar informações da turma">
            <span aria-hidden="true" className="material-icons-outlined">edit</span> Editar
          </button>
        )}
        {onDetalhes && (
          <button type="button" className="card-aula__btn" onClick={onDetalhes} title="Ver detalhes completos da turma">
            <span aria-hidden="true" className="material-icons-outlined">visibility</span> Ver
          </button>
        )}
      </div>
    </div>
  );
}
