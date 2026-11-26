import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando } from '../../components/EstadoVisual/EstadoVisual';
import * as usuariosService from '../../services/usuariosService';
import * as authService from '../../services/authService';
import './PerfilScreen.css';

export default function PerfilScreen() {
  const { usuario, atualizarUsuario, tema = 'light', definirTema, logout } = useAuth();
  const navigate = useNavigate();

  const [perfilLocal, setPerfilLocal] = useState(null);
  const [editarOpen, setEditarOpen] = useState(false);
  const [nomeEdit, setNomeEdit] = useState('');
  const [emailEdit, setEmailEdit] = useState('');
  const [temaEdit, setTemaEdit] = useState(tema);
  const [salvando, setSalvando] = useState(false);
  const [erroEdicao, setErroEdicao] = useState('');
  const [campoInvalido, setCampoInvalido] = useState('');
  const [mensagemSucesso, setMensagemSucesso] = useState('');

  const [confirmaOpen, setConfirmaOpen] = useState(false);
  const [confirmaTxt, setConfirmaTxt] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const [erroExclusao, setErroExclusao] = useState('');

  useEffect(() => {
    if (!mensagemSucesso) return undefined;
    const timer = setTimeout(() => {
      setMensagemSucesso('');
    }, 4000);
    return () => clearTimeout(timer);
  }, [mensagemSucesso]);

  const usuarioAtual = usuario
    ? {
        ...usuario,
        ...(perfilLocal && String(perfilLocal.id) === String(usuario.id) ? perfilLocal : {}),
      }
    : null;

  const abrirEdicao = () => {
    if (!usuarioAtual) return;
    const temaAtual = tema === 'dark' ? 'dark' : 'light';
    setNomeEdit(usuarioAtual.nome || '');
    setEmailEdit(usuarioAtual.email || '');
    setTemaEdit(temaAtual);
    setErroEdicao('');
    setCampoInvalido('');
    setEditarOpen(true);
  };

  const selecionarTemaPreview = (novoTema) => {
    if (salvando) return;
    const valor = novoTema === 'dark' ? 'dark' : 'light';
    setTemaEdit(valor);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-theme', valor);
    }
  };

  const fecharEdicao = () => {
    if (salvando) return;
    const temaSalvo = tema === 'dark' ? 'dark' : 'light';
    authService.aplicarTema(temaSalvo);
    setTemaEdit(temaSalvo);
    setEditarOpen(false);
    setNomeEdit(usuarioAtual?.nome || '');
    setEmailEdit(usuarioAtual?.email || '');
    setErroEdicao('');
    setCampoInvalido('');
  };

  const handleSalvarPerfil = async (e) => {
    e.preventDefault();
    if (salvando || !usuarioAtual) return;

    const validacao = usuariosService.validarDadosPerfil({ nome: nomeEdit, email: emailEdit });
    if (!validacao.valido) {
      setCampoInvalido(validacao.campo);
      setErroEdicao(validacao.erro);
      return;
    }

    setSalvando(true);
    setErroEdicao('');
    setCampoInvalido('');
    setMensagemSucesso('');

    try {
      const atualizado = await usuariosService.atualizar({
        id: usuarioAtual.id,
        nome: validacao.nome,
        email: validacao.email,
      });

      const novosDados = {
        id: atualizado.id ?? usuarioAtual.id,
        nome: atualizado.nome,
        email: atualizado.email,
        perfil: usuarioAtual.perfil,
      };

      setPerfilLocal(novosDados);
      atualizarUsuario?.(novosDados);
      if (definirTema) {
        definirTema(temaEdit);
      } else {
        authService.aplicarTema(temaEdit);
      }
      setEditarOpen(false);
      setMensagemSucesso('Dados do perfil atualizados com sucesso.');
    } catch (err) {
      const msg = err?.message || 'Não foi possível atualizar os dados do perfil. Tente novamente.';
      setErroEdicao(msg);
      if (/e-?mail/i.test(msg)) {
        setCampoInvalido('email');
      } else if (/nome/i.test(msg)) {
        setCampoInvalido('nome');
      }
    } finally {
      setSalvando(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const abrirConfirma = () => {
    setConfirmaTxt('');
    setErroExclusao('');
    setConfirmaOpen(true);
  };

  const fecharConfirma = () => {
    if (excluindo) return;
    setConfirmaOpen(false);
  };

  const handleExcluirConta = async () => {
    if (excluindo) return;
    if (confirmaTxt.trim().toLowerCase() !== 'excluir') {
      setErroExclusao('Digite "excluir" para confirmar.');
      return;
    }
    setExcluindo(true);
    setErroExclusao('');
    try {
      await usuariosService.remover(usuarioAtual.id);
      logout();
      navigate('/login', { replace: true });
    } catch (e) {
      setErroExclusao(e.message || 'Não foi possível excluir a conta.');
      setExcluindo(false);
    }
  };

  if (!usuarioAtual) return <AppLayout titulo="Meu Perfil"><EstadoCarregando mensagem="Carregando perfil..." /></AppLayout>;

  const perfilNormalizado = String(usuarioAtual.perfil || '').toLowerCase();
  const tipo = usuarioAtual.tipo_usuario ?? usuarioAtual.tipoUsuario;
  const papel = perfilNormalizado === 'professor' || tipo === 2 || tipo === '2'
    ? 'Professor'
    : perfilNormalizado === 'dev'
      ? 'Desenvolvedor'
      : 'Administrador';
  const partesNome = (usuarioAtual.nome || '').trim().split(/\s+/).filter(Boolean);
  const iniciais = partesNome.length > 1
    ? (partesNome[0][0] + partesNome[partesNome.length - 1][0]).toLocaleUpperCase('pt-BR')
    : (partesNome[0]?.[0] || '').toLocaleUpperCase('pt-BR');
  const isTemaEscuro = (editarOpen ? temaEdit : tema) === 'dark';

  return (
    <AppLayout titulo="Meu Perfil">
      {mensagemSucesso && (
        <div className="toast-sucesso" role="status" aria-live="polite">
          <span aria-hidden="true" className="material-icons-outlined toast-sucesso__icone">check_circle</span>
          <span className="toast-sucesso__texto">{mensagemSucesso}</span>
        </div>
      )}

      <div className="perfil-content">
        <section className="perfil-card fade-slide-up" aria-labelledby="perfil-identidade">
          <span className="perfil-sobretitulo">Seu perfil</span>
          <div className="perfil-avatar" aria-hidden="true">
            {iniciais || <span className="material-icons-outlined">person</span>}
          </div>
          <h2 id="perfil-identidade" className="perfil-nome">{usuarioAtual.nome}</h2>
          <span className="perfil-badge">
            <span aria-hidden="true" className="material-icons-outlined">verified_user</span>
            {papel}
          </span>
        </section>

        <section className="perfil-info fade-slide-up" style={{ animationDelay: '50ms' }} aria-labelledby="perfil-conta">
          <header className="perfil-section-header">
            <div>
              <span className="perfil-sobretitulo">Conta</span>
              <h2 id="perfil-conta">Dados e acesso</h2>
            </div>
            <button
              type="button"
              className="perfil-edit-btn"
              aria-label="Editar dados do perfil"
              aria-haspopup="dialog"
              aria-expanded={editarOpen}
              onClick={abrirEdicao}
            >
              <span aria-hidden="true" className="material-icons-outlined">manage_accounts</span>
            </button>
          </header>

          {mensagemSucesso && (
            <div className="perfil-sucesso-banner" role="status" aria-live="polite">
              <span aria-hidden="true" className="material-icons-outlined">check_circle</span>
              <span>{mensagemSucesso}</span>
            </div>
          )}

          <div className="perfil-dados-grid">
            <div className="perfil-email-row">
              <span aria-hidden="true" className="material-icons-outlined perfil-row-icon">mail_outline</span>
              <div>
                <span className="perfil-campo-label">E-mail</span>
                <p className="perfil-email">{usuarioAtual.email}</p>
              </div>
            </div>

            <div className="perfil-email-row">
              <span aria-hidden="true" className="material-icons-outlined perfil-row-icon">
                {isTemaEscuro ? 'dark_mode' : 'light_mode'}
              </span>
              <div>
                <span className="perfil-campo-label">Tema do sistema</span>
                <p className="perfil-email">{isTemaEscuro ? 'Escuro (Âmbar Noturno)' : 'Claro (Padrão Fluire)'}</p>
              </div>
            </div>
          </div>

          <div className="perfil-sessao">
            <div>
              <h3>Sessão</h3>
              <p>Encerre sua sessão quando terminar.</p>
            </div>
            <button type="button" className="perfil-logout-btn" onClick={handleLogout}>
              <span aria-hidden="true" className="material-icons-outlined">logout</span>
              Sair da conta
            </button>
          </div>
        </section>

        <section className="perfil-danger-zone fade-slide-up" style={{ animationDelay: '100ms' }} aria-labelledby="perfil-exclusao">
          <div>
            <h2 id="perfil-exclusao">Excluir conta</h2>
            <p>Remova permanentemente seus dados de cadastro e acesso.</p>
          </div>
          <button type="button" className="perfil-danger-btn" onClick={abrirConfirma}>
            <span aria-hidden="true" className="material-icons-outlined">delete_outline</span>
            Excluir minha conta
          </button>
        </section>
      </div>

      <ModalFormulario
        titulo="Editar dados do perfil"
        aberto={editarOpen}
        onFechar={fecharEdicao}
        ocupado={salvando}
        rodape={
          <div className="perfil-modal-actions">
            <button type="button" className="perfil-modal-cancel" onClick={fecharEdicao} disabled={salvando}>
              Cancelar
            </button>
            <button
              type="submit"
              form="form-editar-perfil"
              aria-busy={salvando}
              className={'perfil-modal-save' + (salvando ? ' perfil-modal-save--loading' : '')}
              disabled={salvando}
            >
              {salvando
                ? <><span aria-hidden="true" className="perfil-spinner" />Salvando...</>
                : <><span aria-hidden="true" className="material-icons-outlined">check</span>Salvar alterações</>
              }
            </button>
          </div>
        }
      >
        <form id="form-editar-perfil" className="perfil-edit-form" onSubmit={handleSalvarPerfil} noValidate>
          <div className="perfil-edit-readonly" aria-label={`Perfil de acesso: ${papel} (somente leitura)`}>
            <div className="perfil-edit-readonly-info">
              <span className="perfil-edit-readonly-label">Perfil de acesso</span>
              <span className="perfil-edit-readonly-value">
                <span aria-hidden="true" className="material-icons-outlined">verified_user</span>
                {papel}
              </span>
            </div>
            <span className="perfil-edit-readonly-badge">Somente leitura</span>
          </div>

          <div className="perfil-edit-field">
            <label htmlFor="perfil-editar-nome" className="perfil-edit-label">
              Nome
            </label>
            <div className={'perfil-edit-input-wrap' + (campoInvalido === 'nome' ? ' perfil-edit-input-wrap--erro' : '')}>
              <span aria-hidden="true" className="material-icons-outlined perfil-edit-input-icon">person_outline</span>
              <input
                id="perfil-editar-nome"
                name="nome"
                type="text"
                className="perfil-edit-input"
                value={nomeEdit}
                onChange={(e) => {
                  setNomeEdit(e.target.value);
                  if (erroEdicao) {
                    setErroEdicao('');
                    setCampoInvalido('');
                  }
                }}
                placeholder="Seu nome completo"
                autoComplete="name"
                required
                disabled={salvando}
                aria-invalid={campoInvalido === 'nome'}
                aria-describedby={erroEdicao ? 'perfil-edicao-erro' : undefined}
              />
            </div>
          </div>

          <div className="perfil-edit-field">
            <label htmlFor="perfil-editar-email" className="perfil-edit-label">
              E-mail
            </label>
            <div className={'perfil-edit-input-wrap' + (campoInvalido === 'email' ? ' perfil-edit-input-wrap--erro' : '')}>
              <span aria-hidden="true" className="material-icons-outlined perfil-edit-input-icon">mail_outline</span>
              <input
                id="perfil-editar-email"
                name="email"
                type="email"
                inputMode="email"
                className="perfil-edit-input"
                value={emailEdit}
                onChange={(e) => {
                  setEmailEdit(e.target.value);
                  if (erroEdicao) {
                    setErroEdicao('');
                    setCampoInvalido('');
                  }
                }}
                placeholder="seu@email.com"
                autoComplete="email"
                required
                disabled={salvando}
                aria-invalid={campoInvalido === 'email'}
                aria-describedby={erroEdicao ? 'perfil-edicao-erro' : undefined}
              />
            </div>
          </div>

          <div className="perfil-edit-field">
            <span id="perfil-tema-label" className="perfil-edit-label">
              Aparência do sistema
            </span>
            <div className="perfil-theme-options" role="radiogroup" aria-labelledby="perfil-tema-label">
              <button
                type="button"
                role="radio"
                aria-checked={temaEdit !== 'dark'}
                className={'perfil-theme-option' + (temaEdit !== 'dark' ? ' perfil-theme-option--active' : '')}
                onClick={() => selecionarTemaPreview('light')}
                disabled={salvando}
              >
                <span className="perfil-theme-swatch perfil-theme-swatch--light" aria-hidden="true">
                  <span className="material-icons-outlined">light_mode</span>
                </span>
                <span className="perfil-theme-texts">
                  <span className="perfil-theme-title">Claro</span>
                  <span className="perfil-theme-desc">Creme e âmbar</span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={temaEdit === 'dark'}
                className={'perfil-theme-option' + (temaEdit === 'dark' ? ' perfil-theme-option--active' : '')}
                onClick={() => selecionarTemaPreview('dark')}
                disabled={salvando}
              >
                <span className="perfil-theme-swatch perfil-theme-swatch--dark" aria-hidden="true">
                  <span className="material-icons-outlined">dark_mode</span>
                </span>
                <span className="perfil-theme-texts">
                  <span className="perfil-theme-title">Escuro</span>
                  <span className="perfil-theme-desc">Espresso e âmbar</span>
                </span>
              </button>
            </div>
          </div>

          {erroEdicao && (
            <span id="perfil-edicao-erro" role="alert" className="perfil-modal-erro">
              <span aria-hidden="true" className="material-icons-outlined">error_outline</span>
              {erroEdicao}
            </span>
          )}
        </form>
      </ModalFormulario>

      <ModalFormulario
        titulo="Excluir conta?"
        aberto={confirmaOpen}
        onFechar={fecharConfirma}
        ocupado={excluindo}
        rodape={
          <div className="perfil-modal-actions">
            <button type="button" className="perfil-modal-cancel" onClick={fecharConfirma} disabled={excluindo}>
              Cancelar
            </button>
            <button
              type="button"
              className={'perfil-modal-delete' + (excluindo ? ' perfil-modal-delete--loading' : '')}
              onClick={handleExcluirConta}
              disabled={excluindo || confirmaTxt.trim().toLowerCase() !== 'excluir'}
            >
              {excluindo
                ? <><span aria-hidden="true" className="perfil-spinner" />Excluindo...</>
                : <><span aria-hidden="true" className="material-icons-outlined">delete_forever</span>Excluir conta</>
              }
            </button>
          </div>
        }
      >
        <div className="perfil-modal-alert-icon">
          <span aria-hidden="true" className="material-icons-outlined">delete_forever</span>
        </div>
        <p className="perfil-modal-desc">
          A exclusão é permanente. Seus dados de <strong>cadastro e acesso (nome, e-mail e senha) serão apagados</strong> do banco de dados.
        </p>
        <p className="perfil-modal-desc">
          O histórico de ações realizadas por você permanece no sistema para registro e auditoria, e poderá ser consultado por outros usuários.
        </p>
        <div className="perfil-modal-confirm-field">
          <label htmlFor="confirmar-exclusao" className="perfil-modal-confirm-label">
            Para confirmar, digite <strong>excluir</strong> abaixo:
          </label>
          <input
            className={'perfil-modal-confirm-input' + (erroExclusao ? ' perfil-modal-confirm-input--erro' : '')}
            id="confirmar-exclusao"
            type="text"
            value={confirmaTxt}
            onChange={(e) => { setConfirmaTxt(e.target.value); setErroExclusao(''); }}
            placeholder="excluir"
            autoFocus
            disabled={excluindo}
            aria-invalid={Boolean(erroExclusao)}
            aria-describedby={erroExclusao ? 'perfil-exclusao-erro' : undefined}
          />
          {erroExclusao && (
            <span id="perfil-exclusao-erro" role="alert" className="perfil-modal-erro">
              <span aria-hidden="true" className="material-icons-outlined">error_outline</span>
              {erroExclusao}
            </span>
          )}
        </div>
      </ModalFormulario>
    </AppLayout>
  );
}
