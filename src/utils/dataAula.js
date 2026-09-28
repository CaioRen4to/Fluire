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

export function camposDataAula(aula) {
  const iso = dataAulaISO(aula);
  const data = dataLocal(iso);
  if (!data) throw new Error('Selecione uma data válida para a aula.');
  return { data: iso, data_aula: iso, dia_semana: DIAS[data.getDay()] };
}

export function formatarDataAula(aula) {
  return dataLocal(dataAulaISO(aula))?.toLocaleDateString('pt-BR') || 'Data não informada';
}
