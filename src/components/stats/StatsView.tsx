import { useMemo, useState } from 'react';
import { useStore } from '../../store/useStore';
import { useCoachStore } from '../../store/useCoachStore';
import { MUSCLE_GROUP_LABELS } from '../../data/exercises';
import { DAY_LABELS, formatKg, formatShort, todayISO } from '../../coach/plan';
import { formatMinutes } from '../../utils';
import {
  activityByDay,
  calendarWeeks,
  change,
  formatPace,
  formatSeconds,
  formatVolume,
  monthlyTotals,
  PERIODS,
  runRecords,
  setsByMuscle,
  strengthRecords,
  summarize,
  weekdayCounts,
  weeklyStreaks,
  windows,
  type Period,
  type RunPr,
  type RunRecord,
  type StrengthPr,
} from '../../stats';
import { ColumnChart, HorizontalBars } from './charts';
import { FlameIcon, RunIcon, TrophyIcon } from '../icons';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const CALENDAR_WEEKS = 18;

export default function StatsView() {
  const workouts = useStore((s) => s.workouts);
  const runs = useStore((s) => s.runs);
  const allExercises = useStore((s) => s.allExercises);
  const weights = useCoachStore((s) => s.weights);
  const today = todayISO();
  // Période de départ : la plus courte qui contient de l'activité. Après une
  // pause, on ouvre sur la dernière année plutôt que sur une page de zéros.
  const [period, setPeriod] = useState<Period>(() => {
    const candidates: Period[] = ['90j', '365j'];
    const found = candidates.find((p) => summarize(workouts, runs, windows(p, today, null).current).activeDays > 0);
    return found ?? 'tout';
  });

  const exercisesById = useMemo(
    () => Object.fromEntries(allExercises().map((e) => [e.id, e])),
    // La liste change avec les exercices créés, eux-mêmes ajoutés avec des séances.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workouts]
  );

  const firstDate = useMemo(() => {
    const dates = [...workouts.filter((w) => w.finishedAt).map((w) => w.date), ...runs.map((r) => r.date)];
    return dates.length > 0 ? dates.reduce((a, b) => (a < b ? a : b)) : null;
  }, [workouts, runs]);

  const { current, previous } = windows(period, today, firstDate);
  const summary = useMemo(() => summarize(workouts, runs, current), [workouts, runs, current.from, current.to]);
  const before = useMemo(
    () => (previous ? summarize(workouts, runs, previous) : null),
    [workouts, runs, previous?.from, previous?.to]
  );
  const strength = useMemo(() => strengthRecords(workouts, exercisesById), [workouts, exercisesById]);
  const running = useMemo(() => runRecords(runs), [runs]);
  const days = useMemo(() => activityByDay(workouts, runs), [workouts, runs]);
  const streaks = useMemo(() => weeklyStreaks(days, today), [days, today]);
  const weekdays = useMemo(() => weekdayCounts(days, current), [days, current.from, current.to]);
  const calendar = useMemo(() => calendarWeeks(days, today, CALENDAR_WEEKS), [days, today]);
  const months = useMemo(() => monthlyTotals(workouts, runs, today, 12), [workouts, runs, today]);
  const muscles = useMemo(
    () => setsByMuscle(workouts, exercisesById, current),
    [workouts, exercisesById, current.from, current.to]
  );

  const recentPrs = useMemo(() => {
    type Entry = { date: string; strength?: StrengthPr; run?: RunPr };
    const list: Entry[] = [
      ...strength.prs.map((p) => ({ date: p.date, strength: p })),
      ...running.prs.map((p) => ({ date: p.date, run: p })),
    ];
    return list.filter((e) => e.date >= current.from && e.date <= current.to).sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [strength.prs, running.prs, current.from, current.to]);

  const weightChange = useMemo(() => {
    const inPeriod = weights.filter((w) => w.date >= current.from && w.date <= current.to).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (inPeriod.length < 2) return null;
    return { from: inPeriod[0].kg, to: inPeriod[inPeriod.length - 1].kg };
  }, [weights, current.from, current.to]);

  if (!firstDate) {
    return (
      <div className="card p-6 text-center text-sm text-slate-500">
        Les statistiques apparaîtront après ta première séance ou ta première course.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5" role="group" aria-label="Période">
        {PERIODS.map((p) => (
          <button key={p.id} onClick={() => setPeriod(p.id)} className={period === p.id ? 'chip-on flex-1' : 'chip-off flex-1'}>
            {p.label}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-2 gap-2">
        <Tile label="Séances de muscu" value={String(summary.workouts)} delta={change(summary.workouts, before?.workouts)} />
        <Tile label="Charge soulevée" value={formatVolume(summary.volumeKg)} delta={change(summary.volumeKg, before?.volumeKg)} />
        <Tile
          label="Course"
          value={`${summary.runKm.toLocaleString('fr-CH', { maximumFractionDigits: 1 })} km`}
          hint={`${summary.runs} sortie${summary.runs > 1 ? 's' : ''}`}
          delta={change(summary.runKm, before?.runKm)}
        />
        <Tile
          label="Jours actifs"
          value={String(summary.activeDays)}
          hint={`${formatMinutes(summary.minutes)} au total`}
          delta={change(summary.activeDays, before?.activeDays)}
        />
        {summary.cardio > 0 && (
          <Tile
            label="Cardio et marche"
            value={String(summary.cardio)}
            hint={summary.cardioKm > 0 ? `${summary.cardioKm.toLocaleString('fr-CH', { maximumFractionDigits: 1 })} km` : undefined}
            delta={change(summary.cardio, before?.cardio)}
          />
        )}
        {weightChange && (
          <Tile
            label="Poids"
            value={`${weightChange.to - weightChange.from > 0 ? '+' : ''}${formatKg(weightChange.to - weightChange.from)} kg`}
            hint={`${formatKg(weightChange.from)} → ${formatKg(weightChange.to)} kg`}
          />
        )}
      </section>
      {before && <p className="text-[11px] text-slate-600 -mt-2">Les flèches comparent à la période précédente de même durée.</p>}

      <RecentRecords entries={recentPrs} names={exercisesById} />

      <section className="card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">Régularité</h3>
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <FlameIcon className="w-4 h-4 text-amber-300" />
            {streaks.current} semaine{streaks.current > 1 ? 's' : ''} d'affilée
            <span className="text-slate-600">· record {streaks.best}</span>
          </span>
        </div>
        <ActivityCalendar weeks={calendar} />
        <div>
          <p className="text-xs text-slate-400 mb-2">Activités par jour de la semaine, sur la période</p>
          <ColumnChart
            label="Activités par jour de la semaine"
            data={weekdays.map((count, i) => ({ key: DAY_LABELS[i], label: DAY_LABELS[i], value: count, title: `${DAY_LABELS[i]} : ${count} activité${count > 1 ? 's' : ''}` }))}
            format={(v) => String(v)}
          />
        </div>
      </section>

      {running.records.length > 0 && <RunRecords records={running.records} />}

      <StrengthTable bests={strength.bests} names={exercisesById} />

      <section className="card p-4 space-y-4">
        <h3 className="font-bold">Évolution sur 12 mois</h3>
        <div>
          <p className="text-xs text-slate-400 mb-2">Séances de musculation par mois</p>
          <ColumnChart
            label="Séances de musculation par mois"
            data={months.map((m) => {
              const name = MONTHS[Number(m.month.slice(5)) - 1];
              return { key: m.month, label: name.slice(0, 1).toUpperCase(), value: m.workouts, title: `${name} ${m.month.slice(0, 4)} : ${m.workouts} séance${m.workouts > 1 ? 's' : ''}` };
            })}
            format={(v) => String(v)}
          />
        </div>
        {months.some((m) => m.runKm > 0) && (
          <div>
            <p className="text-xs text-slate-400 mb-2">Kilomètres de course par mois</p>
            <ColumnChart
              label="Kilomètres de course par mois"
              data={months.map((m) => {
                const name = MONTHS[Number(m.month.slice(5)) - 1];
                const km = Math.round(m.runKm * 10) / 10;
                return { key: m.month, label: name.slice(0, 1).toUpperCase(), value: km, title: `${name} ${m.month.slice(0, 4)} : ${km.toLocaleString('fr-CH')} km` };
              })}
              format={(v) => `${v.toLocaleString('fr-CH', { maximumFractionDigits: 1 })} km`}
            />
          </div>
        )}
      </section>

      {muscles.length > 0 && (
        <section className="card p-4 space-y-3">
          <div>
            <h3 className="font-bold">Ce que tu travailles</h3>
            <p className="text-xs text-slate-400 mt-0.5">Séries par groupe musculaire principal, sur la période</p>
          </div>
          <HorizontalBars
            label="Séries par groupe musculaire"
            data={muscles.map((m) => ({ key: m.group, label: MUSCLE_GROUP_LABELS[m.group], value: m.sets }))}
            unit="séries"
          />
        </section>
      )}
    </div>
  );
}

function Tile({ label, value, hint, delta }: { label: string; value: string; hint?: string; delta?: number | null }) {
  return (
    <div className="card p-3">
      <p className="text-[11px] text-slate-500 font-medium">{label}</p>
      <p className="text-xl font-bold tabular-nums leading-tight mt-1">{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
        {delta !== undefined && delta !== null && Math.abs(delta) >= 1 && (
          <span className={delta > 0 ? 'text-accent font-semibold' : 'text-slate-400 font-semibold'}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(Math.round(delta))} %{hint ? ' · ' : ''}
          </span>
        )}
        {hint}
      </p>
    </div>
  );
}

function prText(pr: StrengthPr): { value: string; previous: string } {
  if (pr.kind === 'charge') {
    return { value: `${formatKg(pr.value)} kg${pr.reps ? ` × ${pr.reps}` : ''}`, previous: `avant ${formatKg(pr.previous)} kg` };
  }
  if (pr.kind === 'force') {
    return { value: `force estimée ${Math.round(pr.value)} kg`, previous: `avant ${Math.round(pr.previous)} kg` };
  }
  return { value: `${pr.value} répétitions`, previous: `avant ${pr.previous}` };
}

function runValue(key: RunRecord['key'], value: number): string {
  if (key === 'longest' || key === 'walk') return `${value.toLocaleString('fr-CH', { maximumFractionDigits: 2 })} km`;
  if (key === 'pace') return formatPace(value);
  return formatSeconds(value);
}

function RecentRecords({
  entries,
  names,
}: {
  entries: { date: string; strength?: StrengthPr; run?: RunPr }[];
  names: Record<string, { name: string } | undefined>;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.slice(0, 6);
  return (
    <section className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <TrophyIcon className="w-5 h-5 text-amber-300" />
        <h3 className="font-bold flex-1">Records de la période</h3>
        <span className="text-xs text-slate-500 tabular-nums">{entries.length}</span>
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-500">Pas de nouveau record sur cette période. Le prochain est peut-être pour cette semaine.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((e, i) => {
            const text = e.strength
              ? { title: names[e.strength.exerciseId]?.name ?? 'Exercice', ...prText(e.strength) }
              : {
                  title: e.run!.label,
                  value: runValue(e.run!.key, e.run!.value),
                  previous: `avant ${runValue(e.run!.key, e.run!.previous)}`,
                };
            return (
              <li key={`${e.date}-${i}`} className="flex items-start gap-3 rounded-xl bg-black/20 border border-white/[0.05] px-3 py-2">
                <span className="w-8 h-8 rounded-lg grid place-items-center bg-amber-300/10 shrink-0 mt-0.5">
                  {e.run ? <RunIcon className="w-4 h-4 text-amber-300" /> : <TrophyIcon className="w-4 h-4 text-amber-300" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold truncate">{text.title}</span>
                  <span className="block text-xs text-slate-300 tabular-nums">{text.value}</span>
                  <span className="block text-[11px] text-slate-500 tabular-nums">{text.previous}</span>
                </span>
                <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">{formatShort(e.date)}</span>
              </li>
            );
          })}
        </ul>
      )}
      {entries.length > 6 && (
        <button onClick={() => setAll((v) => !v)} className="mt-3 text-xs text-slate-400 underline underline-offset-4">
          {all ? 'Voir moins' : `Voir les ${entries.length} records`}
        </button>
      )}
    </section>
  );
}

function RunRecords({ records }: { records: RunRecord[] }) {
  return (
    <section className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <RunIcon className="w-5 h-5 text-slate-400" />
        <h3 className="font-bold">Records de course</h3>
      </div>
      <ul className="divide-y divide-white/[0.06]">
        {records.map((r) => (
          <li key={r.key} className="flex items-baseline gap-3 py-2">
            <span className="text-sm text-slate-300 flex-1 min-w-0">{r.label}</span>
            <span className="text-sm font-semibold tabular-nums">
              {r.estimated && <span className="text-slate-500 font-normal">env. </span>}
              {runValue(r.key, r.value)}
            </span>
            <span className="text-[11px] text-slate-500 w-14 text-right tabular-nums">{formatShort(r.date)}</span>
          </li>
        ))}
      </ul>
      {records.some((r) => r.estimated) && (
        <p className="text-[11px] text-slate-600 mt-2">
          « env. » : déduit de l'allure moyenne d'une sortie de cette distance, la montre n'ayant pas transmis de chrono.
        </p>
      )}
    </section>
  );
}

function StrengthTable({
  bests,
  names,
}: {
  bests: ReturnType<typeof strengthRecords>['bests'];
  names: Record<string, { name: string } | undefined>;
}) {
  const [all, setAll] = useState(false);
  if (bests.length === 0) return null;
  const shown = all ? bests : bests.slice(0, 8);
  return (
    <section className="card p-4">
      <div className="flex items-center gap-2 mb-1">
        <TrophyIcon className="w-5 h-5 text-slate-400" />
        <h3 className="font-bold">Records par exercice</h3>
      </div>
      <p className="text-xs text-slate-500 mb-3">Du plus pratiqué au moins pratiqué, depuis le début.</p>
      <ul className="divide-y divide-white/[0.06]">
        {shown.map((b) => {
          const gain = b.firstEstimate > 0 && b.bestEstimate > b.firstEstimate ? ((b.bestEstimate - b.firstEstimate) / b.firstEstimate) * 100 : 0;
          return (
            <li key={b.exerciseId} className="py-2.5">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold flex-1 min-w-0 truncate">{names[b.exerciseId]?.name ?? 'Exercice'}</span>
                <span className="text-sm font-bold tabular-nums">
                  {b.bodyweight ? `${b.maxReps} rép.` : `${formatKg(b.maxWeight)} kg × ${b.maxWeightReps}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                {b.sessions} séance{b.sessions > 1 ? 's' : ''} · record le {formatShort(b.bodyweight ? b.maxRepsDate : b.maxWeightDate)}
                {!b.bodyweight && b.bestEstimate > 0 && ` · force estimée ${Math.round(b.bestEstimate)} kg`}
                {gain >= 1 && <span className="text-accent font-semibold"> · +{Math.round(gain)} % depuis le début</span>}
              </p>
            </li>
          );
        })}
      </ul>
      {bests.length > 8 && (
        <button onClick={() => setAll((v) => !v)} className="mt-2 text-xs text-slate-400 underline underline-offset-4">
          {all ? 'Voir moins' : `Voir les ${bests.length} exercices`}
        </button>
      )}
    </section>
  );
}

/** Calendrier façon carnet : une colonne par semaine, une case par jour. */
function ActivityCalendar({ weeks }: { weeks: ReturnType<typeof calendarWeeks> }) {
  const [selected, setSelected] = useState<string | null>(null);
  const level = (minutes: number, count: number) => {
    if (count === 0) return 0;
    if (minutes < 30) return 1;
    if (minutes < 60) return 2;
    if (minutes < 100) return 3;
    return 4;
  };
  const shades = ['bg-white/[0.05]', 'bg-accent/30', 'bg-accent/50', 'bg-accent/75', 'bg-accent'];
  const picked = weeks.flat().find((d) => d.date === selected);
  const total = weeks.flat().filter((d) => d.count > 0).length;

  return (
    <div>
      <div className="flex gap-[3px]" role="grid" aria-label={`Calendrier des ${weeks.length} dernières semaines : ${total} jours actifs`}>
        <div className="flex flex-col gap-[3px] pr-1" aria-hidden="true">
          {DAY_LABELS.map((d, i) => (
            <span key={d} className="h-[13px] text-[9px] leading-[13px] text-slate-600">
              {i % 2 === 0 ? d.slice(0, 1) : ''}
            </span>
          ))}
        </div>
        {weeks.map((column, i) => (
          <div key={i} className="flex flex-col gap-[3px] flex-1" role="row">
            {column.map((day) => (
              <button
                key={day.date}
                role="gridcell"
                disabled={day.future}
                onClick={() => setSelected(day.date === selected ? null : day.date)}
                aria-label={`${formatShort(day.date)} : ${day.count === 0 ? 'repos' : `${day.count} activité${day.count > 1 ? 's' : ''}, ${Math.round(day.minutes)} min`}`}
                className={`h-[13px] w-full rounded-[3px] ${day.future ? 'opacity-0' : shades[level(day.minutes, day.count)]} ${
                  selected === day.date ? 'ring-2 ring-slate-200' : ''
                }`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
        <span className="tabular-nums">
          {picked
            ? `${formatShort(picked.date)} : ${picked.count === 0 ? 'repos' : `${picked.count} activité${picked.count > 1 ? 's' : ''} · ${Math.round(picked.minutes)} min`}`
            : `${total} jours actifs sur ${weeks.length} semaines`}
        </span>
        <span className="flex items-center gap-1" aria-hidden="true">
          moins
          {shades.map((s) => (
            <span key={s} className={`w-[10px] h-[10px] rounded-[2px] ${s}`} />
          ))}
          plus
        </span>
      </div>
    </div>
  );
}
