/**
 * Utilitários para o módulo de Frequência (Attendance)
 */

export const AVATAR_PALETTES = [
  { bg: '#FEF3C7', text: '#92400E', border: '#FDE68A' }, // Âmbar quente
  { bg: '#D1FAE5', text: '#065F46', border: '#A7F3D0' }, // Esmeralda
  { bg: '#E0E7FF', text: '#3730A3', border: '#C7D2FE' }, // Índigo
  { bg: '#FCE7F3', text: '#9D174D', border: '#FBCFE8' }, // Rosa framboesa
  { bg: '#CCFBF1', text: '#115E59', border: '#99F6E4' }, // Verde petróleo
  { bg: '#EDE9FE', text: '#5B21B6', border: '#DDD6FE' }, // Violeta
  { bg: '#DBEAFE', text: '#1E40AF', border: '#BFDBFE' }, // Azul royal
  { bg: '#FFEDD5', text: '#9A3412', border: '#FED7AA' }, // Laranja terracota
];

/**
 * Retorna as iniciais do aluno (1 a 2 caracteres)
 */
export function getIniciais(nome) {
  if (!nome || typeof nome !== 'string') return '?';
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) {
    return partes[0].slice(0, 2).toUpperCase();
  }
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

/**
 * Retorna uma paleta de cores determinística para o avatar com base no id ou nome
 */
export function getAvatarColor(idOuNome) {
  const chave = String(idOuNome || 'aluno');
  let hash = 0;
  for (let i = 0; i < chave.length; i++) {
    hash = (hash << 5) - hash + chave.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[index];
}

/**
 * Formata horários removendo segundos (ex: "13:00:00" -> "13:00")
 */
export function formatarHorarioCurto(horario) {
  if (!horario || typeof horario !== 'string') return '';
  const match = horario.match(/^(\d{1,2}:\d{2})/);
  return match ? match[1] : horario;
}

/**
 * Calcula o resumo das presenças (Presentes, Ausentes, Pendentes)
 */
export function calcularResumoFrequencia(alunos = [], frequencias = {}) {
  const total = Array.isArray(alunos) ? alunos.length : 0;
  let presentes = 0;
  let ausentes = 0;
  let pendentes = 0;

  for (const aluno of (alunos || [])) {
    const id = (aluno?.aluno_id ?? aluno?.id)?.toString();
    const status = frequencias[id];
    if (status === 1 || status === '1' || status === true) {
      presentes += 1;
    } else if (status === 0 || status === '0' || status === false) {
      ausentes += 1;
    } else {
      pendentes += 1;
    }
  }

  const respondidos = presentes + ausentes;
  const pctPresenca = total > 0 ? Math.round((presentes / total) * 100) : 0;
  const chamadaConcluida = total > 0 && pendentes === 0;

  return {
    total,
    presentes,
    ausentes,
    pendentes,
    respondidos,
    pctPresenca,
    chamadaConcluida,
  };
}

/**
 * Calcula a quantidade de alterações locais ainda não salvas
 */
export function calcularAlteracoesNaoSalvas(alunos = [], temporarias = {}, salvas = {}) {
  if (!Array.isArray(alunos)) return 0;
  let count = 0;
  for (const aluno of alunos) {
    const id = (aluno?.aluno_id ?? aluno?.id)?.toString();
    if (temporarias[id] !== salvas[id]) {
      count += 1;
    }
  }
  return count;
}

/**
 * Gera um novo mapa de frequências com todos os alunos marcados com determinado status
 */
export function marcarTodosPresenca(alunos = [], status = 1) {
  if (!Array.isArray(alunos)) return {};
  const novoMapa = {};
  for (const aluno of alunos) {
    const id = (aluno?.aluno_id ?? aluno?.id)?.toString();
    if (id) {
      novoMapa[id] = status;
    }
  }
  return novoMapa;
}

/**
 * Verifica se a chamada da aula já foi gravada previamente no banco
 */
export function verificarChamadaPrevia(frequenciasSalvas = {}) {
  const valores = Object.values(frequenciasSalvas || {});
  return valores.length > 0 && valores.some((v) => v !== undefined && v !== null);
}
