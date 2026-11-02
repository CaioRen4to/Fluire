const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

// Convenção do Backend (Python weekday): 0 = segunda-feira .. 6 = domingo
export const DIAS_SEMANA_OPCOES = Object.freeze([
  { valor: 0, sigla: 'Seg', curto: 'Seg', nome: 'segunda-feira', rotulo: 'Segunda-feira' },
  { valor: 1, sigla: 'Ter', curto: 'Ter', nome: 'terça-feira', rotulo: 'Terça-feira' },
  { valor: 2, sigla: 'Qua', curto: 'Qua', nome: 'quarta-feira', rotulo: 'Quarta-feira' },
  { valor: 3, sigla: 'Qui', curto: 'Qui', nome: 'quinta-feira', rotulo: 'Quinta-feira' },
  { valor: 4, sigla: 'Sex', curto: 'Sex', nome: 'sexta-feira', rotulo: 'Sexta-feira' },
  { valor: 5, sigla: 'Sáb', curto: 'Sáb', nome: 'sábado', rotulo: 'Sábado' },
  { valor: 6, sigla: 'Dom', curto: 'Dom', nome: 'domingo', rotulo: 'Domingo' },
]);

const MAPA_NOME_DIA = new Map([
  ['segunda', 0], ['segunda-feira', 0], ['seg', 0],
  ['terca', 1], ['terça', 1], ['terca-feira', 1], ['terça-feira', 1], ['ter', 1],
  ['quarta', 2], ['quarta-feira', 2], ['qua', 2],
  ['quinta', 3], ['quinta-feira', 3], ['qui', 3],
  ['sexta', 4], ['sexta-feira', 4], ['sex', 4],
  ['sabado', 5], ['sábado', 5], ['sab', 5], ['sáb', 5],
  ['domingo', 6], ['dom', 6],
]);

export function dataLocal(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia ? data : null;
}

function formatarISO(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

/** Retorna o índice do dia da semana no padrão do backend (0 = Seg .. 6 = Dom). */
export function diaSemanaIndice(dataOuIso) {
  const d = dataOuIso instanceof Date ? dataOuIso : dataLocal(String(dataOuIso || '').slice(0, 10));
  if (!d || Number.isNaN(d.getTime())) return null;
  return (d.getDay() + 6) % 7;
}

/** Normaliza array ou string de dias da semana (números 0..6 ou textos) para inteiros ordenados e únicos. */
export function normalizarDiasSemana(dias) {
  let lista = dias;
  if (typeof dias === 'string') {
    const limpo = dias.trim().replace(/^[{[]|[}\]]$/g, '');
    lista = limpo ? limpo.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')) : [];
  }
  if (!Array.isArray(lista)) return [];
  const conjunto = new Set();
  for (const item of lista) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      conjunto.add(item);
      continue;
    }
    const texto = String(item ?? '').trim().toLowerCase();
    if (/^[0-6]$/.test(texto)) {
      conjunto.add(Number(texto));
      continue;
    }
    if (MAPA_NOME_DIA.has(texto)) {
      conjunto.add(MAPA_NOME_DIA.get(texto));
    }
  }
  return [...conjunto].sort((a, b) => a - b);
}

/** Calcula horario_inicio + 1 hora no formato HH:MM. */
export function calcularHorarioFimPadrao(horarioInicio) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(horarioInicio ?? '').trim());
  if (!match) return '';
  const hora = Number(match[1]);
  const minuto = Number(match[2]);
  if (hora > 23 || minuto > 59) return '';
  const horaFim = (hora + 1) % 24;
  return `${String(horaFim).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`;
}

export function formatarDiasSemana(dias, completo = false) {
  const normalizados = normalizarDiasSemana(dias);
  if (normalizados.length === 0) return '';
  return normalizados
    .map((idx) => {
      const op = DIAS_SEMANA_OPCOES.find((d) => d.valor === idx);
      return op ? (completo ? op.rotulo : op.sigla) : '';
    })
    .filter(Boolean)
    .join(', ');
}

export function formatarRecorrenciaTurma(turma) {
  if (!turma || typeof turma !== 'object') return 'Semanal';
  const tipo = String(turma.tipoRecorrencia || turma.tipo_recorrencia || '').toLowerCase().trim();
  if (!tipo) {
    return String(turma.frequencia || 'Semanal');
  }
  if (tipo === 'diaria') return 'Diária (Seg a Dom)';
  if (tipo === 'semanal') {
    const diasTxt = formatarDiasSemana(turma.diasSemana ?? turma.dias_semana);
    return diasTxt ? `Semanal · ${diasTxt}` : 'Semanal';
  }
  if (tipo === 'mensal') {
    const diaMes = turma.diaMes ?? turma.dia_mes;
    return diaMes ? `Mensal · Dia ${diaMes}` : 'Mensal';
  }
  if (tipo === 'pontual') return 'Aula Pontual';
  if (tipo === 'reposicao') return 'Reposição';
  if (tipo === 'avulsa') return 'Aula Avulsa';
  return tipo.charAt(0).toUpperCase() + tipo.slice(1);
}

