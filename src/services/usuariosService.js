import api, { extrairErro, getCacheado } from './api.js';

export function normalizarPerfilUsuario(perfil, tipoUsuario) {
  const valor = String(perfil || '').trim().toLowerCase();
  if (valor === 'admin' || valor === 'professor' || valor === 'dev') {
    return valor;
  }
  if (tipoUsuario === 2 || tipoUsuario === '2') {
    return 'professor';
  }
  return 'admin';
}

export function EhElegivelComoProfessor(usuario) {
  if (!usuario || typeof usuario !== 'object') return false;
  const perfil = String(usuario.perfil || '').trim().toLowerCase();
  return perfil !== 'dev';
}

export async function listar() {
  const response = await getCacheado('/usuarios');
  const data = response.data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((item) => item && typeof item === 'object' && EhElegivelComoProfessor(item))
    .map((item) => ({
      id: item.id?.toString() || '',
      nome: (item.nome || item.name || '').toString(),
      email: (item.email || '').toString(),
      perfil: normalizarPerfilUsuario(item.perfil, item.tipo_usuario),
      tipoUsuario: item.tipo_usuario?.toString() || null,
    }));
}

export async function listarUsuariosAdmin() {
  // Inclui contas inativas para que possam ser reativadas na gestão de usuários.
  const response = await api.get('/usuarios', { params: { incluir_dev: 1, incluir_inativos: 1 } });
  const data = response.data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: item.id?.toString() || '',
      nome: (item.nome || item.name || '').toString(),
      email: (item.email || '').toString(),
      perfil: normalizarPerfilUsuario(item.perfil, item.tipo_usuario),
      tipoUsuario: item.tipo_usuario?.toString() || null,
      ativo: item.ativo !== false,
    }));
}

// Hierarquia (Sprint 2, mesma regra do backend): dev cria e altera admins; admin gerencia professores.
export function perfisCriaveisPor(perfilLogado) {
  return String(perfilLogado || '').toLowerCase() === 'dev' ? ['admin', 'professor'] : ['professor'];
}

export function podeGerenciarConta(usuarioLogado, alvo) {
  if (!usuarioLogado || !alvo) return false;
  const perfilLogado = String(usuarioLogado.perfil || '').toLowerCase();
  const perfilAlvo = String(alvo.perfil || '').toLowerCase();
  if (!['admin', 'dev'].includes(perfilLogado)) return false;
  if (String(usuarioLogado.id) === String(alvo.id)) return false;
  if (perfilAlvo === 'dev') return false;
  if (perfilAlvo === 'admin') return perfilLogado === 'dev';
  return true;
}

export async function alterarAtivo(id, ativo) {
  try {
    const response = await api.patch(`/usuarios/${parseInt(id, 10)}/ativo`, { ativo: Boolean(ativo) });
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao alterar o acesso do usuário'), { cause: error });
  }
}

export async function buscarPorNome(nome) {
  try {
    const response = await api.get(`/usuarios/${nome}`);
    const data = response.data;
    if (data && typeof data === 'object' && String(data.perfil || '').trim().toLowerCase() !== 'dev') {
      return {
        id: data.id?.toString() || '',
        nome: (data.nome || data.name || '').toString(),
        email: (data.email || '').toString(),
        perfil: normalizarPerfilUsuario(data.perfil, data.tipo_usuario),
        tipoUsuario: data.tipo_usuario?.toString() || null,
      };
    }
    return null;
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw new Error(extrairErro(error, 'Erro ao buscar usuário'), { cause: error });
  }
}

const PERFIS_ATRIBUIVEIS = ['admin', 'professor'];
export const SENHA_MINIMA = 8;

export function validarCadastroProfessor({ nome, email, senha }) {
  const validacaoBase = validarDadosPerfil({ nome, email });
  if (!validacaoBase.valido) {
    return validacaoBase;
  }
  const senhaTexto = typeof senha === 'string' ? senha : '';
  if (!senhaTexto.trim()) {
    return { valido: false, campo: 'senha', erro: 'Senha obrigatória' };
  }
  if (senhaTexto.length < SENHA_MINIMA) {
    return { valido: false, campo: 'senha', erro: `A senha deve ter pelo menos ${SENHA_MINIMA} caracteres` };
  }
  return {
    valido: true,
    campo: '',
    erro: '',
    nome: validacaoBase.nome,
    email: validacaoBase.email,
    senha: senhaTexto,
  };
}

