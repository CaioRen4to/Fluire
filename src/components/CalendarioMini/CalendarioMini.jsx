import { useState } from 'react';
import './CalendarioMini.css';

const MESES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const MESES_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const DOW_SIGLAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const DOW_NOMES = [
  'domingo', 'segunda-feira', 'terça-feira',
  'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado',
];

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function offsetInicioSemana(date) {
  const dow = date.getDay();
  return dow === 0 ? 6 : dow - 1;
}

export default function CalendarioMini({ selectedDate, onSelect, diasComAula = new Set(), possuiAulaNaData = null }) {
  const [prevTime, setPrevTime] = useState(selectedDate.getTime());
  const [viewAno, setViewAno] = useState(selectedDate.getFullYear());
  const [viewMes, setViewMes] = useState(selectedDate.getMonth());

  if (selectedDate.getTime() !== prevTime) {
    setPrevTime(selectedDate.getTime());
    setViewAno(selectedDate.getFullYear());
    setViewMes(selectedDate.getMonth());
  }

  const hoje = new Date();

  const irMesAnterior = () => {
    if (viewMes === 0) { setViewAno(y => y - 1); setViewMes(11); }
    else setViewMes(m => m - 1);
  };

  const irProximoMes = () => {
    if (viewMes === 11) { setViewAno(y => y + 1); setViewMes(0); }
    else setViewMes(m => m + 1);
  };

  const primeiroDia = new Date(viewAno, viewMes, 1);
  const offset = offsetInicioSemana(primeiroDia);
  const diasNoMes = new Date(viewAno, viewMes + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= diasNoMes; d++) {
    cells.push(new Date(viewAno, viewMes, d));
  }

  return (
    <div className="cal-mini" role="group" aria-label={`Calendario ${MESES_PT[viewMes]} ${viewAno}`}>
      <div className="cal-mini__header">
        <button type="button" className="cal-mini__nav" onClick={irMesAnterior} aria-label="Mes anterior">
          <span aria-hidden="true" className="material-icons">chevron_left</span>
        </button>
        <span className="cal-mini__mesano">{MESES_PT[viewMes]} {viewAno}</span>
        <button type="button" className="cal-mini__nav" onClick={irProximoMes} aria-label="Proximo mes">
          <span aria-hidden="true" className="material-icons">chevron_right</span>
        </button>
      </div>

      <div className="cal-mini__grid" role="grid">
        {DOW_SIGLAS.map(s => (
          <span key={s} className="cal-mini__dow" role="columnheader">{s}</span>
        ))}

        {cells.map((date, i) => {
          if (!date) return <span key={`gap-${i}`} aria-hidden="true" />;

          const isSel  = isSameDay(date, selectedDate);
          const isHoje = isSameDay(date, hoje);
          const nomeDia = DOW_NOMES[date.getDay()];
          const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
          const temAula = typeof possuiAulaNaData === 'function'
            ? possuiAulaNaData(isoDate)
            : (diasComAula.has(isoDate) || diasComAula.has(nomeDia));

          const classes = [
            'cal-mini__dia',
            isSel            ? 'cal-mini__dia--sel'  : '',
            isHoje && !isSel ? 'cal-mini__dia--hoje' : '',
          ].filter(Boolean).join(' ');

          return (
            <button
              key={date.getTime()}
              type="button"
              className={classes}
              onClick={() => onSelect(date)}
              aria-label={`${date.getDate()} de ${MESES_FULL[date.getMonth()]} de ${date.getFullYear()}`}
              aria-pressed={isSel}
              role="gridcell"
            >
              <span className="cal-mini__dia-num">{date.getDate()}</span>
              {temAula && <span className="cal-mini__dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}