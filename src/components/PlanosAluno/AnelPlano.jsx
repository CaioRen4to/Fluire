import { useEffect, useState } from 'react';
import * as financeiroService from '../../services/financeiroService';
import { formatarDataCivil, hojeEmSaoPaulo } from '../../utils/financeiro';
import { progressoDoPlano } from '../../utils/polimento';
import './AnelPlano.css';

export function AnelPlano({ vinculo }) {
  const progresso = vinculo && progressoDoPlano(vinculo.inicio_em, vinculo.fim_em, hojeEmSaoPaulo());
  if (!progresso) return null;
  const { percentual, situacao } = progresso;
  return (
    <div className="anel-plano">
      <div className="anel-plano__grafico" role="progressbar" aria-label={`Período do plano ${vinculo.plano_nome || ''}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual} aria-valuetext={`${percentual}% decorrido. ${situacao}.`}>
        <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false">
          <circle cx="22" cy="22" r="19" />
          {percentual > 0 && <circle cx="22" cy="22" r="19" pathLength="100" className="anel-plano__avanco" style={{ strokeDashoffset: 100 - percentual }} />}
        </svg>
        <strong aria-hidden="true">{percentual}%</strong>
      </div>
      <p><strong>{situacao}</strong><span>Período do plano até {formatarDataCivil(vinculo.fim_em)}</span></p>
    </div>
  );
}

/**
 * Anel do vínculo ativo na ficha do aluno. Monte somente para quem pode ver o financeiro.
 * `versao` muda quando a ficha recarrega os dados financeiros.
 */
export default function AnelPlanoDoAluno({ alunoId, versao }) {
  const [vinculo, setVinculo] = useState(null);
  useEffect(() => {
    let ativo = true;
    financeiroService.listarVinculos(alunoId)
      .then((resposta) => { if (ativo) setVinculo((resposta?.planos || []).find((item) => item.situacao === 'ativo') || null); })
      .catch(() => { if (ativo) setVinculo(null); });
    return () => { ativo = false; };
  }, [alunoId, versao]);
  return <AnelPlano vinculo={vinculo} />;
}
