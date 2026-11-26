import { useState, useCallback, useEffect } from 'react';
import * as authService from '../services/authService';
import { isAuthenticated } from '../services/api';

import { AuthContext } from './AuthState';

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(() => isAuthenticated() ? authService.carregarUsuarioSalvo() : null);
  const [tema, setTema] = useState(() => authService.carregarTemaSalvo());
  const loading = false;
  const [erro, setErro] = useState(null);

  useEffect(() => {
    authService.aplicarTema(tema);
  }, [tema]);

  useEffect(() => {
    if (!isAuthenticated()) return undefined;
    let ativo = true;
    authService.buscarUsuarioLogado()
      .then((atualizado) => {
        if (ativo && atualizado) {
          setUsuario((atual) => (atual ? { ...atual, ...atualizado } : atualizado));
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  const login = useCallback(async (email, senha) => {
    setErro(null);
    try {
      const user = await authService.login(email, senha);
      setUsuario(user);
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  }, []);

  const cadastrar = useCallback(async (nome, email, senha) => {
    setErro(null);
    try {
      const user = await authService.cadastrar(nome, email, senha);
      setUsuario(user);
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  }, []);

  const recuperarSenha = useCallback(async (email) => {
    setErro(null);
    try {
      await authService.recuperarSenha(email);
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  }, []);

  const validarCodigoAlterarSenha = useCallback(async (email, codigo, novaSenha) => {
    setErro(null);
    try {
      await authService.validarCodigoAlterarSenha(email, codigo, novaSenha);
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setUsuario(null);
    setErro(null);
  }, []);

  const limparErro = useCallback(() => {
    setErro(null);
  }, []);

  const atualizarUsuario = useCallback((dadosAtualizados) => {
    setUsuario((atual) => {
      const proximo = atual ? { ...atual, ...dadosAtualizados } : dadosAtualizados;
      authService.salvarUsuarioSalvo(proximo);
      return proximo;
    });
  }, []);

  const definirTema = useCallback((novoTema) => {
    const valor = authService.aplicarTema(novoTema);
    setTema(valor);
    return valor;
  }, []);

  const value = {
    usuario,
    tema,
    definirTema,
    loading,
    erro,
    autenticado: !!usuario,
    login,
    cadastrar,
    recuperarSenha,
    validarCodigoAlterarSenha,
    atualizarUsuario,
    logout,
    limparErro,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
