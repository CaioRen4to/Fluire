import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import CardAluno from '../../components/CardAluno/CardAluno';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import BotaoPrimario from '../../components/BotaoPrimario/BotaoPrimario';
import * as alunosService from '../../services/alunosService';
import * as frequenciaService from '../../services/frequenciaService';
import * as financeiroService from '../../services/financeiroService';
import { frequenciaPercentual, hojeISO } from '../../utils';
import {
  iniciosJanelasFinanceiras,
  removerMensalidadesDuplicadas,
  situacaoFinanceiraDoAluno,
} from '../../utils/situacaoFinanceira.js';
import './AlunosScreen.css';

const FILTROS = [
  { id: 'todos', label: 'Todos', icone: 'group' },
  { id: 'ativo', label: 'Ativos', icone: 'trending_up' },
  { id: 'inativo', label: 'Inativos', icone: 'trending_down' },
  { id: 'em-dia', label: 'Em dia', icone: 'verified' },
  { id: 'inadimplente', label: 'Inadimplentes', icone: 'priority_high' },
  { id: 'sem-plano', label: 'Sem plano', icone: 'person_off' },
];

const FINANCEIRO_INDISPONIVEL = {
  codigo: 'indisponivel',
  rotulo: 'Indisponível',
  descricao: 'Não foi possível consultar agora',
  quantidadeVencidas: 0,
  saldoVencidoCentavos: 0,
};

