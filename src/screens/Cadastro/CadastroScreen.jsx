import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import AuthLayout from '../../components/AuthLayout/AuthLayout';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import BotaoPrimario from '../../components/BotaoPrimario/BotaoPrimario';
import Loading from '../../components/Loading/Loading';
import { validarCadastroProfessor } from '../../services/usuariosService';

export default function CadastroScreen() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirm, setConfirm] = useState('');
  const [erroLocal, setErroLocal] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sucesso, setSucesso] = useState('');
  const { cadastrar, erro, limparErro } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    limparErro();
    setErroLocal('');
    setSucesso('');
    const validacao = validarCadastroProfessor({ nome, email, senha }); // mesmas regras: nome, e-mail e senha mínima
    if (!validacao.valido) { setErroLocal(validacao.erro); return; }
    if (senha !== confirm) { setErroLocal('As senhas não coincidem.'); return; }
    setIsLoading(true);
    try {
      const ok = await cadastrar(validacao.nome, validacao.email, senha);
      if (ok) {
        setSucesso(`Administrador ${validacao.nome} criado. Sua sessão continua a mesma.`);
        setNome('');
        setEmail('');
        setSenha('');
        setConfirm('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <AuthLayout
        titulo="Novo administrador"
        subtitulo="Crie o acesso de um administrador do estúdio"
        rodape={
          <button type="button" className="auth-layout__link" onClick={() => { limparErro(); navigate('/dashboard'); }}>
            <span className="auth-layout__link-bold">Voltar ao início</span>
          </button>
        }
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-lg)' }}>
          <InputPadrao label="Nome completo" value={nome} onChange={(e) => setNome(e.target.value)} icone="person" />
          <InputPadrao label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} icone="mail" keyboardType="email" />
          <InputPadrao label="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} icone="lock" obscureText />
          <InputPadrao label="Confirmar senha" value={confirm} onChange={(e) => setConfirm(e.target.value)} icone="lock" obscureText />
          {erroLocal && <p className="form-error" role="alert">{erroLocal}</p>}
          {erro && <p role="alert" style={{ color: 'var(--color-erro)', fontSize: 13, textAlign: 'center' }}>{erro}</p>}
          {sucesso && <p role="status" style={{ color: 'var(--color-sucesso)', fontSize: 13, textAlign: 'center' }}>{sucesso}</p>}
          <BotaoPrimario texto="Criar administrador" tipo="submit" carregando={isLoading} />
        </form>
      </AuthLayout>

      <Loading visivel={isLoading} texto="Criando administrador..." />
    </>
  );
}

