import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AlertasPlanos from '../../components/AlertasPlanos/AlertasPlanos';
import AppLayout from '../../components/AppLayout/AppLayout';
import ToastTemporizado from '../../components/Toast/ToastTemporizado';
import { idsRecemPagos } from '../../utils/movimento';
import BotaoPrimario, { BotaoOutline } from '../../components/BotaoPrimario/BotaoPrimario';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import Esqueleto from '../../components/Esqueleto/Esqueleto';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import PagamentoModal from '../../components/PagamentoModal/PagamentoModal';
import SelectFinanceiro from '../../components/PagamentoModal/SelectFinanceiro';
import PlanosAlunoModal from '../../components/PlanosAluno/PlanosAlunoModal';
import * as alunosService from '../../services/alunosService';
import * as financeiroService from '../../services/financeiroService';
import {
  adicionarMeses, centavosDe, formatarDataCivil, formatarMoeda,
  hojeEmSaoPaulo, mesAtualEmSaoPaulo, mesDaDataCivil, rotuloMes,
  valorParaApi, valorParaCampo,
} from '../../utils/financeiro';
import { isoToMaskedDate, maskedDateToISO } from '../../utils/inputMasks';
import { avisoInicioAjustado, pagaAdiantada, temPagamentoAnterior } from '../../utils/pagamentos';
import VisaoGeralFinanceiro from './VisaoGeralFinanceiro';
import './FinanceiroScreen.css';

const ABAS = [
  { id: 'resumo', label: 'Visão geral', icone: 'insights' },
  { id: 'mensalidades', label: 'Mensalidades', icone: 'request_quote' },
  { id: 'lancamentos', label: 'Entradas e saídas', icone: 'swap_vert' },
  { id: 'planos', label: 'Planos e vínculos', icone: 'loyalty' },
];

const STATUS_PAGAMENTO = {
  pendente: 'Pendente',
  parcial: 'Parcial',
  pago: 'Pago',
  vencido: 'Vencido',
};

function StatusPagamento({ status }) {
  const normalizado = STATUS_PAGAMENTO[status] ? status : 'pendente';
  return <span className={`financeiro-status financeiro-status--${normalizado}`}>{STATUS_PAGAMENTO[normalizado]}</span>;
}

function BadgeAtraso({ item }) {
  if (pagaAdiantada(item)) return <span className="financeiro-badge-atraso financeiro-badge-futura">Adiantado</span>;
  if (item.atraso_anterior !== true) return null;
  return <span className="financeiro-badge-atraso">Atrasado de {rotuloMes(mesDaDataCivil(item.competencia))}</span>;
}

