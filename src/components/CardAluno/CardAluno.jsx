import { inicial, frequenciaPercentual } from '../../utils';
import './CardAluno.css';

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

  return (
    <div className="card-aluno" onClick={onTap}>
      <div className="card-aluno__avatar">{inicial(aluno.nome)}</div>
      <div className="card-aluno__info">
        <span className="card-aluno__nome">{aluno.nome}</span>
        <span className="card-aluno__detalhe">
          {aluno.modalidade || aluno.email || aluno.telefone || '—'}
        </span>
      </div>
      <div className="card-aluno__freq">
        <span className={`card-aluno__pct ${isBaixaFreq ? 'card-aluno__pct--baixa' : ''}`}>{pct}%</span>
        <div className={`card-aluno__status ${!isAtivo ? 'card-aluno__status--inativo' : ''}`}>
          {!isAtivo ? 'Inativo' : 'Ativo'}
        </div>
      </div>
    </div>
  );
}
