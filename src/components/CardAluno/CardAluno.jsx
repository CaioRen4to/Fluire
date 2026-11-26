import { inicial, frequenciaPercentual } from '../../utils';
import './CardAluno.css';

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export default function CardAluno({ aluno, onTap, ocultarFinanceiro = false }) {
  const totalChamadas = (aluno.presencas || 0) + (aluno.faltas || 0);
  const pct = aluno.frequenciaPct !== undefined
    ? aluno.frequenciaPct
    : frequenciaPercentual(aluno.presencas || 0, aluno.faltas || 0);

  // Aluno considerado inativo se for explicitamente inativo ou se tiver chamadas e freq <= 50%
  const isAtivo = aluno.ativoCalculado !== undefined
    ? aluno.ativoCalculado
    : (aluno.ativo !== false && aluno.ativo !== 0 && !(totalChamadas > 0 && pct <= 50));

  const financeiro = aluno.situacaoFinanceira || {
    codigo: 'indisponivel',
    rotulo: 'Indisponível',
    descricao: 'Situação não consultada',
    saldoVencidoCentavos: 0,
  };
  const detalheFinanceiro = financeiro.codigo === 'inadimplente'
    ? `${formatadorMoeda.format(financeiro.saldoVencidoCentavos / 100)} em atraso`
    : financeiro.descricao;
  const contato = [aluno.email, aluno.telefone].filter(Boolean).join(' · ') || 'Contato não informado';
  const iconeFinanceiro = financeiro.codigo === 'em-dia'
    ? 'verified'
    : financeiro.codigo === 'inadimplente'
      ? 'warning_amber'
      : financeiro.codigo === 'sem-plano' ? 'person_off' : 'cloud_off';

  return (
    <button type="button" className={`card-aluno${ocultarFinanceiro ? '' : ` card-aluno--${financeiro.codigo}`}`} onClick={onTap} aria-label={`Abrir cadastro de ${aluno.nome}`}>
      <div className="card-aluno__avatar">{inicial(aluno.nome)}</div>

      <div className="card-aluno__info">
        <span className="card-aluno__nome">{aluno.nome}</span>
        <span className="card-aluno__detalhe">{contato}</span>
        <div className="card-aluno__status-lista">
          <span className={`card-aluno__status card-aluno__status--${isAtivo ? 'ativo' : 'inativo'}`} title={`Frequência de ${pct}%`}>
            <span aria-hidden="true" className="material-icons-outlined">{isAtivo ? 'trending_up' : 'trending_down'}</span>
            {isAtivo ? 'Ativo' : 'Inativo'} · {pct}%
          </span>
          {!ocultarFinanceiro && (
            <span className={`card-aluno__status card-aluno__status--${financeiro.codigo}`} title={`Financeiro: ${financeiro.rotulo}. ${detalheFinanceiro}`}>
              <span aria-hidden="true" className="material-icons-outlined">{iconeFinanceiro}</span>
              {financeiro.rotulo}{financeiro.codigo === 'inadimplente' ? ` · ${formatadorMoeda.format(financeiro.saldoVencidoCentavos / 100)}` : ''}
            </span>
          )}
        </div>
      </div>

      <span aria-hidden="true" className="material-icons card-aluno__seta">chevron_right</span>
    </button>
  );
}
