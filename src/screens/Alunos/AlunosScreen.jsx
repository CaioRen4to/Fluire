import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import { useAuth } from '../../hooks/useAuth';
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
import { validarEmail, validarTelefone } from '../../utils/validacoes.js';
import './AlunosScreen.css';

const FINANCEIRO_INDISPONIVEL = {
  codigo: 'indisponivel',
  rotulo: 'Indisponível',
  descricao: 'Não foi possível consultar agora',
  quantidadeVencidas: 0,
  saldoVencidoCentavos: 0,
};

export default function AlunosScreen() {
  const { usuario } = useAuth();
  const isProfessor = String(usuario?.perfil || '').toLowerCase() === 'professor';
  const [alunos, setAlunos] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [busca, setBusca] = useState('');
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
      const consultaFinanceira = isProfessor
        ? Promise.resolve(null)
        : Promise.all(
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

      const consultaFinanceiraDisponivel = isProfessor || Array.isArray(mensalidades);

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
          situacaoFinanceira: !isProfessor && consultaFinanceiraDisponivel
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
  }, [isProfessor]);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const filtrados = alunos.filter((aluno) => (
    !termo
      || String(aluno.nome || '').toLocaleLowerCase('pt-BR').includes(termo)
      || String(aluno.email || '').toLocaleLowerCase('pt-BR').includes(termo)
      || String(aluno.telefone || '').toLocaleLowerCase('pt-BR').includes(termo)
  ));

  const erroEmail = validarEmail(email);
  const erroTelefone = validarTelefone(telefone);
  const formularioInvalido = Boolean(erroEmail || erroTelefone);

  const handleCriar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    if (formularioInvalido) {
      setErroFormulario(erroEmail || erroTelefone);
      return;
    }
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
    if (filtrados.length === 0) return <EstadoVazio titulo="Nenhum resultado" subtitulo="Tente buscar por outro nome, e-mail ou telefone" icone="search_off" />;
    return (
      <div className="alunos-list">
        {filtrados.map((aluno, i) => (
          <div key={aluno.id || i} className="fade-slide-up" style={{ animationDelay: `${i * 30}ms` }}>
            <CardAluno aluno={aluno} ocultarFinanceiro={isProfessor} onTap={() => navigate(`/alunos/${aluno.id}`)} />
          </div>
        ))}
      </div>
    );
  };

  return (
    <AppLayout titulo="Alunos">
      <section className="alunos-controles" aria-label="Busca e cadastro de alunos">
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
        <div className="alunos-lista-cabecalho">
          <div><strong>{filtrados.length}</strong> {filtrados.length === 1 ? 'aluno encontrado' : 'alunos encontrados'}</div>
        </div>
      </section>

      {!financeiroDisponivel && estado === 'sucesso' && (
        <div className="alunos-alerta" role="status">
          <span aria-hidden="true" className="material-icons-outlined">cloud_off</span>
          <div><strong>Situação financeira indisponível</strong><span>Os dados de frequência continuam atualizados. Tente recarregar em alguns instantes.</span></div>
          <button type="button" onClick={recarregar}>Tentar novamente</button>
        </div>
      )}
      {conteudo()}
      <ModalFormulario
        titulo="Novo Aluno"
        aberto={modalOpen}
        ocupado={salvando}
        onFechar={() => setModalOpen(false)}
        rodape={<BotaoPrimario texto="Salvar" tipo="submit" form="form-novo-aluno" carregando={salvando} disabled={formularioInvalido} />}
      >
        <form id="form-novo-aluno" onSubmit={handleCriar} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <InputPadrao label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} icone="person" />
          <InputPadrao label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} icone="mail" keyboardType="email" erro={erroEmail} />
          <InputPadrao label="Telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} icone="phone" mask="telefone" erro={erroTelefone} />
          </fieldset>
        </form>
      </ModalFormulario>
    </AppLayout>
  );
}
