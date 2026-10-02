import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando } from '../../components/EstadoVisual/EstadoVisual';
import * as usuariosService from '../../services/usuariosService';
import './PerfilScreen.css';

export default function PerfilScreen() {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [confirmaOpen, setConfirmaOpen] = useState(false);
  const [confirmaTxt, setConfirmaTxt] = useState('');
  const [excluindo, setExcluindo] = useState(false);
  const [erroExclusao, setErroExclusao] = useState('');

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
      await usuariosService.remover(usuario.id);
      logout();
      navigate('/login', { replace: true });
    } catch (e) {
      setErroExclusao(e.message || 'Não foi possível excluir a conta.');
      setExcluindo(false);
    }
  };

  if (!usuario) return <AppLayout titulo="Meu Perfil"><EstadoCarregando mensagem="Carregando perfil..." /></AppLayout>;

  const tipo = usuario.tipo_usuario ?? usuario.tipoUsuario;
  const papel = tipo === 2 || tipo === '2' ? 'Professor' : 'Administrador';
  const partesNome = (usuario.nome || '').trim().split(/\s+/).filter(Boolean);
  const iniciais = partesNome.length > 1
    ? (partesNome[0][0] + partesNome[partesNome.length - 1][0]).toLocaleUpperCase('pt-BR')
    : (partesNome[0]?.[0] || '').toLocaleUpperCase('pt-BR');

  return (
    <AppLayout titulo="Meu Perfil">
      <div className="perfil-content">
        <section className="perfil-card fade-slide-up" aria-labelledby="perfil-identidade">
          <span className="perfil-sobretitulo">Seu perfil</span>
          <div className="perfil-avatar" aria-hidden="true">
            {iniciais || <span className="material-icons-outlined">person</span>}
          </div>
          <h2 id="perfil-identidade" className="perfil-nome">{usuario.nome}</h2>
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
            <span aria-hidden="true" className="material-icons-outlined">manage_accounts</span>
          </header>

          <div className="perfil-email-row">
            <span aria-hidden="true" className="material-icons-outlined perfil-row-icon">mail_outline</span>
            <div>
              <span className="perfil-campo-label">E-mail</span>
              <p className="perfil-email">{usuario.email}</p>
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
