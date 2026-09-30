import { inicial, frequenciaPercentual } from '../../utils';
import './CardAluno.css';

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export default function CardAluno({ aluno, onTap }) {
  const totalChamadas = (aluno.presencas || 0) + (aluno.faltas || 0);
  const pct = aluno.frequenciaPct !== undefined
    ? aluno.frequenciaPct
    : frequenciaPercentual(aluno.presencas || 0, aluno.faltas || 0);

  // Aluno considerado inativo se for explicitamente inativo ou se tiver chamadas e freq <= 50%
  const isAtivo = aluno.ativoCalculado !== undefined
    ? aluno.ativoCalculado
    : (aluno.ativo !== false && aluno.ativo !== 0 && !(totalChamadas > 0 && pct <= 50));

  const isBaixaFreq = (aluno.totalChamadas || totalChamadas) > 0 && pct <= 50;
  const financeiro = aluno.situacaoFinanceira || {
    codigo: 'indisponivel',
    rotulo: 'Indisponível',
    descricao: 'Situação não consultada',
    saldoVencidoCentavos: 0,
  };
  const detalheFinanceiro = financeiro.codigo === 'inadimplente'
    ? `${formatadorMoeda.format(financeiro.saldoVencidoCentavos / 100)} em atraso`
    : financeiro.descricao;

  return (
    <button type="button" className={`card-aluno card-aluno--${financeiro.codigo}`} onClick={onTap} aria-label={`Abrir cadastro de ${aluno.nome}`}>
      <div className="card-aluno__cabecalho">
        <div className="card-aluno__avatar-wrap">
          <div className="card-aluno__avatar">{inicial(aluno.nome)}</div>
          <span className={`card-aluno__finance-dot card-aluno__finance-dot--${financeiro.codigo}`} aria-hidden="true" />
        </div>
        <div className="card-aluno__info">
          <span className="card-aluno__nome">{aluno.nome}</span>
          <span className="card-aluno__detalhe">{aluno.email || aluno.telefone || '—'}</span>
        </div>
        <span aria-hidden="true" className="material-icons card-aluno__seta">chevron_right</span>
      </div>

      <div className="card-aluno__indicadores">
        <div className="card-aluno__indicador card-aluno__indicador--frequencia">
          <div className="card-aluno__indicador-topo">
            <span><span aria-hidden="true" className="material-icons-outlined">monitoring</span>Frequência</span>
            <strong className={isBaixaFreq ? 'card-aluno__pct--baixa' : ''}>{pct}%</strong>
          </div>
          <div className="card-aluno__barra" role="progressbar" aria-label={`Frequência de ${aluno.nome}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct}>
            <span className={isBaixaFreq ? 'card-aluno__barra-fill--baixa' : ''} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
          </div>
          <span className={`card-aluno__badge card-aluno__badge--${isAtivo ? 'ativo' : 'inativo'}`}>{isAtivo ? 'Ativo' : 'Inativo'}</span>
        </div>

        <div className={`card-aluno__indicador card-aluno__indicador--${financeiro.codigo}`}>
          <div className="card-aluno__indicador-topo">
            <span><span aria-hidden="true" className="material-icons-outlined">account_balance_wallet</span>Financeiro</span>
            <span aria-hidden="true" className="material-icons-outlined card-aluno__finance-icon">
              {financeiro.codigo === 'em-dia' ? 'verified' : financeiro.codigo === 'inadimplente' ? 'warning_amber' : financeiro.codigo === 'sem-plano' ? 'person_off' : 'cloud_off'}
            </span>
          </div>
          <strong className="card-aluno__finance-status">{financeiro.rotulo}</strong>
          <span className="card-aluno__finance-detail">{detalheFinanceiro}</span>
        </div>
      </div>
    </button>
  );
}
