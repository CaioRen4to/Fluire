// Limite de alunos por horário da agenda. Altere aqui para mudar o padrão do app.
export const CAPACIDADE_MAXIMA_AULA = 5;


// Períodos da grade fixa (horas cheias, fim exclusivo): 09:00 às 21:00.
export const PERIODOS_AGENDA = [
  { id: 'manha', rotulo: 'Manhã', icone: 'wb_twilight', inicio: 9, fim: 12 },
  { id: 'tarde', rotulo: 'Tarde', icone: 'light_mode', inicio: 12, fim: 18 },
  { id: 'noite', rotulo: 'Noite', icone: 'dark_mode', inicio: 18, fim: 21 },
];

