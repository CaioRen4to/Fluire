// Regras do bloco "plano" do aluno (espelham FinanceiroService.validar_contrato do backend) e das abas dos modais.
import { temAcesso } from '../services/authService.js';

export const PERFIS_FINANCEIRO = ['admin', 'dev'];
export const DIA_VENCIMENTO_MIN = 1;
export const DIA_VENCIMENTO_MAX = 28;
export const PLANO_VAZIO = Object.freeze({ planoId: '', mes: '', dia: '10' });

const INICIO_VALIDO = /^(?!0000)\d{4}-(0[1-9]|1[0-2])-01$/;

/** Fail-closed: sem perfil válido de admin/dev, não há financeiro. */
export function podeGerirPlanos(usuario) {
  return temAcesso(usuario, PERFIS_FINANCEIRO);
}

export function abasDoAluno(usuario, modo) {
  const abas = [{ id: 'dados', rotulo: 'Dados do aluno' }];
  if (podeGerirPlanos(usuario)) {
    abas.push({ id: 'plano', rotulo: modo === 'criar' ? 'Plano (opcional)' : 'Planos' });
  }
  return abas;
}

/** Devolve '' quando o contrato é válido, ou a mensagem do primeiro problema. */
export function validarPlano({ plano_id: planoId, inicio_em: inicioEm, dia_vencimento: dia } = {}) {
  if (!Number.isInteger(planoId) || planoId <= 0) return 'Selecione um plano ativo.';
  if (typeof inicioEm !== 'string' || !INICIO_VALIDO.test(inicioEm)) {
    return 'Informe o mês de início. O ciclo começa sempre no dia 01.';
  }
  if (!Number.isInteger(dia) || dia < DIA_VENCIMENTO_MIN || dia > DIA_VENCIMENTO_MAX) {
    return `O vencimento deve ser entre os dias ${DIA_VENCIMENTO_MIN} e ${DIA_VENCIMENTO_MAX}.`;
  }
  return '';
}

/**
 * Converte o formulário no bloco da API. Sem plano selecionado: { plano: null, erro: '' }.
 * `mesMinimo` (AAAA-MM) mantém a regra da tela de planos: só mês atual ou futuro.
 */
export function montarPlano(form, mesMinimo = '') {
  const planoId = String(form?.planoId ?? '').trim();
  if (!planoId) return { plano: null, erro: '' };
  const dia = String(form.dia ?? '').trim();
  const plano = {
    plano_id: Number(planoId),
    inicio_em: `${form.mes}-01`,
    dia_vencimento: /^\d+$/.test(dia) ? Number(dia) : NaN,
  };
  let erro = validarPlano(plano);
  if (!erro && mesMinimo && form.mes < mesMinimo) erro = 'O mês de início deve ser o atual ou um mês futuro.';
  return erro ? { plano: null, erro } : { plano, erro: '' };
}

/** Corpo do POST /alunos: o bloco `plano` só vai quando existe. */
export function montarCorpoNovoAluno(aluno, usuarioLogadoId) {
  return {
    nome: aluno.nome,
    email: aluno.email,
    telefone: aluno.telefone,
    ...(usuarioLogadoId ? { usuario_logado_id: usuarioLogadoId } : {}),
    ...(aluno.plano ? { plano: aluno.plano } : {}),
  };
}
