const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export function dataLocal(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [ano, mes, dia] = iso.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia ? data : null;
}

export function dataAulaISO(aula) {
  return aula?.data || aula?.dataAula || aula?.data_aula || '';
}

export function aulaNaData(aula, iso) {
  return Boolean(dataLocal(iso)) && dataAulaISO(aula) === iso;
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
  const inicioUTC = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());

  for (const aula of aulas) {
    const data = dataLocal(dataAulaISO(aula));
    if (!data) continue;
    const dataUTC = Date.UTC(data.getFullYear(), data.getMonth(), data.getDate());
    const indice = Math.round((dataUTC - inicioUTC) / 86400000);
    if (indice >= 0 && indice < 7) contagem[indice] += 1;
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
