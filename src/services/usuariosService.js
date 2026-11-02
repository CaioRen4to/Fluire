import api, { extrairErro } from './api';

export async function listar() {
  const response = await api.get('/usuarios');
  const data = response.data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: item.id?.toString() || '',
      nome: (item.nome || item.name || '').toString(),
      email: (item.email || '').toString(),
      tipoUsuario: item.tipo_usuario?.toString() || null,
    }));
}

export async function buscarPorNome(nome) {
  try {
    const response = await api.get(`/usuarios/${nome}`);
    const data = response.data;
    if (data && typeof data === 'object') {
      return {
        id: data.id?.toString() || '',
        nome: (data.nome || data.name || '').toString(),
        email: (data.email || '').toString(),
        tipoUsuario: data.tipo_usuario?.toString() || null,
      };
    }
    return null;
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw new Error(extrairErro(error, 'Erro ao buscar usuário'), { cause: error });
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
      ...(usuario.tipoUsuario && { tipo_usuario: usuario.tipoUsuario }),
    });

    const data = response?.data && typeof response.data === 'object' ? response.data : {};
    const servidor = data.usuario && typeof data.usuario === 'object' ? data.usuario : data;

    return {
      ...usuario,
      id: servidor.id ?? usuario.id,
      nome: (servidor.nome || servidor.name || nome).toString(),
      email: (servidor.email || email).toString(),
      ...(usuario.tipoUsuario !== undefined || servidor.tipo_usuario !== undefined
        ? { tipoUsuario: (servidor.tipo_usuario ?? usuario.tipoUsuario)?.toString() || null }
        : {}),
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
