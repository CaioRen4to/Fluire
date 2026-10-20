import { STORAGE_KEYS } from '../constants/storageKeys';
import api, { extrairErro, setSession, clearSession } from './api';

// --- Login ---
export async function login(email, senha) {
  try {
    const response = await api.post('/login', {
      email: email.trim(),
      senha,
    });

    const { usuario, token } = response.data;
    if (!usuario || !token) {
      throw new Error('Resposta de login inválida');
    }

    setSession(token, parseInt(usuario.id, 10));
    localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(usuario));

    return usuario;
  } catch (error) {
    throw new Error(extrairErro(error, 'Email ou senha incorretos'), { cause: error });
  }
}

// --- Cadastrar ---
export async function cadastrar(nome, email, senha) {
  try {
    await api.post('/usuarios', {
      nome: nome.trim(),
      email: email.trim(),
      senha,
    });

    // Auto-login após cadastro
    return await login(email, senha);
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao criar conta'), { cause: error });
  }
}

// --- Recuperar Senha ---
export async function recuperarSenha(email) {
  try {
    await api.post('/recuperar-senha', {
      email: email.trim(),
    });
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao recuperar senha'), { cause: error });
  }
}

// --- Validar Código e Alterar Senha ---
export async function validarCodigoAlterarSenha(email, codigo, novaSenha) {
  try {
    await api.post('/validar-codigo-alterar-senha', {
      email: email.trim(),
      codigo: codigo.trim(),
      nova_senha: novaSenha,
    });
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao alterar senha'), { cause: error });
  }
}

// --- Logout ---
export function logout() {
  clearSession();
}

// --- Carregar sessão salva ---
export function carregarUsuarioSalvo() {
  try {
    const json = localStorage.getItem(STORAGE_KEYS.USUARIO);
    if (json) {
      return JSON.parse(json);
    }
  } catch {
    // ignora
  }
  return null;
}

// --- Atualizar usuário salvo na sessão ---
export function salvarUsuarioSalvo(usuario) {
  if (!usuario || typeof usuario !== 'object') return null;
  localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(usuario));
  return usuario;
}

// --- Tema da aplicação (Claro / Escuro) ---
export function carregarTemaSalvo() {
  try {
    const salvo = localStorage.getItem(STORAGE_KEYS.THEME);
    if (salvo === 'dark' || salvo === 'light') {
      return salvo;
    }
  } catch {
    // ignora
  }
  return 'light';
}

export function aplicarTema(tema) {
  const valor = tema === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, valor);
  } catch {
    // ignora
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-theme', valor);
  }
  return valor;
}
