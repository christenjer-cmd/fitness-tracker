import { useMemo, useState } from 'react';
import type { CoachSummary } from '../../coach/useCoach';
import { addDays, daysBetween, formatKg, formatShort, weeklyReview, weightTrend } from '../../coach/plan';
import { computeBadges } from '../../coach/motivation';
import { KEY_LIFTS, liftHistory, strengthTrend } from '../../coach/strength';
import { completedMonths, monthlyReview, nextMonthlyDate } from '../../coach/monthly';
import MonthlyCard from './MonthlyCard';
import PhotosSection from './PhotosSection';
import { useCoachStore } from '../../store/useCoachStore';
import { useStore } from '../../store/useStore';
import { formatDate } from '../../utils';
import WeightChart from './WeightChart';
import { CheckIcon, TrashIcon, TrophyIcon } from '../icons';

interface Props {
  coach: CoachSummary;
}

type Range = 30 | 90 | 0;

function WeightSection({ coach }: Props) {
  const weights = useCoachStore((s) => s.weights);
  const [range, setRange] = useState<Range>(30);
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const visible = useMemo(
    () => (range === 0 ? trend : trend.filter((p) => p.date >= addDays(coach.today, -range))),
    [trend, range, coach.today]
  );

  // Rythme réel : pente de la tendance sur 14 jours, ramenée à la semaine.
  const last = trend[trend.length - 1];
  const ref = [...trend].reverse().find((p) => daysBetween(p.date, last?.date ?? coach.today) >= 14);
  const weeklyRate = last && ref ? ((ref.trend - last.trend) / daysBetween(ref.date, last.date)) * 7 : undefined;
  const remaining = last ? last.trend - coach.profile.targetWeightKg : 0;
  const projected =
    weeklyRate && weeklyRate > 0.05 && remaining > 0
      ? addDays(coach.today, Math.round((remaining / weeklyRate) * 7))
      : undefined;
  const plannedDate =
    remaining > 0 && coach.targets.weeklyLossKg > 0
      ? addDays(coach.today, Math.round((remaining / coach.targets.weeklyLossKg) * 7))
      : undefined;
  const sinceStart = last ? last.trend - coach.profile.startWeightKg : 0;

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="label-micro">Poids</p>
        <div className="flex gap-1">
          {([30, 90, 0] as Range[]).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={range === r ? 'chip-on' : 'chip-off'}>
              {r === 0 ? 'Tout' : `${r} j`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
          <p className="label-micro">Tendance</p>
          <p className="text-lg font-bold leading-tight mt-0.5 text-gradient">
            {last ? formatKg(last.trend) : '…'}
            <span className="text-xs font-normal text-slate-400"> kg</span>
          </p>
        </div>
        <div className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
          <p className="label-micro">Depuis J1</p>
          <p className="text-lg font-bold leading-tight mt-0.5 text-slate-100">
            {sinceStart <= 0 ? '−' : '+'}
            {formatKg(Math.abs(sinceStart))}
            <span className="text-xs font-normal text-slate-400"> kg</span>
          </p>
        </div>
        <div className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
          <p className="label-micro">Par semaine</p>
          <p className="text-lg font-bold leading-tight mt-0.5 text-slate-100">
            {weeklyRate === undefined ? '…' : `${weeklyRate >= 0 ? '−' : '+'}${formatKg(Math.abs(weeklyRate))}`}
            {weeklyRate !== undefined && <span className="text-xs font-normal text-slate-400"> kg</span>}
          </p>
        </div>
      </div>

      <WeightChart points={visible} targetKg={coach.profile.targetWeightKg} />

      <p className="text-xs text-slate-500 mt-3 leading-relaxed">
        {projected
          ? `À ce rythme, objectif atteint vers le ${formatShort(projected)}.`
          : plannedDate
            ? `D'après le plan, objectif vers le ${formatShort(plannedDate)}. Le rythme réel s'affiche après 2 semaines de pesées.`
            : 'La tendance lisse les variations d’eau : un repas salé ou une séance de jambes peuvent ajouter 1 kg sur la balance sans un gramme de gras.'}
      </p>
    </div>
  );
}

function WaistSection({ coach }: Props) {
  const waist = useCoachStore((s) => s.waist);
  const logWaist = useCoachStore((s) => s.logWaist);
  const deleteWaist = useCoachStore((s) => s.deleteWaist);
  const [value, setValue] = useState('');
  const cm = Number(value.replace(',', '.'));
  const valid = cm >= 40 && cm <= 200;
  const first = waist[0];
  const last = waist[waist.length - 1];
  const lastDays = last ? daysBetween(last.date, coach.today) : Infinity;

  return (
    <div className="card p-4">
      <p className="label-micro mb-1">Tour de taille</p>
      <p className="text-xs text-slate-500 mb-3 leading-relaxed">
        Le meilleur témoin de la recomposition : il baisse même quand la balance stagne. Mesure une fois
        par semaine, au nombril, le matin, ventre relâché.
      </p>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={lastDays < 7 ? 'Déjà mesuré cette semaine' : 'cm'}
          className="field flex-1 min-w-0 px-3 py-2.5 text-base font-semibold"
        />
        <button
          onClick={() => {
            if (!valid) return;
            logWaist(coach.today, Math.round(cm * 10) / 10);
            setValue('');
          }}
          disabled={!valid}
          className="btn-accent-soft px-4 text-sm shrink-0"
        >
          Noter
        </button>
      </div>
      {first && last && (
        <p className="text-sm mt-3">
          <span className="font-semibold">{formatKg(last.cm)} cm</span>
          {waist.length > 1 && (
            <span className={last.cm <= first.cm ? 'text-accent' : 'text-slate-400'}>
              {' '}
              ({last.cm <= first.cm ? '−' : '+'}
              {formatKg(Math.abs(last.cm - first.cm))} cm depuis le {formatShort(first.date)})
            </span>
          )}
        </p>
      )}
      {waist.length > 0 && (
        <ul className="mt-2 divide-y divide-white/[0.05]">
          {[...waist].reverse().slice(0, 6).map((w) => (
            <li key={w.date} className="flex items-center justify-between py-1.5 text-xs">
              <span className="text-slate-500">{formatDate(w.date)}</span>
              <span className="flex items-center gap-3">
                <span className="tabular-nums text-slate-300">{formatKg(w.cm)} cm</span>
                <button onClick={() => deleteWaist(w.date)} className="text-slate-600" aria-label="Supprimer">
                  <TrashIcon className="w-3.5 h-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReviewSection({ coach }: Props) {
  const weights = useCoachStore((s) => s.weights);
  const waist = useCoachStore((s) => s.waist);
  const foodLog = useCoachStore((s) => s.foodLog);
  const adjustments = useCoachStore((s) => s.adjustments);
  const addAdjustment = useCoachStore((s) => s.addAdjustment);
  const habits = useCoachStore((s) => s.habits);
  const dietBreaks = useCoachStore((s) => s.dietBreaks);
  const startDietBreak = useCoachStore((s) => s.startDietBreak);
  const workouts = useStore((s) => s.workouts);
  const strength = useMemo(() => strengthTrend(workouts, coach.today), [workouts, coach.today]);
  const review = weeklyReview({
    profile: coach.profile,
    weights,
    waist,
    foodLog,
    adjustments,
    targets: coach.targets,
    today: coach.today,
    habits,
    strength,
    dietBreaks,
  });
  const good =
    review.status === 'en-route' ||
    review.status === 'recomposition' ||
    review.status === 'maintien' ||
    review.status === 'pause';

  return (
    <div className={good ? 'card-glow p-4' : 'card p-4'}>
      <p className="label-micro mb-2">Bilan de la semaine</p>
      <p className="text-base font-semibold">{review.title}</p>
      <p className="text-sm text-slate-400 mt-1 leading-relaxed">{review.message}</p>
      {review.avgThisWeek !== undefined && review.avgLastWeek !== undefined && (
        <p className="text-xs text-slate-500 mt-2 tabular-nums">
          Moyenne 7 j : {formatKg(review.avgThisWeek)} kg, contre {formatKg(review.avgLastWeek)} kg la semaine
          d'avant.
        </p>
      )}
      {review.suggestedDelta && (
        <button
          onClick={() =>
            addAdjustment({
              date: coach.today,
              deltaKcal: review.suggestedDelta!,
              reason: review.title,
            })
          }
          className="btn-primary w-full py-3 mt-4"
        >
          {review.suggestedDelta > 0 ? 'Ajouter' : 'Retirer'} {Math.abs(review.suggestedDelta)} kcal par jour
        </button>
      )}
      {review.suggestBreak && (
        <button onClick={() => startDietBreak(coach.today, 1)} className="btn-primary w-full py-3 mt-4">
          Démarrer une pause diète d’une semaine
        </button>
      )}
    </div>
  );
}

function MonthlySection({ coach }: Props) {
  const weights = useCoachStore((s) => s.weights);
  const waist = useCoachStore((s) => s.waist);
  const workouts = useStore((s) => s.workouts);
  const months = completedMonths(coach.profile, coach.today);
  const [month, setMonth] = useState(months);
  const review = useMemo(
    () =>
      month > 0
        ? monthlyReview({ month, profile: coach.profile, weights, waist, workouts, scores: coach.scores })
        : undefined,
    [month, coach.profile, weights, waist, workouts, coach.scores]
  );

  if (!review) {
    return (
      <div className="card p-4">
        <p className="label-micro mb-1">Bilan mensuel</p>
        <p className="text-sm text-slate-400">
          Premier bilan le {formatShort(nextMonthlyDate(coach.profile, coach.today))} : poids, taille, force,
          séances et jours réussis sur 4 semaines.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <MonthlyCard review={review} />
      {months > 1 && (
        <div className="flex gap-1 overflow-x-auto">
          {Array.from({ length: months }, (_, i) => i + 1).map((m) => (
            <button key={m} onClick={() => setMonth(m)} className={m === month ? 'chip-on' : 'chip-off'}>
              Mois {m}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StrengthSection({ coach }: Props) {
  const workouts = useStore((s) => s.workouts);
  const allExercises = useStore((s) => s.allExercises);
  const names = Object.fromEntries(allExercises().map((e) => [e.id, e.name]));
  const history = useMemo(() => liftHistory(workouts), [workouts]);
  const trend = useMemo(() => strengthTrend(workouts, coach.today), [workouts, coach.today]);
  const rows = KEY_LIFTS.map((id) => {
    const points = (history.get(id) ?? []).filter((p) => p.date >= coach.profile.startDate);
    if (points.length === 0) return null;
    const first = points[0];
    const last = points[points.length - 1];
    return { id, first, last, count: points.length, change: ((last.e1rm - first.e1rm) / first.e1rm) * 100 };
  }).filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <div className="card p-4">
      <p className="label-micro mb-1">Force</p>
      <p className="text-xs text-slate-500 leading-relaxed">
        Charge maximale estimée sur une répétition (formule d’Epley), à partir de tes meilleures séries de 12
        répétitions ou moins. Le meilleur indicateur du muscle accessible sans appareil de mesure.
      </p>
      {trend && (
        <p className={`text-sm font-semibold mt-3 ${trend.changePct >= 0 ? 'text-accent' : 'text-amber-300'}`}>
          {trend.changePct >= 0 ? '+' : '−'}
          {Math.abs(trend.changePct).toLocaleString('fr-CH', { maximumFractionDigits: 1 })} % sur les 2 dernières
          semaines
        </p>
      )}
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400 mt-3">
          Termine quelques séances A et B : la courbe de force apparaîtra ici.
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 bg-black/20 border border-white/[0.05] rounded-xl px-3 py-2"
            >
              <span className="text-sm min-w-0 truncate">{names[r.id] ?? r.id}</span>
              <span className="text-xs tabular-nums shrink-0 text-slate-400">
                {Math.round(r.first.e1rm)} → <span className="text-slate-200 font-semibold">{Math.round(r.last.e1rm)} kg</span>
                {r.count > 1 && (
                  <span className={`ml-1.5 ${r.change >= 0 ? 'text-accent' : 'text-amber-300'}`}>
                    {r.change >= 0 ? '+' : '−'}
                    {Math.abs(Math.round(r.change))} %
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BadgesSection({ coach }: Props) {
  const workouts = useStore((s) => s.workouts);
  const weights = useCoachStore((s) => s.weights);
  const waist = useCoachStore((s) => s.waist);
  const badges = useMemo(
    () =>
      computeBadges({
        profile: coach.profile,
        workouts,
        weights,
        waist,
        scores: coach.scores,
        bestStreak: coach.streak.best,
      }),
    [coach, workouts, weights, waist]
  );
  const earned = badges.filter((b) => b.earned);
  const next = badges.filter((b) => !b.earned).slice(0, 3);

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="label-micro">Jalons</p>
        <p className="text-xs text-slate-500">
          {earned.length}/{badges.length} · meilleure série {coach.streak.best} j
        </p>
      </div>
      {earned.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {earned.map((b) => (
            <span
              key={b.id}
              className="flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 text-amber-200 px-2.5 py-1 text-xs font-semibold"
              title={b.detail}
            >
              <TrophyIcon className="w-3.5 h-3.5" />
              {b.label}
            </span>
          ))}
        </div>
      )}
      <div className="space-y-2">
        {next.map((b) => (
          <div key={b.id}>
            <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
              <span className="min-w-0">
                <span className="font-semibold text-slate-200">{b.label}</span>
                <span className="text-slate-500"> · {b.detail}</span>
              </span>
              <span className="text-slate-500 tabular-nums shrink-0">{Math.round(b.progress * 100)} %</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-cyan"
                style={{ width: `${Math.max(2, b.progress * 100)}%` }}
              />
            </div>
          </div>
        ))}
        {next.length === 0 && (
          <p className="text-sm text-accent flex items-center gap-2">
            <CheckIcon className="w-4 h-4" /> Tous les jalons sont atteints.
          </p>
        )}
      </div>
    </div>
  );
}

function WeighInHistory() {
  const weights = useCoachStore((s) => s.weights);
  const deleteWeight = useCoachStore((s) => s.deleteWeight);
  const [open, setOpen] = useState(false);
  if (weights.length === 0) return null;
  const rows = [...weightTrend(weights)].reverse();
  return (
    <div className="card p-4">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between" aria-expanded={open}>
        <p className="label-micro">Toutes les pesées ({weights.length})</p>
        <span className="text-xs text-slate-500">{open ? 'Masquer' : 'Afficher'}</span>
      </button>
      {open && (
        <table className="w-full mt-3 text-xs">
          <thead>
            <tr className="text-slate-500 text-left">
              <th className="font-normal pb-1.5">Date</th>
              <th className="font-normal pb-1.5 text-right">Pesée</th>
              <th className="font-normal pb-1.5 text-right">Tendance</th>
              <th className="pb-1.5 w-8" />
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r) => (
              <tr key={r.date} className="border-t border-white/[0.05]">
                <td className="py-1.5 text-slate-400">{formatDate(r.date)}</td>
                <td className="py-1.5 text-right text-slate-200">{formatKg(r.kg)}</td>
                <td className="py-1.5 text-right text-slate-400">{formatKg(r.trend)}</td>
                <td className="py-1.5 text-right">
                  <button onClick={() => deleteWeight(r.date)} className="text-slate-600" aria-label="Supprimer">
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function ProgressTab({ coach }: Props) {
  return (
    <div className="space-y-4">
      <ReviewSection coach={coach} />
      <MonthlySection coach={coach} />
      <WeightSection coach={coach} />
      <WaistSection coach={coach} />
      <StrengthSection coach={coach} />
      <PhotosSection today={coach.today} />
      <BadgesSection coach={coach} />
      <WeighInHistory />
    </div>
  );
}
