import { useCallback, useEffect, useRef, useState } from 'react';
import BotaoPrimario, { BotaoOutline } from '../BotaoPrimario/BotaoPrimario';
import { EstadoCarregando, EstadoErro } from '../EstadoVisual/EstadoVisual';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import ConfirmacaoSucesso from '../ConfirmacaoSucesso/ConfirmacaoSucesso';
import { ESPERA_CHECK_MS } from '../../utils/movimento';
import * as financeiroService from '../../services/financeiroService';
import { formatarDataCivil, formatarMoeda, hojeEmSaoPaulo, mesDaDataCivil, rotuloMes } from '../../utils/financeiro';
import {
  avisoInicioAjustado, gerarUuidV4, limitesRecebimento, mensagemErroAdiantamento, mensagemErroPagamento,
  montarPayloadPagamento, montarRenovacaoComPagamento, previsaoProximoCiclo, problemaNaRenovacaoPaga,
  problemaNaRespostaDePagamento, resultadoIncerto, situacaoDoUltimoVinculo, somarSaldos, temPagamentoAnterior,
  validarRecebidoEm,
} from '../../utils/pagamentos';
import SelectFinanceiro from './SelectFinanceiro';
// O modal reaproveita os estilos de formulário do Financeiro também na ficha do aluno.
import '../../screens/Financeiro/FinanceiroScreen.css';
import './PagamentoModal.css';

const AVISO_INCERTO = 'Não foi possível confirmar o resultado. Tente de novo nesta mesma janela: o reenvio não cobra duas vezes. Se fechar, confira as mensalidades antes de repetir.';

function Selos({ item }) {
  return (
    <>
      {(item.atraso_anterior === true || item.status_pagamento === 'vencido') && (
        <span className="financeiro-badge-atraso">Atrasado de {rotuloMes(mesDaDataCivil(item.competencia))}</span>
      )}
      {item.futura === true && <span className="financeiro-badge-atraso financeiro-badge-futura">Futura</span>}
    </>
  );
}

/**
 * Registrar ou adiantar pagamento de um aluno (somente gestão: quem monta já conferiu a permissão).
 * Sem `alunoId`, pede o aluno em `alunos`. `onConcluido({ mensagem, aviso })` roda após o sucesso;
 * `onDesatualizado` roda quando o servidor indica que os dados mudaram.
 */
