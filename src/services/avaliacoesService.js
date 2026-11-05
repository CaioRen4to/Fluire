import api, { extrairErro } from './api';
import {
  HISTORICO_PADRAO,
  normalizarHistoricoFicha,
  criarEstadoInicialFicha,
  comprimirImagemParaBase64,
} from '../utils/avaliacoesUtils';

export {
  HISTORICO_PADRAO,
  normalizarHistoricoFicha,
  criarEstadoInicialFicha,
  comprimirImagemParaBase64,
};

export async function listarPorAluno(alunoId) {
  try {
    const response = await api.get(`/alunos/${alunoId}/avaliacoes`);
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    if (error.response?.status === 404) return [];
    throw new Error(extrairErro(error, 'Erro ao carregar avaliações do aluno'), { cause: error });
  }
}

export async function criar(alunoId, payload) {
  try {
    const response = await api.post(`/alunos/${alunoId}/avaliacoes`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao salvar ficha de avaliação'), { cause: error });
  }
}

export async function atualizar(avaliacaoId, payload) {
  try {
    const response = await api.put(`/avaliacoes/${avaliacaoId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao atualizar ficha de avaliação'), { cause: error });
  }
}

export async function obterImagemPrivada(avaliacaoId, tipo) {
  try {
    const response = await api.get(`/avaliacoes/${avaliacaoId}/imagem/${tipo}`);
    return response.data?.dataUri || null;
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw new Error(extrairErro(error, `Erro ao carregar foto (${tipo})`), { cause: error });
  }
}

export async function remover(avaliacaoId) {
  try {
    await api.delete(`/avaliacoes/${avaliacaoId}`);
  } catch (error) {
    throw new Error(extrairErro(error, 'Erro ao remover avaliação'), { cause: error });
  }
}
