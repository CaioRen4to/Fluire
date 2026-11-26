import { useId } from 'react';
import InputPadrao from '../InputPadrao/InputPadrao';
import { formatarMoeda } from '../../utils/financeiro.js';
import { DIA_VENCIMENTO_MAX, DIA_VENCIMENTO_MIN } from '../../utils/planoAluno.js';
import './PlanosAlunoModal.css';

/**
 * Campos de contratação de plano (plano ativo, mês de início e dia do vencimento).
 * Controlado: `valor` = { planoId, mes, dia } e `onAlterar(campo, valor)`.
 */
export default function SecaoPlanoAluno({
  planos,
  valor,
  onAlterar,
  min,
  max,
  obrigatorio = true,
  somenteInicio = false,
  detalhesAposEscolha = false,
  rotuloPlano = 'Plano',
  rotuloInicio = 'Mês de início',
}) {
  const selectId = useId();
  const escolhido = planos.find((plano) => String(plano.id) === valor.planoId);
  // No cadastro, mês e vencimento só aparecem depois que um plano é escolhido.
  const mostrarDetalhes = !detalhesAposEscolha || Boolean(valor.planoId);

  return (
    <>
      {!somenteInicio && (
        <div className="planos-aluno__campo">
          <label htmlFor={selectId}>{rotuloPlano}</label>
          <select id={selectId} value={valor.planoId} onChange={(e) => onAlterar('planoId', e.target.value)} required={obrigatorio}>
            <option value="">{obrigatorio ? 'Selecione um plano' : 'Sem plano por enquanto'}</option>
            {planos.map((plano) => <option key={plano.id} value={plano.id}>{plano.nome} · {formatarMoeda(plano.valor_ciclo)}</option>)}
          </select>
        </div>
      )}
      {escolhido && !somenteInicio && <p className="planos-aluno__ajuda">{formatarMoeda(escolhido.valor_ciclo)} pelo ciclo de {escolhido.duracao_meses} {Number(escolhido.duracao_meses) === 1 ? 'mês' : 'meses'}.</p>}
      {mostrarDetalhes && <InputPadrao label={rotuloInicio} type="month" value={valor.mes} min={min} max={max || undefined} required={obrigatorio} onChange={(e) => onAlterar('mes', e.target.value)} />}
      {mostrarDetalhes && !somenteInicio && <InputPadrao label="Dia do vencimento" type="number" min={DIA_VENCIMENTO_MIN} max={DIA_VENCIMENTO_MAX} step="1" value={valor.dia} required={obrigatorio} onChange={(e) => onAlterar('dia', e.target.value)} />}
    </>
  );
}
