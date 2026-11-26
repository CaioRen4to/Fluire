import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import { useAuth } from '../../hooks/useAuth';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro, EstadoVazio } from '../../components/EstadoVisual/EstadoVisual';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import BotaoPrimario from '../../components/BotaoPrimario/BotaoPrimario';
import * as usuariosService from '../../services/usuariosService';
import * as aulasService from '../../services/aulasService';
import { hojeISO, inicial } from '../../utils';
import { aulaNaData, formatarDataAula } from '../../utils/dataAula.js';
import './ProfessoresScreen.css';

const normalizarBusca = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rotuloPerfil = (perfil) => {
  const valor = String(perfil || '').toLowerCase();
  if (valor === 'admin') return 'Administrador';
  if (valor === 'dev') return 'Desenvolvedor';
  return 'Professor';
};

export default function ProfessoresScreen() {
  const { usuario: usuarioLogado } = useAuth();
  // Hierarquia (Sprint 2): só dev cria ou altera admins; admin gerencia professores.
  const perfisCriaveis = usuariosService.perfisCriaveisPor(usuarioLogado?.perfil);
  const podeCriarAdmin = perfisCriaveis.includes('admin');
  const [professores, setProfessores] = useState([]);
  const [usuariosAdmin, setUsuariosAdmin] = useState([]);
  const [aulas, setAulas] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [busca, setBusca] = useState('');

  // Modal dedicado de Cadastro de Professor (sempre perfil = 'professor')
  const [modalProfOpen, setModalProfOpen] = useState(false);
  const [nomeProf, setNomeProf] = useState('');
  const [emailProf, setEmailProf] = useState('');
  const [senhaProf, setSenhaProf] = useState('');
  const [salvandoProf, setSalvandoProf] = useState(false);
  const [erroFormularioProf, setErroFormularioProf] = useState('');

  // Modal separado de Gerenciamento de Usuários (Admin / Professor e visualização de Dev)
  const [modalGestaoOpen, setModalGestaoOpen] = useState(false);
  const [nomeAdmin, setNomeAdmin] = useState('');
  const [emailAdmin, setEmailAdmin] = useState('');
  const [senhaAdmin, setSenhaAdmin] = useState('');
  const [perfilNovoAdmin, setPerfilNovoAdmin] = useState('admin');
  const [salvandoAdmin, setSalvandoAdmin] = useState(false);
  const [erroFormularioAdmin, setErroFormularioAdmin] = useState('');

  const [alterandoId, setAlterandoId] = useState(null);
  const [erroPerfil, setErroPerfil] = useState('');
  const navigate = useNavigate();

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      const [profs, todosUsuarios, aulasData] = await Promise.all([
        usuariosService.listar(),
        usuariosService.listarUsuariosAdmin().catch(() => []),
        aulasService.listar(),
      ]);
      if (!isCurrent()) return;
      setProfessores(profs);
      setUsuariosAdmin(todosUsuarios.length > 0 ? todosUsuarios : profs);
      setAulas(aulasData);
      setErro(null);
      setEstado(profs.length === 0 ? 'vazio' : 'sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message);
      setEstado('erro');
    }
  }, []);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const abrirModalNovoProfessor = () => {
    setNomeProf('');
    setEmailProf('');
    setSenhaProf('');
    setErroFormularioProf('');
    setModalProfOpen(true);
  };

  const abrirModalGestaoUsuarios = () => {
    setNomeAdmin('');
    setEmailAdmin('');
    setSenhaAdmin('');
    setPerfilNovoAdmin(perfisCriaveis[0]);
    setErroFormularioAdmin('');
    setErroPerfil('');
    setModalGestaoOpen(true);
  };

  const handleCadastrarProfessor = async (e) => {
    e.preventDefault();
    if (salvandoProf) return;
    const validacao = usuariosService.validarCadastroProfessor({
      nome: nomeProf,
      email: emailProf,
      senha: senhaProf,
    });
    if (!validacao.valido) {
      setErroFormularioProf(validacao.erro);
      return;
    }
    setErroFormularioProf('');
    setSalvandoProf(true);
    try {
      await usuariosService.cadastrarProfessor({
        nome: validacao.nome,
        email: validacao.email,
        senha: validacao.senha,
      });
      setModalProfOpen(false);
      await carregar();
    } catch (err) {
      setErroFormularioProf(err.message || 'Não foi possível cadastrar o professor.');
    } finally {
      setSalvandoProf(false);
    }
  };

  const handleCriarUsuarioGestao = async (e) => {
    e.preventDefault();
    if (salvandoAdmin) return;
    const validacao = usuariosService.validarCadastroProfessor({
      nome: nomeAdmin,
      email: emailAdmin,
      senha: senhaAdmin,
    });
    if (!validacao.valido) {
      setErroFormularioAdmin(validacao.erro);
      return;
    }
    setErroFormularioAdmin('');
    setSalvandoAdmin(true);
    try {
      await usuariosService.criar({
        nome: validacao.nome,
        email: validacao.email,
        senha: validacao.senha,
        perfil: perfilNovoAdmin,
      });
      setNomeAdmin('');
      setEmailAdmin('');
      setSenhaAdmin('');
      setPerfilNovoAdmin(perfisCriaveis[0]);
      await carregar();
    } catch (err) {
      setErroFormularioAdmin(err.message || 'Não foi possível criar o usuário.');
    } finally {
      setSalvandoAdmin(false);
    }
  };

  const handleAlterarPerfil = async (alvo, novoPerfil) => {
    const alvoId = String(alvo.id);
    const perfilAtual = String(alvo.perfil || '').toLowerCase();
    if (alterandoId || perfilAtual === novoPerfil || perfilAtual === 'dev') return;
    setErroPerfil('');
    setAlterandoId(alvoId);
    try {
      await usuariosService.alterarPerfil(alvo.id, novoPerfil);
      setProfessores((lista) => lista.map((item) => (
        String(item.id) === alvoId ? { ...item, perfil: novoPerfil } : item
      )));
      setUsuariosAdmin((lista) => lista.map((item) => (
        String(item.id) === alvoId ? { ...item, perfil: novoPerfil } : item
      )));
    } catch (err) {
      setErroPerfil(err.message || 'Não foi possível alterar o perfil.');
    } finally {
      setAlterandoId(null);
    }
  };

  const handleAlterarAtivo = async (alvo) => {
    const alvoId = String(alvo.id);
    if (alterandoId || !usuariosService.podeGerenciarConta(usuarioLogado, alvo)) return;
    setErroPerfil('');
    setAlterandoId(alvoId);
    try {
      await usuariosService.alterarAtivo(alvo.id, !alvo.ativo);
      await carregar();
    } catch (err) {
      setErroPerfil(err.message || 'Não foi possível alterar o acesso do usuário.');
    } finally {
      setAlterandoId(null);
    }
  };

  const termoBusca = normalizarBusca(busca.trim());
  const professoresFiltrados = professores.filter((prof) => (
    normalizarBusca(`${prof.nome} ${prof.email}`).includes(termoBusca)
  ));
  const hoje = hojeISO();

  return (
    <AppLayout titulo="Professores">
      <div className="professores-page page-enter">
        <section className="professores-painel" aria-labelledby="professores-titulo">
          <header className="professores-cabecalho">
            <div className="professores-apresentacao">
              <span className="professores-sobretitulo">Equipe</span>
              <h2 id="professores-titulo">Professores do estúdio</h2>
              <p>Contato e aulas de cada professor, em um só lugar.</p>
            </div>
            <div className="professores-cabecalho-acoes">
              <button type="button" className="professores-gestao-btn" onClick={abrirModalGestaoUsuarios}>
                <span className="material-icons-outlined" aria-hidden="true">manage_accounts</span>
                <span>Gerenciar usuários</span>
              </button>
              <button type="button" className="professores-novo-btn" onClick={abrirModalNovoProfessor}>
                <span className="material-icons-outlined" aria-hidden="true">person_add</span>
                <span>Novo professor</span>
              </button>
              <span className="professores-cabecalho-icone material-icons-outlined" aria-hidden="true">school</span>
            </div>
          </header>

          {erroPerfil && (
            <p className="professores-alerta-erro" role="alert">{erroPerfil}</p>
          )}

          {estado === 'sucesso' && (
            <div className="professores-controles">
              <label className="professores-busca">
                <span className="material-icons-outlined" aria-hidden="true">search</span>
                <span className="professores-sr-only">Buscar professor por nome ou e-mail</span>
                <input
                  type="search"
                  placeholder="Buscar nome ou e-mail"
                  value={busca}
                  onChange={(event) => setBusca(event.target.value)}
                />
              </label>
              <p className="professores-total" role="status">
                {termoBusca ? `${professoresFiltrados.length} de ${professores.length}` : professores.length}
                {' '}{professores.length === 1 ? 'professor' : 'professores'}
              </p>
            </div>
          )}

          {estado === 'carregando' && <EstadoCarregando mensagem="Carregando professores..." />}
          {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={recarregar} />}
          {estado === 'vazio' && (
            <EstadoVazio titulo="Nenhum professor por aqui" subtitulo="Cadastre um novo professor para atribuir aulas e turmas." icone="school" onAcao={abrirModalNovoProfessor} textoAcao="Novo professor" />
          )}
          {estado === 'sucesso' && professoresFiltrados.length === 0 && (
            <EstadoVazio titulo="Nenhum professor encontrado" subtitulo="Tente outro nome ou e-mail." icone="search" />
          )}

          {estado === 'sucesso' && professoresFiltrados.length > 0 && (
            <ul className="profs-list">
              {professoresFiltrados.map((prof, i) => {
                const profId = String(prof.id);
                const perfilAtual = String(prof.perfil || 'professor').toLowerCase();
                const ehProprioUsuario = String(usuarioLogado?.id || '') === profId;
                const aulasProfessor = aulas.filter((aula) => String(aula.usuarioId) === profId);
                const aulasHoje = aulasProfessor.filter((aula) => aulaNaData(aula, hoje));
                const isExpanded = expanded === profId;
                const agendaId = `prof-agenda-${i}`;
                const botaoId = `prof-botao-${i}`;

                return (
                  <li key={prof.id} className={`prof-card${isExpanded ? ' prof-card--expanded' : ''}`}>
                    <button
                      id={botaoId}
                      type="button"
                      className="prof-top"
                      aria-expanded={isExpanded}
                      aria-controls={agendaId}
                      aria-label={`${isExpanded ? 'Ocultar' : 'Ver'} aulas de ${prof.nome}`}
                      onClick={() => setExpanded(isExpanded ? null : profId)}
                    >
                      <span className="prof-avatar" aria-hidden="true">{inicial(prof.nome)}</span>
                      <span className="prof-info">
                        <span className="prof-nome-linha">
                          <span className="prof-nome">{prof.nome}</span>
                          <span className={`prof-perfil-tag prof-perfil-tag--${perfilAtual}`}>
                            {rotuloPerfil(perfilAtual)}
                          </span>
                        </span>
                        <span className="prof-email">{prof.email || 'E-mail não informado'}</span>
                      </span>
                      <span className="prof-stats">
                        <span className="prof-count">{aulasProfessor.length} {aulasProfessor.length === 1 ? 'aula' : 'aulas'}</span>
                        {aulasHoje.length > 0 && <span className="prof-hoje">{aulasHoje.length} hoje</span>}
                      </span>
                      <span className="prof-expandir material-icons-outlined" aria-hidden="true">expand_more</span>
                    </button>

                    <div id={agendaId} className="prof-aulas" hidden={!isExpanded} aria-labelledby={botaoId}>
                      <div className="prof-perfil-controle">
                        <div className="prof-perfil-info">
                          <span className="material-icons-outlined" aria-hidden="true">verified_user</span>
                          <span>Perfil de acesso: <strong>{rotuloPerfil(perfilAtual)}</strong></span>
                        </div>
                        {ehProprioUsuario ? (
                          <span className="prof-perfil-proprio">Sua conta atual</span>
                        ) : podeCriarAdmin && usuariosService.podeGerenciarConta(usuarioLogado, prof) && (
                          <div className="prof-perfil-opcoes" role="group" aria-label={`Alterar perfil de ${prof.nome}`}>
                            <button
                              type="button"
                              className={`prof-perfil-btn${perfilAtual === 'professor' ? ' prof-perfil-btn--ativo' : ''}`}
                              disabled={alterandoId === profId}
                              onClick={() => handleAlterarPerfil(prof, 'professor')}
                            >
                              Professor
                            </button>
                            <button
                              type="button"
                              className={`prof-perfil-btn${perfilAtual === 'admin' ? ' prof-perfil-btn--ativo' : ''}`}
                              disabled={alterandoId === profId}
                              onClick={() => handleAlterarPerfil(prof, 'admin')}
                            >
                              Administrador
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="prof-agenda-titulo">
                        <span className="material-icons-outlined" aria-hidden="true">event_note</span>
                        <h3>Aulas atribuídas</h3>
                      </div>
                      {aulasProfessor.length === 0 ? (
                        <p className="prof-sem-aulas">Este professor ainda não tem aulas atribuídas.</p>
                      ) : (
                        <ul className="prof-agenda-lista">
                          {aulasProfessor.map((aula) => (
                            <li key={aula.id}>
                              <button type="button" className="prof-aula-item" onClick={() => navigate(`/aulas/${aula.id}`)}>
                                <span className="prof-aula-icone material-icons-outlined" aria-hidden="true">event</span>
                                <span className="prof-aula-info">
                                  <span className="prof-aula-nome">{aula.nome}</span>
                                  <span className="prof-aula-dia">{aula.frequencia || formatarDataAula(aula)}{aula.horarioInicio ? ` · ${aula.horarioInicio}` : ''}</span>
                                </span>
                                <span className="prof-aula-seta material-icons-outlined" aria-hidden="true">chevron_right</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Modal dedicado exclusivamente ao cadastro de professor (sempre perfil = 'professor') */}
      <ModalFormulario
        titulo="Novo Professor"
        aberto={modalProfOpen}
        ocupado={salvandoProf}
        onFechar={() => setModalProfOpen(false)}
        rodape={<BotaoPrimario texto="Cadastrar professor" tipo="submit" form="form-novo-professor" carregando={salvandoProf} />}
      >
        <form id="form-novo-professor" onSubmit={handleCadastrarProfessor} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }} noValidate>
          <fieldset disabled={salvandoProf} className="form-fields">
            {erroFormularioProf && <p className="form-error" role="alert">{erroFormularioProf}</p>}
            <InputPadrao label="Nome completo" value={nomeProf} onChange={(e) => setNomeProf(e.target.value)} icone="person" required />
            <InputPadrao label="E-mail de acesso" value={emailProf} onChange={(e) => setEmailProf(e.target.value)} icone="mail" keyboardType="email" required />
            <InputPadrao label="Senha inicial" value={senhaProf} onChange={(e) => setSenhaProf(e.target.value)} icone="lock" obscureText required />
          </fieldset>
        </form>
      </ModalFormulario>

      {/* Modal separado de Gerenciamento de Usuários (criação de Admin/Professor e alteração de perfis) */}
      <ModalFormulario
        titulo="Gerenciar Usuários"
        aberto={modalGestaoOpen}
        ocupado={salvandoAdmin}
        onFechar={() => setModalGestaoOpen(false)}
      >
        <div className="professores-gestao-modal">
          <form id="form-gestao-usuario" onSubmit={handleCriarUsuarioGestao} className="professores-gestao-form" noValidate>
            <h3 className="professores-gestao-subtitulo">
              {podeCriarAdmin ? 'Adicionar usuário administrativo ou professor' : 'Adicionar professor'}
            </h3>
            <fieldset disabled={salvandoAdmin} className="form-fields">
              {erroFormularioAdmin && <p className="form-error" role="alert">{erroFormularioAdmin}</p>}
              <InputPadrao label="Nome" value={nomeAdmin} onChange={(e) => setNomeAdmin(e.target.value)} icone="person" required />
              <InputPadrao label="E-mail" value={emailAdmin} onChange={(e) => setEmailAdmin(e.target.value)} icone="mail" keyboardType="email" required />
              <InputPadrao label="Senha" value={senhaAdmin} onChange={(e) => setSenhaAdmin(e.target.value)} icone="lock" obscureText required />
              <div className="input-padrao">
                <label htmlFor="gestao-usuario-perfil" className="input-padrao__label">Perfil de acesso</label>
                <div className="professores-select-wrap">
                  <span aria-hidden="true" className="material-icons-outlined professores-select-icon">verified_user</span>
                  <select
                    id="gestao-usuario-perfil"
                    className="professores-select"
                    value={perfilNovoAdmin}
                    onChange={(e) => setPerfilNovoAdmin(e.target.value)}
                  >
                    {perfisCriaveis.map((perfil) => (
                      <option key={perfil} value={perfil}>{rotuloPerfil(perfil)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <BotaoPrimario texto="Criar usuário" tipo="submit" carregando={salvandoAdmin} />
            </fieldset>
          </form>

          <div className="professores-gestao-lista-secao">
            <h3 className="professores-gestao-subtitulo">Contas cadastradas</h3>
            {erroPerfil && <p className="form-error" role="alert">{erroPerfil}</p>}
            <ul className="professores-gestao-lista">
              {usuariosAdmin.map((u) => {
                const uId = String(u.id);
                const uPerfil = String(u.perfil || 'professor').toLowerCase();
                const ehProprio = String(usuarioLogado?.id || '') === uId;
                const ehDev = uPerfil === 'dev';
                const podeGerenciar = usuariosService.podeGerenciarConta(usuarioLogado, u);
                return (
                  <li key={u.id} className="professores-gestao-item">
                    <div className="professores-gestao-item-info">
                      <strong>{u.nome}{u.ativo === false && ' · Inativo'}</strong>
                      <span>{u.email}</span>
                    </div>
                    {podeGerenciar && (
                      <button
                        type="button"
                        className="prof-perfil-btn"
                        disabled={alterandoId === uId}
                        aria-label={`${u.ativo === false ? 'Reativar' : 'Desativar'} acesso de ${u.nome}`}
                        onClick={() => handleAlterarAtivo(u)}
                      >
                        {u.ativo === false ? 'Reativar acesso' : 'Desativar acesso'}
                      </button>
                    )}
                    {ehDev ? (
                      <span className="prof-perfil-proprio">Dev · Conta técnica</span>
                    ) : ehProprio ? (
                      <span className="prof-perfil-proprio">{rotuloPerfil(uPerfil)} · Sua conta</span>
                    ) : !(podeCriarAdmin && podeGerenciar) ? (
                      <span className="prof-perfil-proprio">{rotuloPerfil(uPerfil)}</span>
                    ) : (
                      <div className="prof-perfil-opcoes" role="group" aria-label={`Alterar perfil de ${u.nome}`}>
                        <button
                          type="button"
                          className={`prof-perfil-btn${uPerfil === 'professor' ? ' prof-perfil-btn--ativo' : ''}`}
                          disabled={alterandoId === uId}
                          onClick={() => handleAlterarPerfil(u, 'professor')}
                        >
                          Professor
                        </button>
                        <button
                          type="button"
                          className={`prof-perfil-btn${uPerfil === 'admin' ? ' prof-perfil-btn--ativo' : ''}`}
                          disabled={alterandoId === uId}
                          onClick={() => handleAlterarPerfil(u, 'admin')}
                        >
                          Admin
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </ModalFormulario>
    </AppLayout>
  );
}
