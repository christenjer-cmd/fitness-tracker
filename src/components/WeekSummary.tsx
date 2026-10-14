import { useMemo } from 'react';
import { useStore } from '../store/useStore';
import { formatMinutes, weekBounds } from '../utils';

interface Totals {
  sessions: number;
  km: number;
  minutes: number;
}

function emptyTotals(): Totals {
  return { sessions: 0, km: 0, minutes: 0 };
}

/** Flèche et pourcentage par rapport à la semaine précédente. */
function Delta({ current, previous }: { current: number; previous: number }) {
  // Sans point de comparaison, un pourcentage n'aurait aucun sens.
  if (previous <= 0) {
    if (current <= 0) return null;
    return <span className="text-[10px] text-slate-600">nouveau</span>;
  }
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return <span className="text-[10px] text-slate-600">stable</span>;
  const up = change > 0;
  return (
    <span className={`text-[10px] font-semibold ${up ? 'text-accent' : 'text-slate-500'}`}>
      {up ? '▲' : '▼'} {Math.abs(change)} %
    </span>
  );
}

export default function WeekSummary() {
  const workouts = useStore((s) => s.workouts);
  const runs = useStore((s) => s.runs);

  const { current, previous, lastActivity } = useMemo(() => {
    const { thisWeekStart, lastWeekStart } = weekBounds();
    const current = emptyTotals();
    const previous = emptyTotals();

    const bucket = (date: string) => {
      if (date >= thisWeekStart) return current;
      if (date >= lastWeekStart) return previous;
      return undefined;
    };

    for (const w of workouts) {
      if (!w.finishedAt) continue;
      const target = bucket(w.date);
      if (!target) continue;
      target.sessions += 1;
      target.minutes += Math.max(
        0,
        (new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60000
      );
    }

    for (const r of runs) {
      const target = bucket(r.date);
      if (!target) continue;
      target.sessions += 1;
      target.km += r.distanceKm;
      target.minutes += r.durationMin;
    }

    // Date la plus récente, toutes activités confondues.
    const dates = [
      ...workouts.filter((w) => w.finishedAt).map((w) => w.date),
      ...runs.map((r) => r.date),
    ].sort();
    const lastActivity = dates[dates.length - 1];

    return { current, previous, lastActivity };
  }, [workouts, runs]);

  // Sans le moindre historique, le bloc n'apporterait que du vide.
  if (!lastActivity) return null;

  const daysSince = Math.floor(
    (Date.now() - new Date(`${lastActivity}T12:00:00`).getTime()) / 86400000
  );

  const tiles = [
    { label: 'Activités', value: String(current.sessions), now: current.sessions, before: previous.sessions },
    {
      label: 'Distance',
      value: current.km > 0 ? `${current.km.toFixed(1)}` : '0',
      unit: 'km',
      now: current.km,
      before: previous.km,
    },
    { label: 'Temps', value: formatMinutes(current.minutes), now: current.minutes, before: previous.minutes },
  ];

  return (
    <div className="card p-4 mb-4">
      <div className="flex items-baseline justify-between mb-3 gap-2">
        <p className="label-micro">Cette semaine</p>
        <p className="text-[10px] text-slate-600 shrink-0">vs semaine passée</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
            <p className="label-micro">{t.label}</p>
            <p className="text-lg font-bold tabular-nums leading-tight mt-0.5 text-gradient">
              {t.value}
              {t.unit && <span className="text-xs font-normal text-slate-400"> {t.unit}</span>}
            </p>
            <Delta current={t.now} previous={t.before} />
          </div>
        ))}
      </div>

      {current.sessions === 0 && daysSince >= 2 && (
        <p className="text-xs text-slate-500 mt-3">
          Rien enregistré cette semaine. Dernière activité il y a {daysSince} jours.
        </p>
      )}
    </div>
  );
}