export default function AlunosScreen() {
  const [alunos, setAlunos] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [financeiroDisponivel, setFinanceiroDisponivel] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');
  const navigate = useNavigate();

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const referencia = hojeISO();
      const consultaFinanceira = Promise.all(
        iniciosJanelasFinanceiras(referencia).map((inicio) => (
          financeiroService.listarMensalidades({ inicio, meses: 4 })
        )),
      ).then(removerMensalidadesDuplicadas).catch(() => null);

      const [data, todasFreqs, mensalidades] = await Promise.all([
        alunosService.listar(),
        frequenciaService.listar().catch(() => []),
        consultaFinanceira,
      ]);
      if (!isCurrent()) return;

      const consultaFinanceiraDisponivel = Array.isArray(mensalidades);

      const alunosComMetricas = (Array.isArray(data) ? data : []).map((aluno) => {
        const freqsDoAluno = (Array.isArray(todasFreqs) ? todasFreqs : []).filter(
          (f) => f && String(f.alunoId) === String(aluno.id)
        );
        const presencasReais = freqsDoAluno.filter((f) => f.presente === 1 || f.presente === true).length;
        const faltasReais = freqsDoAluno.filter((f) => f.presente === 0 || f.presente === false).length;

        const presencas = Math.max(aluno.presencas || 0, presencasReais);
        const faltas = Math.max(aluno.faltas || 0, faltasReais);
        const totalChamadas = presencas + faltas;
        const pct = totalChamadas > 0 ? frequenciaPercentual(presencas, faltas) : (aluno.frequencia || 0);

        // Aluno pode ser considerado inativo se explicitamente inativo ou se possui chamadas e freq <= 50%
        const isInativo = (aluno.ativo === false || aluno.ativo === 0) || (totalChamadas > 0 && pct <= 50);

        return {
          ...aluno,
          presencas,
          faltas,
          totalChamadas,
          frequenciaPct: pct,
          ativoCalculado: !isInativo,
          situacaoFinanceira: consultaFinanceiraDisponivel
            ? situacaoFinanceiraDoAluno(mensalidades, aluno.id, referencia)
            : FINANCEIRO_INDISPONIVEL,
        };
      });

      setAlunos(alunosComMetricas);
      setFinanceiroDisponivel(consultaFinanceiraDisponivel);
      setEstado(alunosComMetricas.length === 0 ? 'vazio' : 'sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const filtrados = alunos.filter((aluno) => {
    const combinaBusca = !termo
      || String(aluno.nome || '').toLocaleLowerCase('pt-BR').includes(termo)
      || String(aluno.email || '').toLocaleLowerCase('pt-BR').includes(termo);
    const ativo = aluno.ativoCalculado !== undefined
      ? aluno.ativoCalculado
      : aluno.ativo === true || aluno.ativo === 1;
    const combinaFiltro = filtro === 'todos'
      || (filtro === 'ativo' && ativo)
      || (filtro === 'inativo' && !ativo)
      || aluno.situacaoFinanceira?.codigo === filtro;
    return combinaBusca && combinaFiltro;
  });

  const total = alunos.length;
  const ativos = alunos.filter((a) => a.ativoCalculado !== undefined ? a.ativoCalculado : (a.ativo === true || a.ativo === 1)).length;
  const emDia = alunos.filter((a) => a.situacaoFinanceira?.codigo === 'em-dia').length;
  const inadimplentes = alunos.filter((a) => a.situacaoFinanceira?.codigo === 'inadimplente').length;
  const semPlano = alunos.filter((a) => a.situacaoFinanceira?.codigo === 'sem-plano').length;

  const totaisPorFiltro = {
    todos: total,
    ativo: ativos,
    inativo: total - ativos,
    'em-dia': emDia,
    inadimplente: inadimplentes,
    'sem-plano': semPlano,
  };

  const handleCriar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroFormulario('');
    setSalvando(true);
    try {
      await alunosService.criar({ nome, email, telefone });
      setModalOpen(false);
      setNome(''); setEmail(''); setTelefone('');
      carregar();
    } catch (e) { setErroFormulario(e.message || 'Não foi possível salvar. Tente novamente.'); }
    setSalvando(false);
  };

  const conteudo = () => {
    if (estado === 'carregando') return <EstadoCarregando mensagem="Carregando alunos..." />;
    if (estado === 'erro') return <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />;
    if (estado === 'vazio') return <EstadoVazio titulo="Nenhum aluno cadastrado" subtitulo="Cadastre o primeiro aluno para começar" onAcao={() => setModalOpen(true)} textoAcao="Novo aluno" />;
    if (filtrados.length === 0) return <EstadoVazio titulo="Nenhum resultado" subtitulo="Ajuste a busca ou os filtros selecionados" icone="search_off" />;
    return (
      <div className="alunos-list">
        {filtrados.map((aluno, i) => (
          <div key={aluno.id || i} className="fade-slide-up" style={{ animationDelay: `${i * 30}ms` }}>
            <CardAluno aluno={aluno} onTap={() => navigate(`/alunos/${aluno.id}`)} />
          </div>
        ))}
      </div>
    );
  };

  return (
    <AppLayout titulo="Alunos">
      <section className="alunos-resumo" aria-label="Resumo dos alunos">
        <button type="button" className={`alunos-resumo-item alunos-resumo-item--total${filtro === 'todos' ? ' alunos-resumo-item--selecionado' : ''}`} onClick={() => setFiltro('todos')} aria-pressed={filtro === 'todos'}>
          <span aria-hidden="true" className="material-icons-outlined alunos-resumo-icon">groups</span><span><strong>{total}</strong><small>Total de alunos</small></span>
        </button>
        <button type="button" className={`alunos-resumo-item alunos-resumo-item--ativo${filtro === 'ativo' ? ' alunos-resumo-item--selecionado' : ''}`} onClick={() => setFiltro('ativo')} aria-pressed={filtro === 'ativo'}>
          <span aria-hidden="true" className="material-icons-outlined alunos-resumo-icon">trending_up</span><span><strong>{ativos}</strong><small>Frequência ativa</small></span>
        </button>
        <button type="button" className={`alunos-resumo-item alunos-resumo-item--inativo${filtro === 'inativo' ? ' alunos-resumo-item--selecionado' : ''}`} onClick={() => setFiltro('inativo')} aria-pressed={filtro === 'inativo'}>
          <span aria-hidden="true" className="material-icons-outlined alunos-resumo-icon">trending_down</span><span><strong>{total - ativos}</strong><small>Frequência baixa</small></span>
        </button>
        <button type="button" className={`alunos-resumo-item alunos-resumo-item--em-dia${filtro === 'em-dia' ? ' alunos-resumo-item--selecionado' : ''}`} onClick={() => setFiltro('em-dia')} aria-pressed={filtro === 'em-dia'}>
          <span aria-hidden="true" className="material-icons-outlined alunos-resumo-icon">verified</span><span><strong>{emDia}</strong><small>Financeiro em dia</small></span>
        </button>
        <button type="button" className={`alunos-resumo-item alunos-resumo-item--inadimplente${filtro === 'inadimplente' ? ' alunos-resumo-item--selecionado' : ''}`} onClick={() => setFiltro('inadimplente')} aria-pressed={filtro === 'inadimplente'}>
          <span aria-hidden="true" className="material-icons-outlined alunos-resumo-icon">priority_high</span><span><strong>{inadimplentes}</strong><small>Inadimplentes</small></span>
        </button>
      </section>

      {!financeiroDisponivel && estado === 'sucesso' && (
        <div className="alunos-alerta" role="status">
          <span aria-hidden="true" className="material-icons-outlined">cloud_off</span>
          <div><strong>Situação financeira indisponível</strong><span>Os dados de frequência continuam atualizados. Tente recarregar em alguns instantes.</span></div>
          <button type="button" onClick={recarregar}>Tentar novamente</button>
        </div>
      )}

      <section className="alunos-controles" aria-label="Busca e filtros">
        <div className="alunos-controles-topo">
          <label className="alunos-search">
            <span aria-hidden="true" className="material-icons alunos-search-icon">search</span>
            <input aria-label="Buscar aluno por nome ou e-mail" className="alunos-search-input" placeholder="Buscar por nome ou e-mail" value={busca} onChange={(e) => setBusca(e.target.value)} />
            {busca && <button type="button" className="alunos-search-clear" aria-label="Limpar busca" onClick={() => setBusca('')}><span aria-hidden="true" className="material-icons">close</span></button>}
          </label>
          {estado !== 'vazio' && (
            <button type="button" className="alunos-novo" onClick={() => setModalOpen(true)}>
              <span aria-hidden="true" className="material-icons">person_add</span>
              <span className="alunos-novo-texto">Novo aluno</span>
            </button>
          )}
        </div>
        <div className="alunos-filtros" aria-label="Filtrar alunos">
          {FILTROS.map((item) => (
            <button key={item.id} type="button" className={`alunos-filtro${filtro === item.id ? ' alunos-filtro--ativo' : ''}`} onClick={() => setFiltro(item.id)} aria-pressed={filtro === item.id} disabled={item.id !== 'todos' && totaisPorFiltro[item.id] === 0}>
              <span aria-hidden="true" className="material-icons-outlined">{item.icone}</span>
              <span>{item.label}</span>
              <strong>{totaisPorFiltro[item.id]}</strong>
            </button>
          ))}
        </div>
        <div className="alunos-lista-cabecalho">
          <div><strong>{filtrados.length}</strong> {filtrados.length === 1 ? 'aluno encontrado' : 'alunos encontrados'}</div>
          <span><span aria-hidden="true" className="material-icons-outlined">info</span> Inadimplência considera mensalidades vencidas com saldo.</span>
        </div>
      </section>
      {conteudo()}
      <ModalFormulario
        titulo="Novo Aluno"
        aberto={modalOpen}
        ocupado={salvando}
        onFechar={() => setModalOpen(false)}
        rodape={<BotaoPrimario texto="Salvar" tipo="submit" form="form-novo-aluno" carregando={salvando} />}
      >
        <form id="form-novo-aluno" onSubmit={handleCriar} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <InputPadrao label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} icone="person" />
          <InputPadrao label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} icone="mail" keyboardType="email" />
          <InputPadrao label="Telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} icone="phone" />
          </fieldset>
        </form>
      </ModalFormulario>
    </AppLayout>
  );
}
