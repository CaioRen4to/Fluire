import { STORAGE_KEYS } from '../constants/storageKeys.js';
import api, { extrairErro, setSession, clearSession } from './api.js';

export const PERFIS = {
  ADMIN: 'admin',
  PROFESSOR: 'professor',
  DEV: 'dev',
};

export function normalizarPerfil(valor) {
  const bruto = typeof valor === 'object' && valor !== null ? valor.perfil : valor;
  const limpo = String(bruto || '').trim().toLowerCase();
  if (limpo === PERFIS.PROFESSOR || limpo === PERFIS.DEV || limpo === PERFIS.ADMIN) {
    return limpo;
  }
  return PERFIS.ADMIN;
}

export function normalizarUsuarioSessao(usuario) {
  if (!usuario || typeof usuario !== 'object') return null;
  return {
    ...usuario,
    perfil: normalizarPerfil(usuario.perfil),
  };
}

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

    const usuarioNormalizado = normalizarUsuarioSessao(usuario);
    setSession(token, parseInt(usuarioNormalizado.id, 10));
    localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(usuarioNormalizado));

    return usuarioNormalizado;
  } catch (error) {
    throw new Error(extrairErro(error, 'Email ou senha incorretos'), { cause: error });
  }
}

// --- Sincronizar usuário logado com o backend ---
export async function buscarUsuarioLogado() {
  const response = await api.get('/usuarios/me');
  const usuario = normalizarUsuarioSessao(response.data);
  if (usuario) {
    localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(usuario));
  }
  return usuario;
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
      return normalizarUsuarioSessao(JSON.parse(json));
    }
  } catch {
    // ignora
  }
  return null;
}

// --- Atualizar usuário salvo na sessão ---
export function salvarUsuarioSalvo(usuario) {
  if (!usuario || typeof usuario !== 'object') return null;
  const normalizado = normalizarUsuarioSessao(usuario);
  localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(normalizado));
  return normalizado;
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
