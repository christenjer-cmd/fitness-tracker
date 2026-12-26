import { useMemo, useState } from 'react';
import { addDays } from '../../coach/plan';
import { calendarMarks, type CycleDay, type CycleSettings, type Flow } from '../../cycle/cycle';
import { themeColor } from '../../theme';
import { toLocalISODate } from '../../utils';
import { ChevronIcon } from '../icons';

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const FLOW_ALPHA: Record<Flow, number> = { traces: 0.3, leger: 0.55, moyen: 0.8, abondant: 1 };

function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0, 12).getDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= count; d++) cells.push(toLocalISODate(new Date(year, month, d, 12)));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function CycleCalendar({
  days,
  settings,
  today,
  onPick,
}: {
  days: Record<string, CycleDay>;
  settings: CycleSettings;
  today: string;
  onPick: (date: string) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date(`${today}T12:00:00`);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const cells = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor]);
  const first = cells.find(Boolean)!;
  const last = [...cells].reverse().find(Boolean)!;
  const marks = useMemo(() => calendarMarks(days, settings, today, first, last), [days, settings, today, first, last]);

  const move = (delta: number) =>
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1, 12);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  // Pas plus de 4 mois dans le futur : au-delà, les estimations n'ont plus de sens.
  const limit = addDays(today, 120);
  const canNext = toLocalISODate(new Date(cursor.year, cursor.month + 1, 1, 12)) <= limit;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => move(-1)} className="btn-soft w-9 h-9 grid place-items-center" aria-label="Mois précédent">
          <ChevronIcon className="w-4 h-4 rotate-90" />
        </button>
        <p className="font-semibold">
          {MONTHS[cursor.month]} {cursor.year}
        </p>
        <button
          onClick={() => move(1)}
          disabled={!canNext}
          className="btn-soft w-9 h-9 grid place-items-center disabled:opacity-40"
          aria-label="Mois suivant"
        >
          <ChevronIcon className="w-4 h-4 -rotate-90" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="text-[10px] text-slate-500 py-1">
            {w}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={i} />;
          const m = marks[date] ?? {};
          const isToday = date === today;
          const future = date > today;
          const style: React.CSSProperties = {};
          if (m.flow) style.background = themeColor('accent', FLOW_ALPHA[m.flow]);
          else if (m.fertile) style.background = themeColor('cyan', 0.18);
          if (m.predicted && !m.flow) style.border = `1.5px dashed ${themeColor('accent', 0.7)}`;
          if (m.ovulation) style.boxShadow = `inset 0 0 0 2px ${themeColor('cyan')}`;
          const strong = m.flow && FLOW_ALPHA[m.flow] >= 0.55;
          return (
            <button
              key={date}
              onClick={() => !future && onPick(date)}
              disabled={future}
              className={`relative aspect-square rounded-full grid place-items-center text-xs tabular-nums transition active:scale-95 ${
                strong ? 'text-accent-ink font-semibold' : future ? 'text-slate-500' : 'text-slate-300'
              } ${isToday ? 'ring-2 ring-slate-400 ring-offset-1 ring-offset-transparent font-bold' : ''}`}
              style={style}
              aria-label={`${Number(date.slice(8))} ${MONTHS[cursor.month]}${m.flow ? ', règles notées' : ''}${
                m.predicted ? ', règles prévues' : ''
              }${m.fertile ? ', fenêtre fertile estimée' : ''}`}
            >
              {Number(date.slice(8))}
              {m.symptoms && (
                <span
                  className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
                  style={{ background: strong ? themeColor('accent-ink') : themeColor('slate-400') }}
                />
              )}
            </button>
          );
        })}
      </div>

      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
        <Legend swatch={{ background: themeColor('accent', 0.8) }} label="Règles notées" />
        <Legend swatch={{ border: `1.5px dashed ${themeColor('accent', 0.7)}` }} label="Règles prévues" />
        {!settings.hormonal && (
          <>
            <Legend swatch={{ background: themeColor('cyan', 0.18) }} label="Fenêtre fertile (estim.)" />
            <Legend swatch={{ boxShadow: `inset 0 0 0 2px ${themeColor('cyan')}` }} label="Ovulation (estim.)" />
          </>
        )}
        <li className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 grid place-items-center">
            <span className="w-1 h-1 rounded-full" style={{ background: themeColor('slate-400') }} />
          </span>
          Symptômes ou note
        </li>
      </ul>
      <p className="text-[11px] text-slate-500 mt-2">Touche un jour passé pour le compléter.</p>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: React.CSSProperties; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={swatch} />
      {label}
    </li>
  );
}