export async function cadastrarProfessor({ nome, email, senha }) {
  const validacao = validarCadastroProfessor({ nome, email, senha });
  if (!validacao.valido) {
    throw new Error(validacao.erro);
  }
  try {
    const response = await api.post('/usuarios/professores', {
      nome: validacao.nome,
      email: validacao.email,
      senha: validacao.senha,
    });
    return response.data;
  } catch (error) {
    throw new Error(extrairErroAtualizacaoUsuario(error), { cause: error });
  }
}

export async function criar({ nome, email, senha, perfil = 'professor' }) {
  const perfilLimpo = String(perfil || 'professor').trim().toLowerCase();
  if (!PERFIS_ATRIBUIVEIS.includes(perfilLimpo)) {
    throw new Error('Perfil inválido. Escolha Professor ou Administrador.');
  }
  const validacao = validarCadastroProfessor({ nome, email, senha });
  if (!validacao.valido) {
    throw new Error(validacao.erro);
  }
  try {
    const response = await api.post('/usuarios', {
      nome: validacao.nome,
      email: validacao.email,
      senha: validacao.senha,
      perfil: perfilLimpo,
    });
    return response.data;
  } catch (error) {
    throw new Error(extrairErroAtualizacaoUsuario(error), { cause: error });
  }
}

export async function alterarPerfil(id, perfil) {
  const perfilLimpo = String(perfil || '').trim().toLowerCase();
  if (!PERFIS_ATRIBUIVEIS.includes(perfilLimpo)) {
    throw new Error('Perfil inválido. Escolha Professor ou Administrador.');
  }
  try {
    const response = await api.patch(`/usuarios/${parseInt(id, 10)}/perfil`, {
      perfil: perfilLimpo,
    });
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao alterar perfil do usuário'), { cause: error });
  }
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validarDadosPerfil({ nome, email }) {
  const nomeLimpo = String(nome ?? '').trim();
  const emailLimpo = String(email ?? '').trim();

  if (!nomeLimpo) {
    return { valido: false, campo: 'nome', erro: 'Nome obrigatório' };
  }

  if (!emailLimpo) {
    return { valido: false, campo: 'email', erro: 'Email obrigatório' };
  }

  if (!EMAIL_REGEX.test(emailLimpo)) {
    return { valido: false, campo: 'email', erro: 'Informe um endereço de e-mail válido.' };
  }

  return { valido: true, campo: '', erro: '', nome: nomeLimpo, email: emailLimpo };
}

export function extrairErroAtualizacaoUsuario(error) {
  const status = error?.response?.status;
  const data = error?.response?.data;
  const msgBackend = typeof data === 'object' && data !== null
    ? String(data.erro || data.error || data.message || data.mensagem || '').trim()
    : (typeof data === 'string' ? data.replace(/<[^>]*>/g, '').trim() : '');

  const textoAnalise = `${msgBackend} ${error?.message || ''}`.toLowerCase();

  if (
    status === 409 ||
    textoAnalise.includes('duplicate key') ||
    textoAnalise.includes('unique constraint') ||
    textoAnalise.includes('already exists') ||
    textoAnalise.includes('usuarios_email') ||
    textoAnalise.includes('email já cadastrado') ||
    textoAnalise.includes('e-mail já cadastrado') ||
    textoAnalise.includes('email em uso') ||
    textoAnalise.includes('e-mail em uso')
  ) {
    if (msgBackend && /já cadastrado|em uso/i.test(msgBackend)) {
      return msgBackend;
    }
    return 'Este e-mail já está em uso por outra conta.';
  }

  if (
    msgBackend &&
    !/traceback|psycopg2|sqlalchemy|syntax error|internal server error/i.test(msgBackend)
  ) {
    return msgBackend;
  }

  return 'Não foi possível atualizar os dados do perfil. Tente novamente.';
}

export async function atualizar(usuario) {
  try {
    const id = parseInt(usuario.id, 10);
    const nome = (usuario.nome ?? '').toString().trim();
    const email = (usuario.email ?? '').toString().trim();

    const response = await api.put(`/usuarios/${id}`, {
      id: usuario.id,
      nome,
      email,
    });

    const data = response?.data && typeof response.data === 'object' ? response.data : {};
    const servidor = data.usuario && typeof data.usuario === 'object' ? data.usuario : data;

    return {
      ...usuario,
      id: servidor.id ?? usuario.id,
      nome: (servidor.nome || servidor.name || nome).toString(),
      email: (servidor.email || email).toString(),
    };
  } catch (error) {
    throw new Error(extrairErroAtualizacaoUsuario(error), { cause: error });
  }
}

export async function remover(id) {
  try {
    await api.delete(`/usuarios/${id}`);
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao remover usuário'), { cause: error });
  }
}