export function dataAulaISO(aula) {
  const bruta = aula?.data || aula?.dataAula || aula?.data_aula || aula?.dataInicio || aula?.data_inicio || '';
  return typeof bruta === 'string' ? bruta.split('T')[0].split(' ')[0] : '';
}

export function turmaOcorreNaData(turma, iso) {
  const data = dataLocal(iso);
  if (!data || !turma || typeof turma !== 'object') return false;
  if (turma.ativo === false || turma.ativo === 0) return false;

  const tipo = String(turma.tipoRecorrencia || turma.tipo_recorrencia || '').toLowerCase().trim();
  if (!tipo) {
    return dataAulaISO(turma) === iso;
  }

  const inicioBruto = String(turma.dataInicio || turma.data_inicio || '').slice(0, 10);
  const fimBruto = String(turma.dataFim || turma.data_fim || '').slice(0, 10);

  if (inicioBruto && dataLocal(inicioBruto) && iso < inicioBruto) return false;
  if (fimBruto && dataLocal(fimBruto) && iso > fimBruto) return false;

  if (tipo === 'diaria') return true;

  if (tipo === 'semanal') {
    const dias = normalizarDiasSemana(turma.diasSemana ?? turma.dias_semana);
    const dow = diaSemanaIndice(data);
    if (dias.length > 0) return dias.includes(dow);
    if (inicioBruto && dataLocal(inicioBruto)) return diaSemanaIndice(inicioBruto) === dow;
    const dataRef = dataAulaISO(turma);
    return Boolean(dataRef) && diaSemanaIndice(dataRef) === dow;
  }

  if (tipo === 'mensal') {
    const diaMes = Number(turma.diaMes ?? turma.dia_mes) || (dataLocal(inicioBruto)?.getDate() ?? null);
    return diaMes === data.getDate();
  }

  if (tipo === 'pontual' || tipo === 'reposicao' || tipo === 'avulsa') {
    const alvo = inicioBruto || dataAulaISO(turma);
    return Boolean(alvo) && alvo === iso;
  }

  return dataAulaISO(turma) === iso;
}

export function vinculoAtivoNaData(vinculo, iso) {
  if (!vinculo || typeof vinculo !== 'object') return false;
  if (vinculo.ativo === false || vinculo.ativo === 0) return false;
  const temRecorrencia = Boolean(
    vinculo.tipoRecorrencia ||
    vinculo.tipo_recorrencia ||
    (Array.isArray(vinculo.diasSemana) && vinculo.diasSemana.length > 0) ||
    (Array.isArray(vinculo.dias_semana) && vinculo.dias_semana.length > 0) ||
    vinculo.dataInicio ||
    vinculo.data_inicio
  );
  if (!temRecorrencia) return true;
  return turmaOcorreNaData(vinculo, iso);
}

export function aulaNaData(aula, iso) {
  return turmaOcorreNaData(aula, iso);
}

export function aulasNaData(aulas, iso) {
  if (!Array.isArray(aulas)) return [];
  return aulas.filter((aula) => aulaNaData(aula, iso));
}

export function contagemAulasNaSemana(aulas, referenciaISO) {
  const referencia = dataLocal(referenciaISO);
  const contagem = [0, 0, 0, 0, 0, 0, 0];
  if (!referencia || !Array.isArray(aulas)) return contagem;

  const deslocamento = referencia.getDay() === 0 ? 6 : referencia.getDay() - 1;
  const inicio = new Date(
    referencia.getFullYear(),
    referencia.getMonth(),
    referencia.getDate() - deslocamento,
  );

  for (let i = 0; i < 7; i += 1) {
    const diaData = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    const isoDia = formatarISO(diaData);
    for (const aula of aulas) {
      if (aulaNaData(aula, isoDia)) {
        contagem[i] += 1;
      }
    }
  }

  return contagem;
}

export function camposDataAula(aula) {
  const iso = dataAulaISO(aula);
  const data = dataLocal(iso);
  if (!data) throw new Error('Selecione uma data válida para a aula.');
  return { data: iso, data_aula: iso, dia_semana: DIAS[data.getDay()] };
}

export function formatarDataAula(aula) {
  return dataLocal(dataAulaISO(aula))?.toLocaleDateString('pt-BR') || 'Data não informada';
}