export default function FinanceiroScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const alunoFiltro = searchParams.get('alunoId') || '';
  const envioPlanoRef = useRef(false);
  const consultaPlanoRef = useRef(0);
  const [aba, setAba] = useState(() => ABAS.some((item) => item.id === searchParams.get('aba')) ? searchParams.get('aba') : 'resumo');
  const [inicio, setInicio] = useState(mesAtualEmSaoPaulo);
  const [resumo, setResumo] = useState([]);
  const [resumoMeta, setResumoMeta] = useState(null);
  const [estadoResumo, setEstadoResumo] = useState('carregando');
  const [erroResumo, setErroResumo] = useState('');
  const [mensalidades, setMensalidades] = useState([]);
  const [estadoMensalidades, setEstadoMensalidades] = useState('carregando');
  // Linhas que acabaram de virar "pago" ganham a transição (comparação com a lista anterior).
  const [listaVista, setListaVista] = useState(mensalidades);
  const [recemPagas, setRecemPagas] = useState(() => new Set());
  if (listaVista !== mensalidades) {
    setListaVista(mensalidades);
    setRecemPagas(idsRecemPagos(listaVista, mensalidades));
  }
  const [erroMensalidades, setErroMensalidades] = useState('');
  const [lancamentos, setLancamentos] = useState([]);
  const [estadoLancamentos, setEstadoLancamentos] = useState('carregando');
  const [erroLancamentos, setErroLancamentos] = useState('');
  const [planos, setPlanos] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [estadoPlanos, setEstadoPlanos] = useState('carregando');
  const [erroPlanos, setErroPlanos] = useState('');
  const [buscaMensalidade, setBuscaMensalidade] = useState('');
  const [mesMensalidade, setMesMensalidade] = useState('todos');
  const [statusMensalidade, setStatusMensalidade] = useState('todos');
  const [tipoLancamento, setTipoLancamento] = useState('todos');
  const [feedback, setFeedback] = useState('');

  const [pagamento, setPagamento] = useState(null);

  const [modalLancamento, setModalLancamento] = useState(false);
  const [lancamentoEmEdicao, setLancamentoEmEdicao] = useState(null);
  const [formLancamento, setFormLancamento] = useState({ tipo: 'entrada', descricao: '', valor: '', dataPrevista: isoToMaskedDate(hojeEmSaoPaulo()) });
  const [erroLancamento, setErroLancamento] = useState('');
  const [salvandoLancamento, setSalvandoLancamento] = useState(false);
  const [lancamentoParaRealizar, setLancamentoParaRealizar] = useState(null);
  const [dataRealizacao, setDataRealizacao] = useState(isoToMaskedDate(hojeEmSaoPaulo()));

  const [lancamentoParaExcluir, setLancamentoParaExcluir] = useState(null);
  const [mensalidadeParaExcluir, setMensalidadeParaExcluir] = useState(null);
  const [salvandoExclusao, setSalvandoExclusao] = useState(false);
  const [erroExclusao, setErroExclusao] = useState('');

  const [modalPlano, setModalPlano] = useState(false);
  const [planoEmEdicao, setPlanoEmEdicao] = useState(null);
  const [consultandoPlano, setConsultandoPlano] = useState(false);
  const [planoCarregado, setPlanoCarregado] = useState(true);
  const [formPlano, setFormPlano] = useState({ nome: '', descricao: '', duracao: '1', valor: '', ativo: true });
  const [erroPlano, setErroPlano] = useState('');
  const [salvandoPlano, setSalvandoPlano] = useState(false);
  const [planoParaDesativar, setPlanoParaDesativar] = useState(null);
  const [alunoDosVinculos, setAlunoDosVinculos] = useState(null);
  const [alunoGestaoId, setAlunoGestaoId] = useState(alunoFiltro);

  const [modalVinculo, setModalVinculo] = useState(false);
  const [formVinculo, setFormVinculo] = useState({ alunoId: '', planoId: '', inicioMes: mesAtualEmSaoPaulo(), diaVencimento: '10' });
  const [erroVinculo, setErroVinculo] = useState('');
  const [avisoContrato, setAvisoContrato] = useState('');
  const [versaoAlertas, setVersaoAlertas] = useState(0);
  const [salvandoVinculo, setSalvandoVinculo] = useState(false);

  const carregarResumo = useCallback(async (isCurrent = () => true) => {
    setEstadoResumo('carregando');
    setErroResumo('');
    try {
      const resumoData = await financeiroService.buscarResumo(inicio);
      if (!isCurrent()) return;
      setResumo(Array.isArray(resumoData?.meses) ? resumoData.meses : []);
      setResumoMeta(resumoData || null);
      setEstadoResumo('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErroResumo(e.message || 'Não foi possível carregar o resumo financeiro.');
      setEstadoResumo('erro');
    }
  }, [inicio]);

  const carregarMensalidades = useCallback(async (isCurrent = () => true) => {
    setEstadoMensalidades('carregando');
    setErroMensalidades('');
    try {
      const mensalidadesData = await financeiroService.listarMensalidades({ inicio, meses: 4, incluirAtrasados: true });
      if (!isCurrent()) return;
      setMensalidades(Array.isArray(mensalidadesData?.mensalidades) ? mensalidadesData.mensalidades : []);
      setEstadoMensalidades('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErroMensalidades(e.message || 'Não foi possível carregar as mensalidades.');
      setEstadoMensalidades('erro');
    }
  }, [inicio]);

  const carregarLancamentos = useCallback(async (isCurrent = () => true) => {
    setEstadoLancamentos('carregando');
    setErroLancamentos('');
    try {
      const fim = `${adicionarMeses(inicio, 4)}-01`;
      const lancamentosData = await financeiroService.listarLancamentos({ inicio: `${inicio}-01`, fim });
      if (!isCurrent()) return;
      setLancamentos(Array.isArray(lancamentosData?.lancamentos) ? lancamentosData.lancamentos : []);
      setEstadoLancamentos('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErroLancamentos(e.message || 'Não foi possível carregar os lançamentos.');
      setEstadoLancamentos('erro');
    }
  }, [inicio]);

  const carregarPlanosEAlunos = useCallback(async (isCurrent = () => true) => {
    setEstadoPlanos('carregando');
    setErroPlanos('');
    try {
      const [planosData, alunosData] = await Promise.all([
        financeiroService.listarPlanos(),
        alunosService.listar(),
      ]);
      if (!isCurrent()) return;
      setPlanos(Array.isArray(planosData) ? planosData : []);
      setAlunos(Array.isArray(alunosData) ? alunosData : []);
      setEstadoPlanos('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErroPlanos(e.message || 'Não foi possível carregar planos e alunos.');
      setEstadoPlanos('erro');
    }
  }, []);

  const carregar = useCallback(async (isCurrent = () => true) => {
    await Promise.allSettled([
      carregarResumo(isCurrent),
      carregarMensalidades(isCurrent),
      carregarLancamentos(isCurrent),
      carregarPlanosEAlunos(isCurrent),
    ]);
  }, [carregarResumo, carregarMensalidades, carregarLancamentos, carregarPlanosEAlunos]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) carregar(() => active);
    });
    return () => { active = false; };
  }, [inicio, carregar]);

  useEffect(() => {
    const abaUrl = searchParams.get('aba');
    if (ABAS.some((item) => item.id === abaUrl)) {
      Promise.resolve().then(() => setAba(abaUrl));
    }
  }, [searchParams]);

  useEffect(() => {
    if (alunoFiltro) {
      Promise.resolve().then(() => setAlunoGestaoId(alunoFiltro));
    }
  }, [alunoFiltro]);

  const atualizarResumoEMensalidades = async () => {
    const [resumoData, mensalidadesData] = await Promise.all([
      financeiroService.buscarResumo(inicio),
      financeiroService.listarMensalidades({ inicio, meses: 4, incluirAtrasados: true }),
    ]);
    setResumo(Array.isArray(resumoData?.meses) ? resumoData.meses : []);
    setResumoMeta(resumoData || null);
    setEstadoResumo('sucesso');
    setErroResumo('');
    setMensalidades(Array.isArray(mensalidadesData?.mensalidades) ? mensalidadesData.mensalidades : []);
    setEstadoMensalidades('sucesso');
    setErroMensalidades('');
    // Pagamento, cancelamento ou renovação mudam os avisos do sino.
    window.dispatchEvent(new CustomEvent('fluire:avisos-desatualizados'));
  };

  const atualizarResumoELancamentos = async () => {
    const [resumoData, lancamentosData] = await Promise.all([
      financeiroService.buscarResumo(inicio),
      financeiroService.listarLancamentos({ inicio: `${inicio}-01`, fim: `${adicionarMeses(inicio, 4)}-01` }),
    ]);
    setResumo(Array.isArray(resumoData?.meses) ? resumoData.meses : []);
    setResumoMeta(resumoData || null);
    setEstadoResumo('sucesso');
    setErroResumo('');
    setLancamentos(Array.isArray(lancamentosData?.lancamentos) ? lancamentosData.lancamentos : []);
    setEstadoLancamentos('sucesso');
    setErroLancamentos('');
  };

  const mostrarFeedback = (mensagem) => setFeedback(mensagem);

  const mesesDisponiveis = useMemo(() => {
    if (resumo.length) return resumo.map((item) => item.mes);
    return Array.from({ length: 4 }, (_, indice) => adicionarMeses(inicio, indice));
  }, [inicio, resumo]);

  const mensalidadesFiltradas = useMemo(() => {
    const termo = buscaMensalidade.trim().toLocaleLowerCase('pt-BR');
    return mensalidades.filter((mensalidade) => {
      const combinaAluno = !alunoFiltro || String(mensalidade.aluno_id) === alunoFiltro;
      const combinaBusca = !termo || String(mensalidade.aluno_nome || '').toLocaleLowerCase('pt-BR').includes(termo);
      // Atrasados de meses anteriores continuam visíveis mesmo filtrando uma competência.
      const combinaMes = mesMensalidade === 'todos' || mensalidade.atraso_anterior === true || mesDaDataCivil(mensalidade.competencia) === mesMensalidade;
      const combinaStatus = statusMensalidade === 'todos' || mensalidade.status_pagamento === statusMensalidade;
      return combinaAluno && combinaBusca && combinaMes && combinaStatus;
    });
  }, [alunoFiltro, buscaMensalidade, mensalidades, mesMensalidade, statusMensalidade]);

  const lancamentosFiltrados = useMemo(() => (
    tipoLancamento === 'todos'
      ? lancamentos
      : lancamentos.filter((item) => item.tipo === tipoLancamento)
  ), [lancamentos, tipoLancamento]);

  const planosAtivos = useMemo(() => planos.filter((plano) => plano.ativo !== false && plano.ativo !== 0), [planos]);

  const nomeAlunoFiltro = useMemo(() => {
    if (!alunoFiltro) return '';
    const aluno = alunos.find((item) => String(item.id) === alunoFiltro);
    return aluno?.nome || `Aluno #${alunoFiltro}`;
  }, [alunoFiltro, alunos]);

  const nomeAlunoGestao = useMemo(() => {
    if (!alunoGestaoId) return '';
    const aluno = alunos.find((item) => String(item.id) === alunoGestaoId);
    return aluno?.nome || `Aluno #${alunoGestaoId}`;
  }, [alunoGestaoId, alunos]);

  const mudarAba = (novaAba) => {
    setAba(novaAba);
    const params = new URLSearchParams(searchParams);
    params.set('aba', novaAba);
    setSearchParams(params, { replace: true });
  };

  const limparFiltroAluno = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('alunoId');
    setSearchParams(params, { replace: true });
    setAlunoGestaoId('');
  };

  const abrirGestaoVinculos = () => {
    if (!alunoGestaoId) return;
    setAlunoDosVinculos({ id: alunoGestaoId, nome: nomeAlunoGestao });
  };

  // `alunoId: null` abre o modal com a escolha do aluno (inclusive quem não tem linha no período).
  const abrirPagamento = (mensalidade) => setPagamento(mensalidade
    ? { alunoId: mensalidade.aluno_id, alunoNome: mensalidade.aluno_nome, mensalidadeId: mensalidade.status_pagamento === 'pago' ? null : mensalidade.id }
    : { alunoId: alunoFiltro || null, alunoNome: nomeAlunoFiltro, mensalidadeId: null });

  const concluirPagamento = async ({ mensagem, aviso }) => {
    setAvisoContrato(aviso);
    setVersaoAlertas((versao) => versao + 1);
    try {
      await atualizarResumoEMensalidades();
      mostrarFeedback(`${mensagem} Dados financeiros atualizados.`);
    } catch {
      mostrarFeedback(`${mensagem} Recarregue a página para atualizar os valores.`);
    }
  };

  const abrirNovoLancamento = () => {
    setLancamentoEmEdicao(null);
    setFormLancamento({ tipo: 'entrada', descricao: '', valor: '', dataPrevista: isoToMaskedDate(hojeEmSaoPaulo()) });
    setErroLancamento('');
    setModalLancamento(true);
  };

  const abrirEdicaoLancamento = (item) => {
    setLancamentoEmEdicao(item.id);
    setFormLancamento({
      tipo: item.tipo,
      descricao: item.descricao,
      valor: valorParaCampo(item.valor),
      dataPrevista: isoToMaskedDate(item.data_prevista || item.realizado_em || hojeEmSaoPaulo()),
    });
    setErroLancamento('');
    setModalLancamento(true);
  };

  const abrirExclusaoLancamento = (item) => {
    setLancamentoParaExcluir(item);
    setErroExclusao('');
  };

  const confirmarExclusaoLancamento = async () => {
    if (!lancamentoParaExcluir || salvandoExclusao) return;
    setSalvandoExclusao(true);
    setErroExclusao('');
    try {
      await financeiroService.excluirLancamento(lancamentoParaExcluir.id);
      setLancamentoParaExcluir(null);
      await atualizarResumoELancamentos();
      mostrarFeedback('Lançamento excluído com sucesso.');
    } catch (e) {
      setErroExclusao(e.message || 'Não foi possível excluir o lançamento.');
    } finally {
      setSalvandoExclusao(false);
    }
  };

  const abrirExclusaoMensalidade = (item) => {
    setMensalidadeParaExcluir(item);
    setErroExclusao('');
  };

  const confirmarExclusaoMensalidade = async () => {
    if (!mensalidadeParaExcluir || salvandoExclusao) return;
    setSalvandoExclusao(true);
    setErroExclusao('');
    try {
      await financeiroService.excluirMensalidade(mensalidadeParaExcluir.id);
      setMensalidadeParaExcluir(null);
      await atualizarResumoEMensalidades();
      mostrarFeedback('Cobrança cancelada com sucesso.');
    } catch (e) {
      setErroExclusao(e.message || 'Não foi possível cancelar a cobrança.');
    } finally {
      setSalvandoExclusao(false);
    }
  };

  const salvarLancamento = async (evento) => {
    evento.preventDefault();
    if (salvandoLancamento) return;
    const valor = valorParaApi(formLancamento.valor);
    if (!valor || (centavosDe(valor) ?? 0) <= 0) {
      setErroLancamento('Informe um valor positivo com até duas casas decimais.');
      return;
    }

    setSalvandoLancamento(true);
    setErroLancamento('');
    const payload = {
      tipo: formLancamento.tipo,
      descricao: formLancamento.descricao.trim(),
      valor,
      data_prevista: maskedDateToISO(formLancamento.dataPrevista),
    };
    try {
      if (lancamentoEmEdicao != null) {
        await financeiroService.atualizarLancamento(lancamentoEmEdicao, payload);
      } else {
        await financeiroService.criarLancamento(payload);
      }
    } catch (e) {
      setErroLancamento(e.message || (lancamentoEmEdicao != null ? 'Não foi possível atualizar o lançamento.' : 'Não foi possível criar o lançamento.'));
      setSalvandoLancamento(false);
      return;
    }

    setModalLancamento(false);
    const eraEdicao = lancamentoEmEdicao != null;
    setLancamentoEmEdicao(null);
    setFormLancamento({ tipo: 'entrada', descricao: '', valor: '', dataPrevista: isoToMaskedDate(hojeEmSaoPaulo()) });
    try {
      await atualizarResumoELancamentos();
      mostrarFeedback(eraEdicao ? 'Lançamento atualizado com sucesso.' : 'Lançamento previsto criado com sucesso.');
    } catch {
      mostrarFeedback(eraEdicao ? 'Lançamento atualizado. Recarregue a página para atualizar a lista.' : 'Lançamento criado. Recarregue a página para atualizar a lista.');
    } finally {
      setSalvandoLancamento(false);
    }
  };

  const realizarLancamento = async (evento) => {
    evento.preventDefault();
    if (salvandoLancamento || !lancamentoParaRealizar) return;
    setSalvandoLancamento(true);
    setErroLancamento('');
    try {
      await financeiroService.realizarLancamento(lancamentoParaRealizar.id, { realizado_em: maskedDateToISO(dataRealizacao) });
    } catch (e) {
      setErroLancamento(e.message || 'Não foi possível realizar o lançamento.');
      setSalvandoLancamento(false);
      return;
    }

    setLancamentoParaRealizar(null);
    try {
      await atualizarResumoELancamentos();
      mostrarFeedback('Lançamento marcado como realizado.');
    } catch {
      mostrarFeedback('Lançamento realizado. Recarregue a página para atualizar a lista.');
    } finally {
      setSalvandoLancamento(false);
    }
  };

  const abrirNovoPlano = () => {
    consultaPlanoRef.current += 1;
    setPlanoEmEdicao(null);
    setConsultandoPlano(false);
    setPlanoCarregado(true);
    setFormPlano({ nome: '', descricao: '', duracao: '1', valor: '', ativo: true });
    setErroPlano('');
    setModalPlano(true);
  };

  const abrirEdicaoPlano = useCallback(async (planoId) => {
    const consulta = ++consultaPlanoRef.current;
    setPlanoEmEdicao(planoId);
    setErroPlano('');
    setPlanoCarregado(false);
    setConsultandoPlano(true);
    setModalPlano(true);
    try {
      const plano = await financeiroService.buscarPlano(planoId);
      if (consulta !== consultaPlanoRef.current) return;
      setFormPlano({ nome: plano.nome, descricao: plano.descricao || '', duracao: String(plano.duracao_meses), valor: valorParaCampo(plano.valor_ciclo), ativo: plano.ativo !== false && plano.ativo !== 0 });
      setPlanoCarregado(true);
    } catch (e) {
      if (consulta === consultaPlanoRef.current) setErroPlano(e.message || 'Não foi possível consultar o plano.');
    } finally {
      if (consulta === consultaPlanoRef.current) setConsultandoPlano(false);
    }
  }, []);

  const fecharPlano = () => {
    if (envioPlanoRef.current) return;
    consultaPlanoRef.current += 1;
    setModalPlano(false);
  };

  const atualizarCatalogo = async () => {
    const [planosData] = await Promise.all([
      financeiroService.listarPlanos(),
      atualizarResumoEMensalidades(),
    ]);
    setPlanos(Array.isArray(planosData) ? planosData : []);
    setVersaoAlertas((versao) => versao + 1);
  };

  const salvarPlano = async (evento) => {
    evento.preventDefault();
    if (envioPlanoRef.current || !planoCarregado || consultandoPlano) return;
    const valor = valorParaApi(formPlano.valor);
    const duracao = Number(formPlano.duracao);
    if (!formPlano.nome.trim()) {
      setErroPlano('Informe o nome do plano.');
      return;
    }
    if (!Number.isInteger(duracao) || duracao < 1 || duracao > 12) {
      setErroPlano('A duração deve ser de 1 a 12 meses.');
      return;
    }
    if (valor == null || centavosDe(valor) < 0 || centavosDe(valor) > 999999999999) {
      setErroPlano('Informe um valor de ciclo entre R$ 0,00 e R$ 9.999.999.999,99, com até duas casas decimais.');
      return;
    }

    envioPlanoRef.current = true;
    setSalvandoPlano(true);
    setErroPlano('');
    try {
      const payload = {
        nome: formPlano.nome.trim(),
        descricao: formPlano.descricao.trim() || null,
        duracao_meses: duracao,
        valor_ciclo: valor,
      };
      if (planoEmEdicao != null) await financeiroService.atualizarPlano(planoEmEdicao, { ...payload, ativo: formPlano.ativo });
      else await financeiroService.criarPlano(payload);
    } catch (e) {
      setErroPlano(e.message || 'Não foi possível salvar o plano.');
      envioPlanoRef.current = false;
      setSalvandoPlano(false);
      return;
    }

    setModalPlano(false);
    const mensagem = planoEmEdicao != null ? 'Plano atualizado.' : 'Plano criado.';
    try {
      await atualizarCatalogo();
      mostrarFeedback(mensagem);
    } catch {
      mostrarFeedback(`${mensagem} Recarregue a página para atualizar a lista.`);
    } finally {
      envioPlanoRef.current = false;
      setSalvandoPlano(false);
    }
  };

  const desativarPlano = async () => {
    if (!planoParaDesativar || envioPlanoRef.current) return;
    envioPlanoRef.current = true;
    setSalvandoPlano(true);
    setErroPlano('');
    try {
      await financeiroService.desativarPlano(planoParaDesativar.id);
    } catch (e) {
      setErroPlano(e.message || 'Não foi possível desativar o plano.');
      envioPlanoRef.current = false;
      setSalvandoPlano(false);
      return;
    }
    setPlanoParaDesativar(null);
    try {
      await atualizarCatalogo();
      mostrarFeedback('Plano desativado. Os contratos existentes foram preservados.');
    } catch {
      mostrarFeedback('Plano desativado. Recarregue a página para atualizar a lista.');
    } finally {
      envioPlanoRef.current = false;
      setSalvandoPlano(false);
    }
  };

  const abrirVinculo = () => {
    setErroVinculo('');
    setFormVinculo((atual) => ({
      ...atual,
      alunoId: atual.alunoId || String(alunos[0]?.id || ''),
      planoId: atual.planoId || String(planosAtivos[0]?.id || ''),
    }));
    setModalVinculo(true);
  };

  const salvarVinculo = async (evento) => {
    evento.preventDefault();
    if (salvandoVinculo) return;
    if (!formVinculo.alunoId || !formVinculo.planoId) {
      setErroVinculo('Selecione um aluno e um plano ativo.');
      return;
    }

    setSalvandoVinculo(true);
    setErroVinculo('');
    setAvisoContrato('');
    try {
      const contrato = await financeiroService.vincularPlano(formVinculo.alunoId, {
        plano_id: Number(formVinculo.planoId),
        inicio_em: `${formVinculo.inicioMes}-01`,
        dia_vencimento: Number(formVinculo.diaVencimento),
      });
      setAvisoContrato(avisoInicioAjustado(contrato));
      setVersaoAlertas((versao) => versao + 1);
    } catch (e) {
      setErroVinculo(e.message || 'Não foi possível vincular o plano.');
      setSalvandoVinculo(false);
      return;
    }

    setModalVinculo(false);
    try {
      await atualizarResumoEMensalidades();
      mostrarFeedback('Plano vinculado e mensalidades geradas.');
    } catch {
      mostrarFeedback('Plano vinculado. Recarregue a página para atualizar as mensalidades.');
    } finally {
      setSalvandoVinculo(false);
    }
  };

  const renderResumo = () => (
    <section className="financeiro-painel" role="tabpanel" id="painel-resumo" aria-labelledby="aba-resumo">
      <div className="financeiro-section-heading">
        <div>
          <span className="financeiro-section-heading__eyebrow">Painel executivo · Somente leitura</span>
          <h2>Visão geral financeira</h2>
          <p>Acompanhe entradas, saídas, projeções e resultados realizados do estúdio.</p>
        </div>
      </div>

      <VisaoGeralFinanceiro
        resumo={resumo}
        resumoMeta={resumoMeta}
        estadoResumo={estadoResumo}
        erroResumo={erroResumo}
        onTentarNovamenteResumo={() => carregarResumo()}
        lancamentos={lancamentos}
        estadoLancamentos={estadoLancamentos}
        erroLancamentos={erroLancamentos}
        onTentarNovamenteLancamentos={() => carregarLancamentos()}
        onNavegarAba={mudarAba}
      />
    </section>
  );

  const renderMensalidades = () => (
    <section className="financeiro-painel" role="tabpanel" id="painel-mensalidades" aria-labelledby="aba-mensalidades">
      <div className="financeiro-section-heading financeiro-section-heading--actions">
        <div>
          <span className="financeiro-section-heading__eyebrow">Cobranças por competência</span>
          <h2>Mensalidades</h2>
          <p>Filtre as cobranças e registre a baixa somente após conferir o comprovante.</p>
        </div>
        <button type="button" className="financeiro-btn-principal" onClick={() => abrirPagamento(null)}><span aria-hidden="true" className="material-icons">payments</span>Registrar pagamento</button>
      </div>

      {alunoFiltro && (
        <div className="financeiro-filtro-aluno" role="status">
          <span aria-hidden="true" className="material-icons-outlined">person</span>
          <p>Exibindo mensalidades de <strong>{nomeAlunoFiltro}</strong>.</p>
          <button type="button" className="financeiro-acao-link" onClick={limparFiltroAluno}>Ver todos os alunos</button>
        </div>
      )}

      <div className="financeiro-filtros financeiro-filtros--mensalidades">
        <label className="financeiro-busca">
          <span aria-hidden="true" className="material-icons">search</span>
          <input aria-label="Buscar mensalidade por aluno" placeholder="Buscar aluno..." value={buscaMensalidade} onChange={(evento) => setBuscaMensalidade(evento.target.value)} />
        </label>
        <SelectFinanceiro label="Competência" icone="calendar_month" value={mesMensalidade} onChange={(evento) => setMesMensalidade(evento.target.value)}>
          <option value="todos">Todos os meses</option>
          {mesesDisponiveis.map((mes) => <option key={mes} value={mes}>{rotuloMes(mes)}</option>)}
        </SelectFinanceiro>
        <SelectFinanceiro label="Situação" icone="filter_alt" value={statusMensalidade} onChange={(evento) => setStatusMensalidade(evento.target.value)}>
          <option value="todos">Todas</option>
          {Object.entries(STATUS_PAGAMENTO).map(([valor, label]) => <option key={valor} value={valor}>{label}</option>)}
        </SelectFinanceiro>
      </div>

      {estadoMensalidades === 'carregando' ? (
        <Esqueleto tipo="mensalidades" mensagem="Carregando mensalidades..." />
      ) : estadoMensalidades === 'erro' ? (
        <EstadoErro mensagem={erroMensalidades} onTentarNovamente={() => carregarMensalidades()} />
      ) : mensalidadesFiltradas.length === 0 ? (
        <EstadoVazio titulo="Nenhuma mensalidade encontrada" subtitulo="Ajuste os filtros ou vincule um plano a um aluno." icone="receipt_long" />
      ) : (
        <>
          <div className="financeiro-tabela-wrap financeiro-somente-desktop">
            <table className="financeiro-tabela">
              <thead><tr><th>Aluno e plano</th><th>Competência e vencimento</th><th>Saldo</th><th>Situação</th><th><span className="sr-only">Ação</span></th></tr></thead>
              <tbody>
                {mensalidadesFiltradas.map((item) => (
                  <tr key={item.id} className={recemPagas.has(item.id) ? 'financeiro-linha--recem-paga' : item.atraso_anterior ? 'financeiro-linha--atraso' : undefined}>
                    <td><strong>{item.aluno_nome}</strong><span>{item.plano_nome}</span></td>
                    <td>{rotuloMes(mesDaDataCivil(item.competencia))}<span className="financeiro-tabela-sub">Vence {formatarDataCivil(item.vencimento)}</span></td>
                    <td>
                      <strong>{formatarMoeda(item.saldo)}</strong>
                      <span className="financeiro-tabela-sub">{temPagamentoAnterior(item) ? 'Saldo restante · ' : ''}pago {formatarMoeda(item.valor_pago)} de {formatarMoeda(item.valor)}</span>
                    </td>
                    <td><div className="financeiro-situacao"><StatusPagamento status={item.status_pagamento} /><BadgeAtraso item={item} /></div></td>
                    <td>
                      <div className="financeiro-tabela-acoes">
                        {item.status_pagamento !== 'pago' && (centavosDe(item.saldo) ?? 0) > 0 && (
                          <button type="button" className="financeiro-acao-link" onClick={() => abrirPagamento(item)}>Registrar pagamento</button>
                        )}
                        {item.status_pagamento === 'pago' && (
                          <button type="button" className="financeiro-acao-link" aria-label={`Adiantar pagamento de ${item.aluno_nome}`} onClick={() => abrirPagamento(item)}>Adiantar</button>
                        )}
                        {item.status_pagamento !== 'pago' && (
                          <button type="button" className="financeiro-acao-link financeiro-acao-link--perigo" onClick={() => abrirExclusaoMensalidade(item)}>Cancelar cobrança</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="financeiro-lista-mobile">
            {mensalidadesFiltradas.map((item) => (
              <article className={`financeiro-item-card${recemPagas.has(item.id) ? ' financeiro-linha--recem-paga' : ''}`} key={item.id}>
                <header><div><h3>{item.aluno_nome}</h3><p>{item.plano_nome} · {rotuloMes(mesDaDataCivil(item.competencia))}</p></div><div className="financeiro-situacao"><StatusPagamento status={item.status_pagamento} /><BadgeAtraso item={item} /></div></header>
                <dl className="financeiro-item-card__grid">
                  <div><dt>Vencimento</dt><dd>{formatarDataCivil(item.vencimento)}</dd></div>
                  <div><dt>Valor</dt><dd>{formatarMoeda(item.valor)}</dd></div>
                  <div><dt>Pago</dt><dd>{formatarMoeda(item.valor_pago)}</dd></div>
                  <div><dt>{temPagamentoAnterior(item) ? 'Saldo restante' : 'Saldo'}</dt><dd><strong>{formatarMoeda(item.saldo)}</strong></dd></div>
                </dl>
                <div className="financeiro-item-card__acoes-wrap">
                  {item.status_pagamento !== 'pago' && (centavosDe(item.saldo) ?? 0) > 0 && (
                    <button type="button" className="financeiro-item-card__acao" onClick={() => abrirPagamento(item)}>Registrar pagamento</button>
                  )}
                  {item.status_pagamento === 'pago' && (
                    <button type="button" className="financeiro-item-card__acao" aria-label={`Adiantar pagamento de ${item.aluno_nome}`} onClick={() => abrirPagamento(item)}>Adiantar</button>
                  )}
                  {item.status_pagamento !== 'pago' && (
                    <button type="button" className="financeiro-item-card__acao financeiro-item-card__acao--perigo" onClick={() => abrirExclusaoMensalidade(item)}>Cancelar cobrança</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );

  const renderLancamentos = () => (
    <section className="financeiro-painel" role="tabpanel" id="painel-lancamentos" aria-labelledby="aba-lancamentos">
      <div className="financeiro-section-heading financeiro-section-heading--actions">
        <div>
          <span className="financeiro-section-heading__eyebrow">Movimentações avulsas</span>
          <h2>Entradas e saídas</h2>
          <p>Cadastre previsões e marque como realizado quando a movimentação acontecer.</p>
        </div>
        <button type="button" className="financeiro-btn-principal" onClick={abrirNovoLancamento}><span aria-hidden="true" className="material-icons">add</span>Novo lançamento</button>
      </div>

      <div className="financeiro-filtro-curto">
        <SelectFinanceiro label="Tipo" icone="swap_vert" value={tipoLancamento} onChange={(evento) => setTipoLancamento(evento.target.value)}>
          <option value="todos">Entradas e saídas</option><option value="entrada">Entradas</option><option value="saida">Saídas</option>
        </SelectFinanceiro>
      </div>

      {estadoLancamentos === 'carregando' ? (
        <Esqueleto tipo="lancamentos" mensagem="Carregando lançamentos..." />
      ) : estadoLancamentos === 'erro' ? (
        <EstadoErro mensagem={erroLancamentos} onTentarNovamente={() => carregarLancamentos()} />
      ) : lancamentosFiltrados.length === 0 ? (
        <EstadoVazio titulo="Nenhum lançamento no período" subtitulo="Crie uma entrada ou saída prevista para acompanhar o caixa." icone="swap_vert" onAcao={abrirNovoLancamento} textoAcao="Novo lançamento" />
      ) : (
        <div className="financeiro-lancamentos-lista">
          {lancamentosFiltrados.map((item) => (
            <article className={`financeiro-lancamento financeiro-lancamento--${item.tipo}`} key={item.id}>
              <div className="financeiro-lancamento__icone"><span aria-hidden="true" className="material-icons-outlined">{item.tipo === 'entrada' ? 'south_west' : 'north_east'}</span></div>
              <div className="financeiro-lancamento__info"><h3>{item.descricao}</h3><p>{item.situacao === 'realizado' ? `Realizado em ${formatarDataCivil(item.realizado_em)}` : `Previsto para ${formatarDataCivil(item.data_prevista)}`}</p></div>
              <div className="financeiro-lancamento__valor"><strong>{item.tipo === 'entrada' ? '+' : '−'} {formatarMoeda(item.valor)}</strong><span className={`financeiro-status financeiro-status--${item.situacao === 'realizado' ? 'pago' : 'pendente'}`}>{item.situacao === 'realizado' ? 'Realizado' : 'Previsto'}</span></div>
              <div className="financeiro-lancamento__acoes">
                {item.situacao === 'previsto' && (
                  <>
                    <button type="button" className="financeiro-acao-link" onClick={() => { setErroLancamento(''); setDataRealizacao(isoToMaskedDate(hojeEmSaoPaulo())); setLancamentoParaRealizar(item); }}>Marcar como realizado</button>
                    <button type="button" className="financeiro-acao-link" onClick={() => abrirEdicaoLancamento(item)}>Editar</button>
                  </>
                )}
                <button type="button" className="financeiro-acao-link financeiro-acao-link--perigo" onClick={() => abrirExclusaoLancamento(item)}>Excluir</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );

  const renderPlanos = () => (
    <section className="financeiro-painel" role="tabpanel" id="painel-planos" aria-labelledby="aba-planos">
      <div className="financeiro-section-heading financeiro-section-heading--actions">
        <div>
          <span className="financeiro-section-heading__eyebrow">Oferta e contratação</span>
          <h2>Planos e vínculos</h2>
          <p>O valor exibido corresponde ao ciclo inteiro, dividido entre as competências.</p>
        </div>
        <div className="financeiro-heading-actions">
          <button type="button" className="financeiro-btn-secundario" onClick={abrirVinculo}><span aria-hidden="true" className="material-icons-outlined">person_add</span>Vincular aluno</button>
          <button type="button" className="financeiro-btn-principal" onClick={() => { setErroPlano(''); abrirNovoPlano(); }}><span aria-hidden="true" className="material-icons">add</span>Novo plano</button>
        </div>
      </div>

      <div className="financeiro-vinculos-aluno">
        <SelectFinanceiro label="Gerenciar vínculos do aluno" icone="person" value={alunoGestaoId} onChange={(evento) => setAlunoGestaoId(evento.target.value)} disabled={!alunos.length}>
          <option value="">Selecione um aluno</option>
          {alunos.map((aluno) => <option key={aluno.id} value={aluno.id}>{aluno.nome}</option>)}
        </SelectFinanceiro>
        <button type="button" className="financeiro-btn-secundario" disabled={!alunoGestaoId} onClick={abrirGestaoVinculos}>
          <span aria-hidden="true" className="material-icons-outlined">tune</span>
          Abrir planos do aluno
        </button>
      </div>

      {estadoPlanos === 'carregando' ? (
        <Esqueleto tipo="planos" mensagem="Carregando planos..." />
      ) : estadoPlanos === 'erro' ? (
        <EstadoErro mensagem={erroPlanos} onTentarNovamente={() => carregarPlanosEAlunos()} />
      ) : planos.length === 0 ? (
        <EstadoVazio titulo="Nenhum plano cadastrado" subtitulo="Crie o primeiro plano para vinculá-lo aos alunos." icone="loyalty" onAcao={() => { setErroPlano(''); abrirNovoPlano(); }} textoAcao="Criar plano" />
      ) : (
        <div className="financeiro-planos-grid">
          {planos.map((plano) => (
            <article className={`financeiro-plano-card ${plano.ativo === false || plano.ativo === 0 ? 'financeiro-plano-card--inativo' : ''}`} key={plano.id}>
              <header><span className="financeiro-plano-card__icone material-icons-outlined" aria-hidden="true">loyalty</span><span className={`financeiro-status financeiro-status--${plano.ativo === false || plano.ativo === 0 ? 'vencido' : 'pago'}`}>{plano.ativo === false || plano.ativo === 0 ? 'Inativo' : 'Ativo'}</span></header>
              <h3>{plano.nome}</h3>
              <p>{plano.descricao || 'Plano sem descrição.'}</p>
              <div className="financeiro-plano-card__valor"><strong>{formatarMoeda(plano.valor_ciclo)}</strong><span>valor do ciclo inteiro</span></div>
              <footer><span>{plano.duracao_meses} {Number(plano.duracao_meses) === 1 ? 'mês' : 'meses'}</span><span>{formatarMoeda((centavosDe(plano.valor_ciclo) ?? 0) / Number(plano.duracao_meses || 1) / 100)} por mês, aproximadamente</span></footer>
              <div className="financeiro-plano-card__acoes">
                <button type="button" className="financeiro-acao-link" onClick={() => abrirEdicaoPlano(plano.id)}>Editar plano</button>
                {plano.ativo !== false && plano.ativo !== 0 && (
                  <button type="button" className="financeiro-acao-link financeiro-acao-link--perigo" onClick={() => { setErroPlano(''); setPlanoParaDesativar(plano); }}>Desativar</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );


  return (
    <AppLayout titulo="Gestão Financeira">
      {feedback && <ToastTemporizado key={feedback} duracao={3200} onFim={() => setFeedback('')} className="toast-sucesso financeiro-toast"><span aria-hidden="true" className="material-icons toast-sucesso__icone">check_circle</span><span className="toast-sucesso__texto">{feedback}</span></ToastTemporizado>}

      <div className="financeiro-page page-enter">
        <div className="financeiro-toolbar">
          <div><span className="financeiro-toolbar__label">Período de análise</span><strong>{rotuloMes(inicio)} a {rotuloMes(adicionarMeses(inicio, 3))}</strong></div>
          <label className="financeiro-mes-inicial"><span>Mês inicial</span><input type="month" value={inicio} onChange={(evento) => { if (!evento.target.value) return; setInicio(evento.target.value); setMesMensalidade('todos'); }} /></label>
        </div>

        <nav className="financeiro-tabs" role="tablist" aria-label="Seções da gestão financeira">
          {ABAS.map((item) => (
            <button key={item.id} id={`aba-${item.id}`} type="button" role="tab" aria-selected={aba === item.id} aria-controls={`painel-${item.id}`} className={`financeiro-tab ${aba === item.id ? 'financeiro-tab--ativa' : ''}`} onClick={() => mudarAba(item.id)}>
              <span aria-hidden="true" className="material-icons-outlined">{item.icone}</span><span>{item.label}</span>
            </button>
          ))}
        </nav>

        {avisoContrato && (
          <div className="financeiro-aviso-contrato" role="status">
            <p>{avisoContrato}</p>
            <button type="button" className="financeiro-acao-link" onClick={() => setAvisoContrato('')}>Entendi</button>
          </div>
        )}
        {aba === 'mensalidades' && <AlertasPlanos versao={versaoAlertas} onRenovado={atualizarResumoEMensalidades} />}
        {aba === 'resumo' && renderResumo()}
        {aba === 'mensalidades' && renderMensalidades()}
        {aba === 'lancamentos' && renderLancamentos()}
        {aba === 'planos' && renderPlanos()}
      </div>

      {pagamento && (
        <PagamentoModal
          alunoId={pagamento.alunoId}
          alunoNome={pagamento.alunoNome}
          alunos={alunos}
          mensalidadeInicialId={pagamento.mensalidadeId}
          onFechar={() => setPagamento(null)}
          onConcluido={concluirPagamento}
          onDesatualizado={atualizarResumoEMensalidades}
        />
      )}

      <ModalFormulario
        titulo={lancamentoEmEdicao != null ? 'Editar lançamento' : 'Novo lançamento previsto'}
        aberto={modalLancamento}
        ocupado={salvandoLancamento}
        onFechar={() => { if (!salvandoLancamento) { setModalLancamento(false); setLancamentoEmEdicao(null); } }}
        rodape={(
          <BotaoPrimario
            texto={lancamentoEmEdicao != null ? 'Salvar lançamento' : 'Criar lançamento'}
            tipo="submit"
            form="form-lancamento"
            icone={lancamentoEmEdicao != null ? 'save' : 'add'}
            carregando={salvandoLancamento}
          />
        )}
      >
        <form id="form-lancamento" className="financeiro-form" onSubmit={salvarLancamento}>
          <fieldset disabled={salvandoLancamento} className="form-fields">
            {erroLancamento && <p className="form-error" role="alert">{erroLancamento}</p>}
            <SelectFinanceiro label="Tipo" icone="swap_vert" value={formLancamento.tipo} onChange={(evento) => setFormLancamento((atual) => ({ ...atual, tipo: evento.target.value }))}><option value="entrada">Entrada</option><option value="saida">Saída</option></SelectFinanceiro>
            <InputPadrao label="Descrição" required value={formLancamento.descricao} onChange={(evento) => setFormLancamento((atual) => ({ ...atual, descricao: evento.target.value }))} icone="description" hint="Ex.: Aluguel do estúdio" />
            <InputPadrao label="Valor" required type="text" inputMode="decimal" value={formLancamento.valor} onChange={(evento) => setFormLancamento((atual) => ({ ...atual, valor: evento.target.value }))} icone="attach_money" hint="0,00" />
            <InputPadrao label="Data prevista" required value={formLancamento.dataPrevista} onChange={(evento) => setFormLancamento((atual) => ({ ...atual, dataPrevista: evento.target.value }))} icone="event" mask="data" />
          </fieldset>
        </form>
      </ModalFormulario>

      <ModalFormulario
        titulo="Excluir lançamento"
        aberto={Boolean(lancamentoParaExcluir)}
        ocupado={salvandoExclusao}
        onFechar={() => { if (!salvandoExclusao) setLancamentoParaExcluir(null); }}
        rodape={(
          <div className="financeiro-modal-actions">
            <BotaoOutline texto="Cancelar" disabled={salvandoExclusao} onClick={() => setLancamentoParaExcluir(null)} />
            <BotaoPrimario texto="Excluir lançamento" cor="erro" icone="delete" carregando={salvandoExclusao} onClick={confirmarExclusaoLancamento} />
          </div>
        )}
      >
        {lancamentoParaExcluir && (
          <div className="financeiro-form">
            {erroExclusao && <p className="form-error" role="alert">{erroExclusao}</p>}
            <div className="financeiro-info-box">
              <span aria-hidden="true" className="material-icons-outlined">warning</span>
              <p>Deseja realmente excluir o lançamento <strong>{lancamentoParaExcluir.descricao}</strong> de {formatarMoeda(lancamentoParaExcluir.valor)}? Esta ação não pode ser desfeita.</p>
            </div>
          </div>
        )}
      </ModalFormulario>

      <ModalFormulario
        titulo="Cancelar cobrança de mensalidade"
        aberto={Boolean(mensalidadeParaExcluir)}
        ocupado={salvandoExclusao}
        onFechar={() => { if (!salvandoExclusao) setMensalidadeParaExcluir(null); }}
        rodape={(
          <div className="financeiro-modal-actions">
            <BotaoOutline texto="Voltar" disabled={salvandoExclusao} onClick={() => setMensalidadeParaExcluir(null)} />
            <BotaoPrimario texto="Cancelar cobrança" cor="erro" icone="delete" carregando={salvandoExclusao} onClick={confirmarExclusaoMensalidade} />
          </div>
        )}
      >
        {mensalidadeParaExcluir && (
          <div className="financeiro-form">
            {erroExclusao && <p className="form-error" role="alert">{erroExclusao}</p>}
            <div className="financeiro-info-box">
              <span aria-hidden="true" className="material-icons-outlined">warning</span>
              <p>Deseja realmente cancelar a mensalidade de <strong>{mensalidadeParaExcluir.aluno_nome}</strong> referente a <strong>{rotuloMes(mesDaDataCivil(mensalidadeParaExcluir.competencia))}</strong> no valor de {formatarMoeda(mensalidadeParaExcluir.valor)}?</p>
            </div>
            <p className="financeiro-form-hint">Mensalidades com pagamentos já vinculados não podem ser excluídas.</p>
          </div>
        )}
      </ModalFormulario>

      <ModalFormulario titulo="Marcar como realizado" aberto={Boolean(lancamentoParaRealizar)} ocupado={salvandoLancamento} onFechar={() => setLancamentoParaRealizar(null)} rodape={<BotaoPrimario texto="Confirmar realização" tipo="submit" form="form-realizar-lancamento" icone="check" carregando={salvandoLancamento} />}>
        <form id="form-realizar-lancamento" className="financeiro-form" onSubmit={realizarLancamento}>
          <fieldset disabled={salvandoLancamento} className="form-fields">
            {erroLancamento && <p className="form-error" role="alert">{erroLancamento}</p>}
            {lancamentoParaRealizar && <div className="financeiro-aluno-selecionado"><span>{lancamentoParaRealizar.descricao}</span><strong>{formatarMoeda(lancamentoParaRealizar.valor)}</strong></div>}
            <InputPadrao label="Data da realização" required value={dataRealizacao} onChange={(evento) => setDataRealizacao(evento.target.value)} icone="event_available" mask="data" />
            <p className="financeiro-form-hint">A data não pode estar no futuro. Não há cancelamento ou estorno nesta versão da API.</p>
          </fieldset>
        </form>
      </ModalFormulario>

      <ModalFormulario
        titulo={planoEmEdicao != null ? 'Editar plano' : 'Novo plano'}
        aberto={modalPlano}
        ocupado={salvandoPlano || consultandoPlano}
        onFechar={fecharPlano}
        rodape={(
          <BotaoPrimario
            texto={planoEmEdicao != null ? 'Salvar plano' : 'Criar plano'}
            tipo="submit"
            form="form-plano"
            icone={planoEmEdicao != null ? 'save' : 'add'}
            carregando={salvandoPlano}
            disabled={!planoCarregado || consultandoPlano}
          />
        )}
      >
        {consultandoPlano ? (
          <EstadoCarregando mensagem="Consultando plano..." />
        ) : (
          <form id="form-plano" className="financeiro-form" onSubmit={salvarPlano}>
            <fieldset disabled={salvandoPlano || !planoCarregado} className="form-fields">
              {erroPlano && <p className="form-error" role="alert">{erroPlano}</p>}
              <InputPadrao label="Nome" required value={formPlano.nome} onChange={(evento) => setFormPlano((atual) => ({ ...atual, nome: evento.target.value }))} icone="loyalty" hint="Ex.: Trimestral" />
              <label className="financeiro-campo"><span className="financeiro-campo__label">Descrição (opcional)</span><textarea rows="3" maxLength="500" value={formPlano.descricao} onChange={(evento) => setFormPlano((atual) => ({ ...atual, descricao: evento.target.value }))} placeholder="O que está incluído no plano" /></label>
              <InputPadrao label="Duração em meses" required type="number" min="1" max="12" step="1" value={formPlano.duracao} onChange={(evento) => setFormPlano((atual) => ({ ...atual, duracao: evento.target.value }))} icone="calendar_month" />
              <InputPadrao label="Valor do ciclo inteiro" required type="text" inputMode="decimal" value={formPlano.valor} onChange={(evento) => setFormPlano((atual) => ({ ...atual, valor: evento.target.value }))} icone="attach_money" hint="0,00" />
              {planoEmEdicao != null && (
                <label className="financeiro-check">
                  <input type="checkbox" checked={formPlano.ativo} onChange={(evento) => setFormPlano((atual) => ({ ...atual, ativo: evento.target.checked }))} />
                  <span>Plano ativo no catálogo</span>
                </label>
              )}
              <p className="financeiro-form-hint">Este é o valor total do ciclo, não o valor de cada mensalidade. Alterações não mudam mensalidades já geradas.</p>
            </fieldset>
          </form>
        )}
      </ModalFormulario>

      <ModalFormulario
        titulo="Desativar plano"
        aberto={Boolean(planoParaDesativar)}
        ocupado={salvandoPlano}
        onFechar={() => { if (!salvandoPlano) setPlanoParaDesativar(null); }}
        rodape={(
          <div className="financeiro-modal-actions">
            <BotaoOutline texto="Manter ativo" disabled={salvandoPlano} onClick={() => setPlanoParaDesativar(null)} />
            <BotaoPrimario texto="Desativar plano" cor="erro" icone="block" carregando={salvandoPlano} onClick={desativarPlano} />
          </div>
        )}
      >
        {planoParaDesativar && (
          <div className="financeiro-form">
            {erroPlano && <p className="form-error" role="alert">{erroPlano}</p>}
            <div className="financeiro-info-box">
              <span aria-hidden="true" className="material-icons-outlined">info</span>
              <p>O plano <strong>{planoParaDesativar.nome}</strong> deixa de aparecer para novos vínculos. Contratos e mensalidades existentes são preservados.</p>
            </div>
          </div>
        )}
      </ModalFormulario>

      {alunoDosVinculos && (
        <PlanosAlunoModal
          alunoId={alunoDosVinculos.id}
          alunoNome={alunoDosVinculos.nome}
          onFechar={() => setAlunoDosVinculos(null)}
          onAtualizado={atualizarResumoEMensalidades}
        />
      )}

      <ModalFormulario titulo="Vincular aluno a um plano" aberto={modalVinculo} ocupado={salvandoVinculo} onFechar={() => setModalVinculo(false)} rodape={<BotaoPrimario texto="Criar vínculo" tipo="submit" form="form-vinculo" icone="link" carregando={salvandoVinculo} disabled={!alunos.length || !planosAtivos.length} />}>
        <form id="form-vinculo" className="financeiro-form" onSubmit={salvarVinculo}>
          <fieldset disabled={salvandoVinculo} className="form-fields">
            {erroVinculo && <p className="form-error" role="alert">{erroVinculo}</p>}
            {!alunos.length && <div className="financeiro-info-box"><span aria-hidden="true" className="material-icons-outlined">person_off</span><p>Cadastre um aluno antes de criar o vínculo.</p></div>}
            {!planosAtivos.length && <div className="financeiro-info-box"><span aria-hidden="true" className="material-icons-outlined">info</span><p>Crie um plano ativo antes de vincular um aluno.</p></div>}
            <SelectFinanceiro label="Aluno" icone="person" value={formVinculo.alunoId} onChange={(evento) => setFormVinculo((atual) => ({ ...atual, alunoId: evento.target.value }))} disabled={!alunos.length}>
              <option value="">Selecione</option>{alunos.map((aluno) => <option key={aluno.id} value={aluno.id}>{aluno.nome}</option>)}
            </SelectFinanceiro>
            <SelectFinanceiro label="Plano ativo" icone="loyalty" value={formVinculo.planoId} onChange={(evento) => setFormVinculo((atual) => ({ ...atual, planoId: evento.target.value }))} disabled={!planosAtivos.length}>
              <option value="">Selecione</option>{planosAtivos.map((plano) => <option key={plano.id} value={plano.id}>{plano.nome} · {formatarMoeda(plano.valor_ciclo)}</option>)}
            </SelectFinanceiro>
            <InputPadrao label="Início do ciclo" required type="month" value={formVinculo.inicioMes} onChange={(evento) => setFormVinculo((atual) => ({ ...atual, inicioMes: evento.target.value }))} icone="calendar_month" />
            <InputPadrao label="Dia do vencimento" required type="number" min="1" max="28" step="1" value={formVinculo.diaVencimento} onChange={(evento) => setFormVinculo((atual) => ({ ...atual, diaVencimento: evento.target.value }))} icone="event" />
            <p className="financeiro-form-hint">O ciclo sempre começa no primeiro dia do mês. Períodos sobrepostos serão rejeitados pela API.</p>
          </fieldset>
        </form>
      </ModalFormulario>
    </AppLayout>
  );
}
