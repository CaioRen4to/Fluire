import { useCallback, useId, useRef, useState } from 'react';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import InputPadrao from '../InputPadrao/InputPadrao';
import BotaoPrimario, { BotaoOutline, BotaoTexto } from '../BotaoPrimario/BotaoPrimario';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../EstadoVisual/EstadoVisual';
import useInitialLoad from '../../hooks/useInitialLoad';
import * as financeiroService from '../../services/financeiroService';
import {
  formatarDataCivil,
  formatarMoeda,
  limitesVinculo,
  mesAtualEmSaoPaulo,
  rotuloMes,
} from '../../utils/financeiro.js';
import './PlanosAlunoModal.css';

const SITUACOES = { ativo: 'Ativo', cancelado: 'Cancelado', encerrado: 'Encerrado', futuro: 'Agendado' };

export default function PlanosAlunoModal({ alunoId, alunoNome, onFechar, onAtualizado }) {
  const formId = useId();
  const selectId = useId();
  const emEnvio = useRef(false);
  const [vinculos, setVinculos] = useState([]);
  const [planos, setPlanos] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erroCarga, setErroCarga] = useState('');
  const [acao, setAcao] = useState(null);
  const [form, setForm] = useState({ planoId: '', mes: '', dia: '10', confirmado: false });
  const [erro, setErro] = useState('');
  const [feedback, setFeedback] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [resposta, catalogo] = await Promise.all([
        financeiroService.listarVinculos(alunoId),
        financeiroService.listarPlanos(),
      ]);
      if (!isCurrent()) return;
      setVinculos(Array.isArray(resposta?.planos) ? resposta.planos : []);
      setPlanos(Array.isArray(catalogo?.planos) ? catalogo.planos : Array.isArray(catalogo) ? catalogo : []);
      setEstado('sucesso');
      setErroCarga('');
      return true;
    } catch (e) {
      if (!isCurrent()) return;
      setErroCarga(e.message || 'Não foi possível consultar os planos deste aluno.');
      setEstado('erro');
      return false;
    }
  }, [alunoId]);

  useInitialLoad(carregar);

  const planosAtivos = planos.filter((plano) => plano.ativo !== false && plano.ativo !== 0);
  const mesAtual = mesAtualEmSaoPaulo();
  const limites = acao?.vinculo ? limitesVinculo(acao.vinculo, mesAtual) : { min: mesAtual, max: '', podeAlterar: true };
  const planoEscolhido = planosAtivos.find((plano) => String(plano.id) === form.planoId);
  const cancelar = acao?.tipo === 'cancelar';
  const trocar = acao?.tipo === 'trocar';

  const abrirFormulario = (tipo, vinculo = null) => {
    if (emEnvio.current) return;
    const intervalo = vinculo ? limitesVinculo(vinculo, mesAtual) : { min: mesAtual };
    setAcao({ tipo, vinculo });
    setForm({
      planoId: '',
      mes: intervalo.min,
      dia: String(vinculo?.dia_vencimento || 10),
      confirmado: false,
    });
    setErro('');
    setFeedback('');
  };

  const alterar = (campo, valor) => {
    setForm((atual) => ({ ...atual, [campo]: valor, confirmado: false }));
    setErro('');
  };

  const salvar = async (evento) => {
    evento.preventDefault();
    if (emEnvio.current || !acao) return;
    const intervalo = acao.vinculo ? limitesVinculo(acao.vinculo, mesAtualEmSaoPaulo()) : { min: mesAtualEmSaoPaulo(), max: '', podeAlterar: true };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(form.mes) || form.mes < intervalo.min || (intervalo.max && form.mes > intervalo.max) || !intervalo.podeAlterar) {
      setErro('Escolha um mês atual ou futuro dentro da vigência do vínculo.');
      return;
    }
    if (!cancelar && (!planoEscolhido || !Number.isInteger(Number(form.dia)) || Number(form.dia) < 1 || Number(form.dia) > 28)) {
      setErro('Selecione um plano ativo e um vencimento entre os dias 1 e 28.');
      return;
    }
    if ((cancelar || trocar) && !form.confirmado) {
      setErro('Confirme a alteração para continuar.');
      return;
    }

    emEnvio.current = true;
    setOcupado(true);
    setErro('');
    const dataInicio = `${form.mes}-01`;
    const payload = { plano_id: Number(form.planoId), inicio_em: dataInicio, dia_vencimento: Number(form.dia) };
    try {
      if (cancelar) await financeiroService.cancelarVinculo(alunoId, acao.vinculo.aluno_plano_id, dataInicio);
      else if (trocar) await financeiroService.trocarPlanoAluno(alunoId, acao.vinculo.aluno_plano_id, payload);
      else await financeiroService.vincularPlano(alunoId, payload);
    } catch (e) {
      setErro(e.message || 'Não foi possível salvar a alteração.');
      emEnvio.current = false;
      setOcupado(false);
      return;
    }

    // A operação já foi salva. Falhas de consulta não devem manter o formulário para reenvio.
    const mensagem = cancelar ? 'Vínculo cancelado.' : trocar ? 'Plano alterado.' : 'Plano vinculado.';
    setAcao(null);
    setEstado('carregando');
    setFeedback(mensagem);
    const resultados = await Promise.allSettled([carregar(), Promise.resolve().then(() => onAtualizado?.())]);
    if (resultados.some((resultado) => resultado.status === 'rejected' || resultado.value === false)) {
      setFeedback(`${mensagem} A alteração foi salva, mas parte dos dados não pôde ser atualizada. Consulte novamente para conferir.`);
    }
    emEnvio.current = false;
    setOcupado(false);
  };

  const tentarNovamente = () => {
    setEstado('carregando');
    carregar();
  };

  const titulo = cancelar ? 'Cancelar vínculo' : trocar ? 'Trocar plano' : acao ? 'Novo vínculo' : 'Planos do aluno';

  return (
    <ModalFormulario
      titulo={titulo}
      aberto
      ocupado={ocupado}
      onFechar={onFechar}
      rodape={acao ? (
        <div className="planos-aluno__rodape">
          <BotaoTexto texto="Voltar aos planos" disabled={ocupado} onClick={() => { setAcao(null); setErro(''); }} />
          <BotaoPrimario texto={cancelar ? 'Confirmar cancelamento' : trocar ? 'Confirmar troca' : 'Vincular plano'} cor={cancelar ? 'erro' : undefined} tipo="submit" form={formId} carregando={ocupado} disabled={!cancelar && !planosAtivos.length} />
        </div>
      ) : estado === 'sucesso' ? (
        <BotaoPrimario texto="Novo vínculo" icone="add" disabled={ocupado || !planosAtivos.length} onClick={() => abrirFormulario('novo')} />
      ) : null}
    >
      <div className="planos-aluno">
        <p className="planos-aluno__aluno"><span aria-hidden="true" className="material-icons-outlined">person</span>{alunoNome || `Aluno #${alunoId}`}</p>
        {feedback && <p className="planos-aluno__feedback" role="status">{feedback}</p>}
        {acao ? (
          <form id={formId} onSubmit={salvar}>
            <fieldset disabled={ocupado} className="form-fields planos-aluno__campos">
              {acao.vinculo && <p className="planos-aluno__contexto">Plano contratado: <strong>{acao.vinculo.plano_nome}</strong></p>}
              {!cancelar && (
                <div className="planos-aluno__campo">
                  <label htmlFor={selectId}>{trocar ? 'Novo plano' : 'Plano'}</label>
                  <select id={selectId} value={form.planoId} onChange={(e) => alterar('planoId', e.target.value)} required>
                    <option value="">Selecione um plano</option>
                    {planosAtivos.map((plano) => <option key={plano.id} value={plano.id}>{plano.nome} · {formatarMoeda(plano.valor_ciclo)}</option>)}
                  </select>
                </div>
              )}
              {planoEscolhido && !cancelar && <p className="planos-aluno__ajuda">{formatarMoeda(planoEscolhido.valor_ciclo)} pelo ciclo de {planoEscolhido.duracao_meses} {Number(planoEscolhido.duracao_meses) === 1 ? 'mês' : 'meses'}.</p>}
              <InputPadrao label={cancelar ? 'Cancelar a partir de' : trocar ? 'Trocar a partir de' : 'Mês de início'} type="month" value={form.mes} min={limites.min} max={limites.max || undefined} required onChange={(e) => alterar('mes', e.target.value)} />
              {!cancelar && <InputPadrao label="Dia do vencimento" type="number" min="1" max="28" step="1" value={form.dia} required onChange={(e) => alterar('dia', e.target.value)} />}
              {(cancelar || trocar) && (
                <div className="planos-aluno__confirmacao">
                  <p>{cancelar ? 'As mensalidades sem pagamento serão removidas a partir do mês escolhido.' : 'O novo plano passa a valer a partir do mês escolhido.'} Os meses anteriores permanecem no histórico.</p>
                  <label>
                    <input type="checkbox" required checked={form.confirmado} onChange={(e) => setForm((atual) => ({ ...atual, confirmado: e.target.checked }))} />
                    <span>Confirmo {cancelar ? 'o cancelamento' : 'a troca'} a partir de {rotuloMes(form.mes).toLowerCase()}.</span>
                  </label>
                </div>
              )}
              {erro && <p className="form-error" role="alert">{erro}</p>}
            </fieldset>
          </form>
        ) : estado === 'carregando' ? (
          <EstadoCarregando mensagem="Consultando planos..." />
        ) : estado === 'erro' ? (
          <EstadoErro mensagem={erroCarga} onTentarNovamente={tentarNovamente} />
        ) : (
          <>
            {!planosAtivos.length && <p className="planos-aluno__ajuda">Cadastre ou ative um plano no Financeiro para criar um novo vínculo.</p>}
            {vinculos.length === 0 ? <EstadoVazio titulo="Nenhum plano contratado" subtitulo="Vincule um plano para gerar as mensalidades deste aluno." icone="loyalty" /> : (
              <ul className="planos-aluno__lista">
                {vinculos.map((vinculo) => {
                  const podeAlterar = limitesVinculo(vinculo, mesAtual).podeAlterar;
                  return (
                    <li className="planos-aluno__vinculo" key={vinculo.aluno_plano_id}>
                      <div className="planos-aluno__topo">
                        <h3>{vinculo.plano_nome}</h3>
                        <span className={`planos-aluno__status${vinculo.situacao === 'ativo' ? ' planos-aluno__status--ativo' : ''}`}>{SITUACOES[vinculo.situacao] || vinculo.situacao || 'Histórico'}</span>
                      </div>
                      <p className="planos-aluno__periodo">{formatarDataCivil(vinculo.inicio_em)} até {vinculo.fim_em ? formatarDataCivil(vinculo.fim_em) : 'prazo indeterminado'}</p>
                      <dl className="planos-aluno__detalhes">
                        <div><dt>Valor do ciclo</dt><dd>{formatarMoeda(vinculo.valor_ciclo)}</dd></div>
                        <div><dt>Vencimento</dt><dd>Dia {vinculo.dia_vencimento}</dd></div>
                      </dl>
                      {podeAlterar && (
                        <div className="planos-aluno__acoes">
                          <BotaoOutline texto="Trocar plano" icone="swap_horiz" disabled={ocupado || !planosAtivos.length} onClick={() => abrirFormulario('trocar', vinculo)} />
                          <BotaoTexto texto="Cancelar vínculo" cor="erro" disabled={ocupado} onClick={() => abrirFormulario('cancelar', vinculo)} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </ModalFormulario>
  );
}
