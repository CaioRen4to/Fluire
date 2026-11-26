import axios from 'axios';
import { STORAGE_KEYS } from '../constants/storageKeys.js';
import { resolveApiUrl } from '../utils/resolveApiUrl.js';

const envMeta = import.meta.env || {};

const api = axios.create({
  baseURL: resolveApiUrl(envMeta.VITE_API_URL, {
    isProduction: Boolean(envMeta.PROD),
  }),
  timeout: 30000,
  headers: {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  },
});

// --- Helpers de sessão ---

export function getToken() {
  return localStorage.getItem(STORAGE_KEYS.TOKEN);
}

export function getUserId() {
  const id = localStorage.getItem(STORAGE_KEYS.USER_ID);
  return id ? parseInt(id, 10) : null;
}

export function setSession(token, userId) {
  localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  localStorage.setItem(STORAGE_KEYS.USER_ID, String(userId));
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER_ID);
  localStorage.removeItem(STORAGE_KEYS.USUARIO);
}

export function isAuthenticated() {
  return !!getToken();
}

export function isRotaPublica(pathname = typeof window !== 'undefined' ? window.location?.pathname : '', url = '') {
  const caminho = String(pathname || '');
  const reqUrl = String(url || '');
  return (
    caminho.startsWith('/r/') ||
    caminho === '/r' ||
    caminho.startsWith('/reagendar') ||
    reqUrl.startsWith('/r/') ||
    reqUrl.startsWith('/reagendar')
  );
}

// --- Interceptor de request: injeta Bearer token ---

api.interceptors.request.use((config) => {
  if (!isRotaPublica(typeof window !== 'undefined' ? window.location?.pathname : '', config?.url)) {
    const token = getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// --- Interceptor de response: trata erros ---

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      !isRotaPublica(typeof window !== 'undefined' ? window.location?.pathname : '', error.config?.url)
    ) {
      clearSession();
      // Redireciona para login se não estiver lá
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// --- Helper para extrair mensagem de erro ---

export function extrairErro(error, fallback = 'Erro na requisição') {
  if (error?.response?.data) {
    const data = error.response.data;
    if (typeof data === 'object') {
      return data.erro || data.error || data.message || data.mensagem || fallback;
    }
    if (typeof data === 'string' && data.trim()) {
      // Remove tags HTML se houver
      const semTags = data.replace(/<[^>]*>/g, '').trim();
      return semTags || fallback;
    }
  }
  if (error?.message) {
    const msg = String(error.message);
    if (/network error|failed to fetch/i.test(msg) || error?.code === 'ERR_NETWORK') {
      return 'Erro de conexão com o servidor. Verifique sua internet e tente novamente.';
    }
    if (/timeout/i.test(msg) || error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
      return 'Tempo limite de conexão esgotado. Tente novamente.';
    }
    return msg;
  }
  return fallback;
}

export default api;
