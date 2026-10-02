// Dados demonstrativos para a tela: não consultam a API nem identificam alunos pelo link.
const FORMATO_DATA_ESTUDIO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const HORARIOS = [
  ['08:00', '09:00'],
  ['10:00', '11:00'],
  ['16:00', '17:00'],
  ['18:00', '19:00'],
];

function hojeNoEstudio() {
  const partes = FORMATO_DATA_ESTUDIO.formatToParts(new Date());
  const campo = (tipo) => partes.find((parte) => parte.type === tipo).value;
  return `${campo('year')}-${campo('month')}-${campo('day')}`;
}

function adicionarDias(dataISO, quantidade) {
  const [ano, mes, dia] = dataISO.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + quantidade)).toISOString().slice(0, 10);
}

export function criarReagendamentoDemo() {
  const amanha = adicionarDias(hojeNoEstudio(), 1);
  const aulaAtual = {
    id: `demo-${amanha}-0800`,
    data: amanha,
    nome: 'Pilates',
    horarioInicio: '08:00',
    horarioFim: '09:00',
    professorNome: 'Camila',
  };
  const datas = Array.from({ length: 14 }, (_, indice) => adicionarDias(amanha, indice));
  const aulas = datas.flatMap((data, indiceDia) => {
    const [ano, mes, dia] = data.split('-').map(Number);
    if (new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay() === 0) return [];

    return HORARIOS
      .filter(([inicio]) => data !== aulaAtual.data || inicio !== aulaAtual.horarioInicio)
      .map(([horarioInicio, horarioFim], indiceHorario) => ({
        id: `demo-${data}-${horarioInicio.replace(':', '')}`,
        data,
        nome: 'Pilates',
        horarioInicio,
        horarioFim,
        professorNome: 'Camila',
        vagasDisponiveis: horarioInicio === '10:00' && indiceDia % 3 === 0
          ? 0
          : 1 + ((indiceDia + indiceHorario) % 3),
      }));
  });

  return { aluno: { nome: 'Mariana' }, aulaAtual, datas, aulas };
}