export default function PagamentoModal({ alunoId, alunoNome, alunos = [], mensalidadeInicialId, onFechar, onConcluido, onDesatualizado }) {
  const [escolhido, setEscolhido] = useState(() => (alunoId != null ? String(alunoId) : ''));
  const nome = alunoNome || alunos.find((item) => String(item.id) === escolhido)?.nome || `Aluno #${escolhido}`;

  const [dados, setDados] = useState(null);
  const [erroCarga, setErroCarga] = useState('');
  const [selecionadas, setSelecionadas] = useState({});
  const [meio, setMeio] = useState('pix');
  const [recebidoEm, setRecebidoEm] = useState(hojeEmSaoPaulo);
  const [observacao, setObservacao] = useState('');
  const [quitar, setQuitar] = useState('primeira');
  const [etapa, setEtapa] = useState('formulario');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [sucesso, setSucesso] = useState('');
  const emEnvio = useRef(false);
  const consulta = useRef(0);
  const montado = useRef(true);
  const esperaCheck = useRef(null);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      clearTimeout(esperaCheck.current);
    };
  }, []);
  // Uma chave por abertura e por operação: retentativas e duplo clique reenviam a mesma.
  const [chaves] = useState(() => ({ parcelas: gerarUuidV4(), renovacao: gerarUuidV4() }));

  const carregar = useCallback(async (id, inicialId) => {
    consulta.current += 1;
    const atual = consulta.current;
    try {
      const resposta = await financeiroService.listarMensalidadesAbertasAluno(id);
      if (atual !== consulta.current) return;
      const lista = Array.isArray(resposta?.mensalidades) ? resposta.mensalidades : [];
      setDados({ mensalidades: lista, ultimoVinculo: resposta?.ultimo_vinculo || null });
      setSelecionadas((anteriores) => {
        if (Object.values(anteriores).some(Boolean)) return anteriores;
        const inicial = lista.find((item) => String(item.id) === String(inicialId)) || lista[0];
        return inicial ? { [inicial.id]: true } : {};
      });
      setErroCarga('');
    } catch (e) {
      if (atual === consulta.current) setErroCarga(e.message || 'Não foi possível consultar as mensalidades em aberto.');
    }
  }, []);

  useEffect(() => {
    if (!escolhido) return undefined;
    Promise.resolve().then(() => carregar(escolhido, mensalidadeInicialId));
    return () => { consulta.current += 1; };
  }, [escolhido, mensalidadeInicialId, carregar]);

  const trocarAluno = (id) => {
    setDados(null);
    setSelecionadas({});
    setErro('');
    setErroCarga('');
    setEscolhido(id);
  };

  const abertas = dados?.mensalidades || [];
  const marcadas = abertas.filter((item) => selecionadas[item.id]);
  const total = somarSaldos(marcadas);
  const vinculo = dados?.ultimoVinculo;
  const podeRenovar = Boolean(dados) && !abertas.length && situacaoDoUltimoVinculo(vinculo) === '';
  const previsao = podeRenovar ? previsaoProximoCiclo(vinculo, quitar) : null;
  const modo = !dados ? 'carregando' : abertas.length ? 'parcelas' : podeRenovar ? 'renovacao' : 'orientacao';

  const fechar = () => { if (!emEnvio.current) onFechar(); };

  const validar = () => {
    if (modo === 'parcelas' && !marcadas.length) return 'Selecione ao menos uma mensalidade.';
    return validarRecebidoEm(recebidoEm);
  };

  const revisar = (evento) => {
    evento.preventDefault();
    const mensagem = validar();
    setErro(mensagem);
    if (!mensagem) setEtapa('confirmacao');
  };

  const enviar = async (operacao, mensagemDeErro) => {
    if (emEnvio.current) return;
    const invalido = validar();
    if (invalido) {
      setErro(invalido);
      setEtapa('formulario');
      return;
    }
    emEnvio.current = true;
    setSalvando(true);
    setErro('');
    try {
      const resultado = await operacao();
      // A API confirmou (e a resposta foi conferida): só agora o check aparece.
      setSucesso(resultado.mensagem);
      const espera = new Promise((resolve) => { esperaCheck.current = setTimeout(resolve, ESPERA_CHECK_MS); });
      await Promise.all([onConcluido?.(resultado), espera]);
      emEnvio.current = false;
      // Desmontado no meio da espera (navegação): ninguém para fechar.
      if (montado.current) onFechar();
    } catch (e) {
      setSucesso('');
      setErro(resultadoIncerto(e) ? `${mensagemDeErro(e)} ${AVISO_INCERTO}` : mensagemDeErro(e));
      // Conflito: os dados mudaram no servidor. Atualiza o modal e a tela de trás.
      if (e.status === 409) {
        setEtapa('formulario');
        await Promise.allSettled([carregar(escolhido), Promise.resolve().then(() => onDesatualizado?.())]);
      }
      emEnvio.current = false;
      setSalvando(false);
    }
  };

  const confirmarParcelas = () => enviar(async () => {
    const recibo = await financeiroService.registrarPagamento(escolhido, montarPayloadPagamento({
      meio, mensalidades: marcadas, observacao, recebidoEm,
    }), { idempotencyKey: chaves.parcelas });
    const problema = problemaNaRespostaDePagamento(recibo);
    if (problema) throw Object.assign(new Error(problema), { status: 409 });
    return { mensagem: 'Pagamento registrado.', aviso: '' };
  }, mensagemErroPagamento);

  const renovarEQuitar = (evento) => {
    evento.preventDefault();
    enviar(async () => {
      const contrato = await financeiroService.renovarPlanoAluno(
        escolhido,
        vinculo.aluno_plano_id ?? vinculo.id,
        montarRenovacaoComPagamento({ meio, recebidoEm, observacao, quitar: previsao.quitar }),
        { idempotencyKey: chaves.renovacao },
      );
      const problema = problemaNaRenovacaoPaga(contrato);
      if (problema) throw Object.assign(new Error(problema), { status: 409 });
      return { mensagem: 'Plano renovado e pagamento confirmado.', aviso: avisoInicioAjustado(contrato) };
    }, mensagemErroAdiantamento);
  };

  const camposRecebimento = (
    <>
      <SelectFinanceiro label="Meio de pagamento" icone="payments" value={meio} onChange={(evento) => setMeio(evento.target.value)}>
        <option value="pix">PIX</option><option value="boleto">Boleto</option><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option><option value="outro">Outro</option>
      </SelectFinanceiro>
      <label className="financeiro-campo">
        <span className="financeiro-campo__label">Data de recebimento (opcional)</span>
        <input type="date" value={recebidoEm} {...limitesRecebimento()} onChange={(evento) => setRecebidoEm(evento.target.value)} />
      </label>
    </>
  );
  const campoObservacao = (
    <label className="financeiro-campo"><span className="financeiro-campo__label">Observação (opcional)</span><textarea rows="3" maxLength="500" value={observacao} onChange={(evento) => setObservacao(evento.target.value)} placeholder="Informações para conferência interna" /></label>
  );
  const alerta = erro && <p className="form-error" role="alert">{erro}</p>;

  let rodape;
  if (modo === 'parcelas' && etapa === 'formulario') rodape = <BotaoPrimario texto="Revisar pagamento" tipo="submit" form="form-pagamento" icone="arrow_forward" />;
  else if (modo === 'parcelas') rodape = <div className="financeiro-modal-actions"><BotaoOutline texto="Voltar" disabled={salvando} onClick={() => setEtapa('formulario')} /><BotaoPrimario texto="Confirmar baixa" icone="check" carregando={salvando} onClick={confirmarParcelas} /></div>;
  else if (modo === 'renovacao') rodape = <BotaoPrimario texto="Renovar e quitar" tipo="submit" form="form-adiantamento" icone="autorenew" carregando={salvando} />;
  else rodape = <BotaoOutline texto="Fechar" onClick={fechar} />;

  return (
    <ModalFormulario
      titulo={modo === 'renovacao' ? 'Pagar próximo ciclo adiantado' : etapa === 'confirmacao' ? 'Confirmar pagamento' : 'Registrar pagamento'}
      aberto
      ocupado={salvando}
      onFechar={fechar}
      rodape={sucesso ? null : rodape}
    >
      {sucesso ? <ConfirmacaoSucesso mensagem={sucesso} /> : (
      <div className="financeiro-form pagamento-modal">
        {alunoId == null && (
          <SelectFinanceiro label="Aluno" icone="person" value={escolhido} disabled={salvando} onChange={(evento) => trocarAluno(evento.target.value)}>
            <option value="">Selecione o aluno</option>
            {alunos.map((item) => <option key={item.id} value={String(item.id)}>{item.nome}</option>)}
          </SelectFinanceiro>
        )}
        {alunoId != null && <div className="financeiro-aluno-selecionado"><span>Aluno</span><strong>{nome}</strong></div>}
        {alerta}

        {escolhido && modo === 'carregando' && (erroCarga
          ? <EstadoErro mensagem={erroCarga} onTentarNovamente={() => { setErroCarga(''); carregar(escolhido, mensalidadeInicialId); }} />
          : <EstadoCarregando mensagem="Consultando mensalidades em aberto..." />)}

        {modo === 'parcelas' && etapa === 'formulario' && (
          <form id="form-pagamento" className="financeiro-form" onSubmit={revisar}>
            <fieldset disabled={salvando} className="form-fields">
              <div className="financeiro-info-box"><span aria-hidden="true" className="material-icons-outlined">verified_user</span><p>Confira o comprovante antes de continuar. Esta tela apenas registra a baixa; ela não processa o pagamento.</p></div>
              {camposRecebimento}
              <div className="financeiro-alocacoes">
                <div><h3>Mensalidades a quitar</h3><p>Cada mensalidade é quitada pelo saldo integral. Parcelas futuras podem ser adiantadas.</p></div>
                {abertas.map((item) => {
                  const marcada = Boolean(selecionadas[item.id]);
                  return (
                    <div className={`financeiro-alocacao ${marcada ? 'financeiro-alocacao--selecionada' : ''}`} key={item.id}>
                      <label><input type="checkbox" checked={marcada} onChange={() => setSelecionadas((atual) => ({ ...atual, [item.id]: !atual[item.id] }))} /><span><strong>{rotuloMes(mesDaDataCivil(item.competencia))}</strong><small>Vence {formatarDataCivil(item.vencimento)}</small><Selos item={item} /></span></label>
                      <span className="financeiro-alocacao__valor"><small>{temPagamentoAnterior(item) ? 'Saldo restante' : 'Saldo'}</small><strong>{formatarMoeda(item.saldo)}</strong></span>
                    </div>
                  );
                })}
              </div>
              <div className="financeiro-total" role="status"><span>Valor total</span><strong>{formatarMoeda(total)}</strong></div>
              {campoObservacao}
            </fieldset>
          </form>
        )}

        {modo === 'parcelas' && etapa === 'confirmacao' && (
          <div className="financeiro-confirmacao">
            <div className="financeiro-confirmacao__icone"><span aria-hidden="true" className="material-icons-outlined">fact_check</span></div>
            <h3>Revise antes de registrar</h3>
            <p>A API registrará este pagamento imediatamente como confirmado.</p>
            <dl><div><dt>Aluno</dt><dd>{nome}</dd></div><div><dt>Meio</dt><dd>{meio.toUpperCase()}</dd></div><div><dt>Recebido em</dt><dd>{recebidoEm ? formatarDataCivil(recebidoEm) : 'Agora'}</dd></div><div><dt>Valor total</dt><dd>{formatarMoeda(total)}</dd></div></dl>
            <div className="financeiro-confirmacao__itens">
              {marcadas.map((item) => <div key={item.id}><span>{rotuloMes(mesDaDataCivil(item.competencia))}</span><strong>{formatarMoeda(item.saldo)}</strong></div>)}
            </div>
          </div>
        )}

        {modo === 'renovacao' && (
          <form id="form-adiantamento" className="financeiro-form" onSubmit={renovarEQuitar}>
            <fieldset disabled={salvando} className="form-fields">
              <section className="pagamento-modal__ciclo" aria-label="Próximo ciclo">
                <p>Não há parcelas em aberto. Para receber adiantado, o plano é renovado e já quitado.</p>
                <dl>
                  <div><dt>Plano</dt><dd>{vinculo.plano_nome}</dd></div>
                  <div><dt>Ciclo atual termina em</dt><dd>{formatarDataCivil(vinculo.fim_em)}</dd></div>
                  <div><dt>Valor do ciclo (atual)</dt><dd>{formatarMoeda(vinculo.valor_ciclo)}</dd></div>
                  <div><dt>Competência prevista</dt><dd>{rotuloMes(mesDaDataCivil(previsao.competencia))}</dd></div>
                  <div><dt>Vencimento previsto</dt><dd>{formatarDataCivil(previsao.vencimento)}</dd></div>
                </dl>
              </section>
              {previsao.duracao > 1 && (
                <SelectFinanceiro label="O que quitar" icone="checklist" value={quitar} onChange={(evento) => setQuitar(evento.target.value)}>
                  <option value="primeira">Apenas a 1ª parcela</option>
                  <option value="todas">Ciclo inteiro ({previsao.duracao} parcelas)</option>
                </SelectFinanceiro>
              )}
              <div className="financeiro-total" role="status"><span>Valor previsto a receber</span><strong>{formatarMoeda(previsao.valor)}</strong></div>
              {camposRecebimento}
              {campoObservacao}
              <p className="pagamento-modal__nota">Datas e valores são previstos; o sistema confirma ao renovar. Confira o comprovante antes de continuar.</p>
            </fieldset>
          </form>
        )}

        {modo === 'orientacao' && (
          <div className="pagamento-modal__ciclo" role="status">
            <p><strong>Não há parcelas em aberto para este aluno.</strong></p>
            <p>{situacaoDoUltimoVinculo(vinculo)}</p>
          </div>
        )}
      </div>
      )}
    </ModalFormulario>
  );
}
