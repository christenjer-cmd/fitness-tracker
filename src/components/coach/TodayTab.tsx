import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CoachSummary } from '../../coach/useCoach';
import { addDays, daysBetween, DAY_LABELS, formatKg, formatShort, weekdayIndex } from '../../coach/plan';
import { coachMessage, SUCCESS_SCORE, type Pillar, type PillarId } from '../../coach/motivation';
import { defaultReps, formatPrescription, nextTemplate, PAIN_RULE, setsForWeek } from '../../coach/program';
import { parseRange, progressionFor } from '../../coach/strength';
import { completedMonths, monthlyReview } from '../../coach/monthly';
import { exportBackup } from '../../backup';
import { themeColor } from '../../theme';
import MonthlyCard from './MonthlyCard';
import { tipOfTheDay } from '../../coach/tips';
import { useCoachStore } from '../../store/useCoachStore';
import { useStore } from '../../store/useStore';
import { useCycleStore } from '../../store/useCycleStore';
import { cycleToday, PHASES, shortTip } from '../../cycle/cycle';
import { IS_ROSE } from '../../variant';
import { startOfWeek, toLocalISODate } from '../../utils';
import {
  BulbIcon,
  CheckIcon,
  ChevronIcon,
  DropIcon,
  DumbbellIcon,
  EggIcon,
  FlameIcon,
  GlassOffIcon,
  MoonIcon,
  PauseIcon,
  PillIcon,
  RunIcon,
  ScaleIcon,
  ShieldIcon,
} from '../icons';

interface Props {
  coach: CoachSummary;
}

export type CoachTab = 'jour' | 'progres' | 'plan';
type GoTo = (tab: CoachTab, anchor?: string) => void;

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Bonne nuit';
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

function Hero({ coach }: Props) {
  const { phase, week, day } = coach.phase;
  const message = coachMessage({
    today: coach.today,
    trainedToday: coach.trainedToday,
    plannedToday: coach.plannedToday,
    lastTraining: coach.lastTraining,
    week,
  });
  return (
    <div className="card-glow p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="label-micro pt-1">
          Semaine {week} · Jour {day} · {phase.name}
        </p>
        <span
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold border shrink-0 ${
            coach.streak.current > 0
              ? 'text-amber-300 bg-amber-400/10 border-amber-400/25'
              : 'text-slate-500 bg-white/[0.03] border-white/10'
          }`}
          title="Jours d'affilée avec au moins 4 piliers sur 5"
        >
          <FlameIcon className="w-3.5 h-3.5" />
          {coach.streak.current} j
        </span>
      </div>
      <h2 className="text-2xl font-bold tracking-tight mt-1.5">{greeting()}</h2>
      {coach.profile.why && (
        <p className="text-sm text-slate-300 mt-2 leading-relaxed border-l-2 border-accent/50 pl-3">
          {coach.profile.why}
        </p>
      )}
      <p className="text-sm text-slate-400 mt-3 leading-relaxed">{message}</p>
    </div>
  );
}

const PILLAR_ICONS: Record<PillarId, (p: { className?: string }) => JSX.Element> = {
  proteines: EggIcon,
  calories: FlameIcon,
  mouvement: RunIcon,
  sommeil: MoonIcon,
  alcool: GlassOffIcon,
};

function ScoreRing({ score, size = 36 }: { score: number; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const success = score >= SUCCESS_SCORE;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="3" style={{ stroke: themeColor('white', 0.08) }} />
      {score > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          style={{ stroke: themeColor(success ? 'accent' : 'cyan') }}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${(score / 5) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}

const FEEL_SCALES = {
  faim: { label: 'Faim', low: 'aucune', high: 'affamé' },
  energie: { label: 'Énergie', low: 'épuisé', high: 'au top' },
} as const;

function FeelRow({ date }: { date: string }) {
  const habits = useCoachStore((s) => s.habits[date]);
  const setHabit = useCoachStore((s) => s.setHabit);
  return (
    <div className="mt-3 bg-black/20 border border-white/[0.05] rounded-xl px-3 py-2.5 space-y-2">
      <p className="label-micro">Ressenti du jour</p>
      {(Object.keys(FEEL_SCALES) as (keyof typeof FEEL_SCALES)[]).map((key) => {
        const scale = FEEL_SCALES[key];
        const value = habits?.[key];
        return (
          <div key={key} className="flex items-center gap-2">
            <span className="text-xs text-slate-300 w-14 shrink-0">{scale.label}</span>
            <div className="flex gap-1 flex-1" role="radiogroup" aria-label={`${scale.label}, de 1 (${scale.low}) à 5 (${scale.high})`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={value === n}
                  onClick={() => setHabit(date, key, value === n ? undefined : n)}
                  className={`flex-1 h-8 rounded-lg text-xs font-semibold tabular-nums transition ${
                    value === n
                      ? 'bg-cyan/20 text-cyan-soft border border-cyan/40'
                      : 'bg-white/[0.03] text-slate-500 border border-white/[0.06]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-slate-600">
        1 = {FEEL_SCALES.faim.low} ou {FEEL_SCALES.energie.low}, 5 = {FEEL_SCALES.faim.high} ou{' '}
        {FEEL_SCALES.energie.high}. Si la faim reste forte ou l’énergie basse une semaine, le bilan adapte le plan.
      </p>
    </div>
  );
}

function CreatineRow({ date }: { date: string }) {
  const taken = useCoachStore((s) => !!s.habits[date]?.creatine);
  const setHabit = useCoachStore((s) => s.setHabit);
  return (
    <button
      onClick={() => setHabit(date, 'creatine', !taken)}
      className="w-full mt-1.5 flex items-center gap-3 px-2.5 py-2 rounded-xl border border-dashed border-white/[0.08] active:scale-[0.99] transition"
      aria-pressed={taken}
    >
      <span
        className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 ${
          taken ? 'bg-cyan/15 text-cyan-soft' : 'bg-white/[0.04] text-slate-500'
        }`}
      >
        <PillIcon className="w-4 h-4" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-semibold">Créatine <span className="text-[10px] font-normal text-slate-500">bonus, hors score</span></span>
        <span className="block text-xs text-slate-500 truncate">3 à 5 g, à n’importe quelle heure</span>
      </span>
      <span
        className={`w-6 h-6 rounded-full grid place-items-center shrink-0 border ${
          taken ? 'bg-cyan border-cyan text-ink' : 'border-white/15 text-transparent'
        }`}
      >
        <CheckIcon className="w-3.5 h-3.5" />
      </span>
    </button>
  );
}

function DayCard({ coach }: Props) {
  const setHabit = useCoachStore((s) => s.setHabit);
  const [selected, setSelected] = useState(coach.today);
  const monday = toLocalISODate(startOfWeek(new Date(`${coach.today}T12:00:00`)));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const entry = coach.scores.get(selected);
  const score = entry?.score ?? 0;
  const isToday = selected === coach.today;

  function toggle(pillar: Pillar) {
    if (!pillar.habitKey) return;
    setHabit(selected, pillar.habitKey, !pillar.done);
  }

  return (
    <div className="card p-4">
      <div className="grid grid-cols-7 gap-1 mb-4">
        {days.map((d) => {
          const s = coach.scores.get(d);
          const disabled = !s;
          const planned = coach.profile.trainingDays.includes(weekdayIndex(d));
          const trained = s?.pillars.find((p) => p.id === 'mouvement')?.detail.startsWith('Séance');
          return (
            <button
              key={d}
              disabled={disabled}
              onClick={() => setSelected(d)}
              className={`flex flex-col items-center gap-1 py-1.5 rounded-xl transition ${
                selected === d ? 'bg-white/[0.06]' : ''
              } disabled:opacity-30`}
            >
              <span className={`text-[10px] ${d === coach.today ? 'text-accent font-semibold' : 'text-slate-500'}`}>
                {DAY_LABELS[weekdayIndex(d)].slice(0, 1)}
              </span>
              <span className="relative grid place-items-center">
                <ScoreRing score={s?.score ?? 0} size={32} />
                <span className="absolute text-[11px] font-semibold tabular-nums text-slate-300">
                  {Number(d.slice(8))}
                </span>
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  trained ? 'bg-accent' : planned ? 'border border-accent/60' : 'bg-transparent'
                }`}
                title={trained ? 'Séance faite' : planned ? 'Séance prévue' : undefined}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-baseline justify-between mb-2">
        <p className="label-micro">{isToday ? 'Aujourd’hui' : 'Ce jour-là'}</p>
        <p className="text-xs text-slate-400">
          <span className={`font-bold ${score >= SUCCESS_SCORE ? 'text-accent' : 'text-slate-200'}`}>{score}</span>
          /5 piliers{score >= SUCCESS_SCORE ? ' · journée réussie' : ''}
        </p>
      </div>

      <div className="space-y-1.5">
        {(entry?.pillars ?? []).map((p) => {
          const Icon = PILLAR_ICONS[p.id];
          const clickable = !!p.habitKey;
          const content = (
            <>
              <span
                className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 ${
                  p.done ? 'bg-accent/15 text-accent' : 'bg-white/[0.04] text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-sm font-semibold">
                  {p.label}
                  {p.fromWatch && (
                    <span className="ml-1.5 text-[10px] font-normal text-cyan-soft">validé par la montre</span>
                  )}
                </span>
                <span className="block text-xs text-slate-500 truncate">{p.detail}</span>
              </span>
              <span
                className={`w-6 h-6 rounded-full grid place-items-center shrink-0 border ${
                  p.done ? 'bg-accent border-accent text-accent-ink' : 'border-white/15 text-transparent'
                }`}
              >
                <CheckIcon className="w-3.5 h-3.5" />
              </span>
            </>
          );
          if (clickable) {
            return (
              <button
                key={p.id}
                onClick={() => toggle(p)}
                className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl bg-black/20 border border-white/[0.05] active:scale-[0.99] transition"
                aria-pressed={p.done}
              >
                {content}
              </button>
            );
          }
          // Les piliers calculés renvoient vers l'écran où on les remplit.
          const to = p.id === 'mouvement' ? '/seance' : '/repas';
          return (
            <Link
              key={p.id}
              to={to}
              className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl bg-black/20 border border-white/[0.05] active:scale-[0.99] transition"
            >
              {content}
            </Link>
          );
        })}
      </div>
      {coach.profile.creatine && <CreatineRow date={selected} />}
      <p className="text-[11px] text-slate-600 mt-2.5">
        Protéines, calories et séances se cochent seules, pas et sommeil aussi avec une montre Garmin. Une journée est réussie à 4 piliers sur 5 : viser la perfection fait abandonner.
      </p>
      <FeelRow date={selected} />
    </div>
  );
}

function NextWorkout({ coach }: Props) {
  const navigate = useNavigate();
  const active = useStore((s) => s.getActiveWorkout());
  const startFromTemplate = useStore((s) => s.startWorkoutFromTemplate);
  const allExercises = useStore((s) => s.allExercises);
  const lastPerformance = useStore((s) => s.lastPerformance);
  const workouts = useStore((s) => s.workouts);
  const [open, setOpen] = useState(false);
  const exercises = Object.fromEntries(allExercises().map((e) => [e.id, e]));
  const names = Object.fromEntries(Object.values(exercises).map((e) => [e.id, e.name]));
  const template = nextTemplate(coach.lastTemplateId);
  // Double progression : charge et répétitions visées, d'après la dernière fois.
  const plan = useMemo(
    () =>
      Object.fromEntries(
        template.exercises.map((e) => [
          e.exerciseId,
          progressionFor(e.reps, lastPerformance(e.exerciseId)?.sets, exercises[e.exerciseId]?.equipment),
        ])
      ),
    // workouts change quand une séance se termine : la progression suit.
    [template, workouts]
  );
  const week = coach.phase.week;
  const planned = coach.profile.trainingDays.length;
  const done = coach.sessionsThisWeek;

  if (active) {
    return (
      <Link to="/seance" className="card-glow p-4 flex items-center gap-3 active:scale-[0.99] transition">
        <span className="w-10 h-10 rounded-xl grid place-items-center bg-accent/15">
          <DumbbellIcon className="w-5 h-5 text-accent animate-pulse-ring" />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-semibold">Séance en cours</span>
          <span className="block text-xs text-slate-500">Touche pour la reprendre</span>
        </span>
        <ChevronIcon className="w-4 h-4 -rotate-90 text-slate-500" />
      </Link>
    );
  }

  function start() {
    startFromTemplate(
      template.id,
      template.exercises.map((e) => {
        const p = plan[e.exerciseId];
        // En reprise, pas de montée de charge : on garde la marge de 3 répétitions.
        const progress = week > 2 && (p.kind === 'charge' || p.kind === 'reps');
        // Sinon les répétitions de la dernière fois restent dans la fourchette du
        // programme : 20 répétitions notées ne doivent pas devenir la cible d'un 6 à 10.
        const { low, high } = parseRange(e.reps);
        const previous = lastPerformance(e.exerciseId)?.sets ?? [];
        const last = previous[previous.length - 1]?.reps;
        return {
          exerciseId: e.exerciseId,
          sets: setsForWeek(e, week),
          reps: defaultReps(e.reps),
          weightKg: progress ? p.weightKg : undefined,
          targetReps: progress ? p.targetReps : last ? Math.min(high, Math.max(low, last)) : undefined,
        };
      })
    );
    navigate('/seance');
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="label-micro">Entraînement</p>
        <div className="flex items-center gap-1.5">
          {Array.from({ length: planned }, (_, i) => (
            <span key={i} className={`w-2 h-2 rounded-full ${i < done ? 'bg-accent' : 'bg-white/10'}`} />
          ))}
          <span className="text-xs text-slate-400 ml-1 tabular-nums">
            {done}/{planned} cette semaine
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl grid place-items-center bg-white/[0.04] border border-white/10 text-lg font-bold text-gradient">
          {template.badge}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">
            {coach.trainedToday ? `Prochaine : ${template.name}` : template.name}
          </p>
          <p className="text-xs text-slate-500 truncate">{template.focus}</p>
        </div>
        <button onClick={() => setOpen(!open)} className="btn-soft px-3 py-2 text-xs" aria-expanded={open}>
          {open ? 'Masquer' : 'Détail'}
        </button>
      </div>

      <p className="text-xs text-slate-400 mt-3 leading-relaxed">
        {week <= 2
          ? 'Reprise : 2 séries par exercice, garde 3 répétitions en réserve. On réhabitue le corps.'
          : 'Garde 1 à 2 répétitions en réserve. Charges et répétitions sont préremplies : le coach monte le poids dès que le haut de la fourchette est atteint partout.'}
      </p>
      {PAIN_RULE && <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{PAIN_RULE}</p>}

      {open && (
        <ul className="mt-3 space-y-1.5">
          {template.exercises.map((e) => (
            <li key={e.exerciseId} className="bg-black/20 border border-white/[0.05] rounded-xl px-3 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm">{names[e.exerciseId] ?? e.exerciseId}</span>
                <span className="text-xs text-slate-400 tabular-nums shrink-0">
                  {formatPrescription(e, setsForWeek(e, week))}
                </span>
              </div>
              {week > 2 && plan[e.exerciseId]?.kind !== 'nouveau' && (
                <p
                  className={`text-[11px] mt-0.5 ${
                    plan[e.exerciseId]?.kind === 'charge' ? 'text-accent' : 'text-slate-400'
                  }`}
                >
                  {plan[e.exerciseId]?.message}
                </p>
              )}
              {e.note && <p className="text-[11px] text-slate-500 mt-0.5">{e.note}</p>}
            </li>
          ))}
        </ul>
      )}

      {!coach.trainedToday && (
        <button onClick={start} className="btn-primary w-full py-3 mt-4">
          {template.id.length === 1 ? `Démarrer la séance ${template.id}` : `Démarrer : ${template.name}`}
        </button>
      )}
    </div>
  );
}

function QuickWeight({ coach }: Props) {
  const weights = useCoachStore((s) => s.weights);
  const logWeight = useCoachStore((s) => s.logWeight);
  const todayEntry = weights.find((w) => w.date === coach.today);
  const [value, setValue] = useState(todayEntry ? formatKg(todayEntry.kg) : '');
  const [saved, setSaved] = useState(false);
  const kg = Number(value.replace(',', '.'));
  const valid = kg >= 30 && kg <= 300;
  const change = coach.currentKg - coach.profile.startWeightKg;
  const elapsed = daysBetween(coach.profile.startDate, coach.today);

  function save() {
    if (!valid) return;
    logWeight(coach.today, Math.round(kg * 10) / 10);
    setSaved(true);
  }

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-3">
        <ScaleIcon className="w-4 h-4 text-slate-500" />
        <p className="label-micro">Pesée du matin</p>
      </div>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          placeholder="kg, à jeun"
          className="field flex-1 min-w-0 px-3 py-2.5 text-base font-semibold"
        />
        <button onClick={save} disabled={!valid} className="btn-accent-soft px-4 text-sm shrink-0">
          {saved || (todayEntry && Number(value.replace(',', '.')) === todayEntry.kg) ? 'Noté' : 'Noter'}
        </button>
      </div>
      <p className="text-xs text-slate-500 mt-2.5">
        Tendance <span className="text-slate-200 font-semibold">{formatKg(coach.currentKg)} kg</span>
        {elapsed > 0 && (
          <>
            {' · '}
            <span className={change <= 0 ? 'text-accent' : 'text-slate-300'}>
              {change <= 0 ? '−' : '+'}
              {formatKg(Math.abs(change))} kg
            </span>{' '}
            depuis le début
          </>
        )}
      </p>
    </div>
  );
}

function DietBreakBanner({ coach }: Props) {
  const endDietBreak = useCoachStore((s) => s.endDietBreak);
  if (!coach.dietBreak) return null;
  return (
    <div className="card p-4 flex gap-3 border-cyan/25">
      <span className="w-9 h-9 rounded-xl grid place-items-center bg-cyan/10 border border-cyan/20 shrink-0">
        <PauseIcon className="w-[18px] h-[18px] text-cyan-soft" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">Pause diète jusqu’au {formatShort(coach.dietBreak.end)}</p>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
          Cible à maintenance : {coach.targets.kcal.toLocaleString('fr-CH')} kcal. Garde les protéines et les
          séances. Le kilo qui revient est de l’eau, il repartira.
        </p>
        <button
          onClick={() => {
            if (window.confirm('Reprendre le déficit dès aujourd’hui ?')) endDietBreak(coach.today);
          }}
          className="text-xs text-cyan-soft font-semibold mt-2"
        >
          Reprendre le déficit maintenant
        </button>
      </div>
    </div>
  );
}

function MonthlyHighlight({ coach, goTo }: Props & { goTo: GoTo }) {
  const monthlySeen = useCoachStore((s) => s.monthlySeen);
  const setMonthlySeen = useCoachStore((s) => s.setMonthlySeen);
  const weights = useCoachStore((s) => s.weights);
  const waist = useCoachStore((s) => s.waist);
  const workouts = useStore((s) => s.workouts);
  const months = completedMonths(coach.profile, coach.today);
  const review = useMemo(
    () =>
      months > monthlySeen
        ? monthlyReview({ month: months, profile: coach.profile, weights, waist, workouts, scores: coach.scores })
        : undefined,
    [months, monthlySeen, coach.profile, weights, waist, workouts, coach.scores]
  );
  if (!review) return null;
  return (
    <MonthlyCard
      review={review}
      onClose={() => setMonthlySeen(months)}
      onPhoto={() => {
        setMonthlySeen(months);
        goTo('progres', 'photos');
      }}
    />
  );
}

function BackupReminder({ coach }: Props) {
  const lastBackupAt = useCoachStore((s) => s.lastBackupAt);
  const snoozedUntil = useCoachStore((s) => s.backupSnoozedUntil);
  const snooze = useCoachStore((s) => s.snoozeBackup);
  const [busy, setBusy] = useState(false);
  const started = daysBetween(coach.profile.startDate, coach.today);
  const since = lastBackupAt ? daysBetween(lastBackupAt, coach.today) : undefined;
  const due = since === undefined ? started >= 3 : since >= 7;
  if (!due || (snoozedUntil && snoozedUntil >= coach.today)) return null;

  return (
    <div className="card p-4 flex gap-3">
      <span className="w-9 h-9 rounded-xl grid place-items-center bg-amber-400/10 border border-amber-400/25 shrink-0">
        <ShieldIcon className="w-[18px] h-[18px] text-amber-300" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">
          {since === undefined ? 'Protège tes données' : `Dernière sauvegarde il y a ${since} jours`}
        </p>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
          Tout est stocké sur ce téléphone. Une sauvegarde rangée dans Fichiers, iCloud ou Drive évite de tout
          perdre en changeant d’appareil.
        </p>
        <div className="flex gap-2 mt-3">
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await exportBackup(true);
              } finally {
                setBusy(false);
              }
            }}
            className="btn-accent-soft flex-1 py-2 text-sm"
          >
            {busy ? 'Préparation...' : 'Sauvegarder'}
          </button>
          <button onClick={() => snooze(addDays(coach.today, 3))} className="btn-soft px-3 py-2 text-sm">
            Plus tard
          </button>
        </div>
      </div>
    </div>
  );
}

/** Version rose : où elle en est dans son cycle, et ce que ça change aujourd'hui. */
function CycleCard({ today }: { today: string }) {
  const days = useCycleStore((s) => s.days);
  const settings = useCycleStore((s) => s.settings);
  const now = useMemo(() => cycleToday(days, settings, today), [days, settings, today]);
  // La rétention d'eau culmine au début des règles (White 2011). En fin de
  // cycle, le conseil court le dit déjà.
  const waterWeight = now && now.inPeriod && now.day <= 3;

  return (
    <Link to="/cycle" className="card p-4 flex gap-3 active:scale-[0.99] transition">
      <span className="w-9 h-9 rounded-xl grid place-items-center bg-accent/10 border border-accent/20 shrink-0">
        <DropIcon className="w-[18px] h-[18px] text-accent" />
      </span>
      <div className="flex-1 min-w-0">
        {now ? (
          <>
            <p className="label-micro mb-1">
              Cycle · jour {now.day}
              {now.daysUntilNext > 0 && !now.inPeriod ? ` · règles dans ${now.daysUntilNext} j` : ''}
            </p>
            <p className="text-sm font-semibold">{PHASES[now.phase].name}</p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">{shortTip(now.phase)}</p>
            {waterWeight && (
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Si la balance monte ces jours-ci, c’est surtout de l’eau : compare ton poids d’un cycle à l’autre.
              </p>
            )}
          </>
        ) : (
          <>
            <p className="text-sm font-semibold">Suivre mon cycle</p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Note tes règles pour savoir où tu en es et recevoir des conseils adaptés à chaque phase.
            </p>
          </>
        )}
      </div>
      <ChevronIcon className="w-4 h-4 -rotate-90 text-slate-500 self-center shrink-0" />
    </Link>
  );
}

function TipCard({ today }: { today: string }) {
  const tip = tipOfTheDay(today);
  return (
    <div className="card p-4 flex gap-3">
      <span className="w-9 h-9 rounded-xl grid place-items-center bg-cyan/10 border border-cyan/20 shrink-0">
        <BulbIcon className="w-[18px] h-[18px] text-cyan-soft" />
      </span>
      <div>
        <p className="label-micro mb-1">Le savais-tu ?</p>
        <p className="text-sm text-slate-300 leading-relaxed">{tip.text}</p>
        <p className="text-[11px] text-slate-600 mt-1">{tip.source}</p>
      </div>
    </div>
  );
}

export default function TodayTab({ coach, goTo }: Props & { goTo: GoTo }) {
  return (
    <div className="space-y-4">
      <Hero coach={coach} />
      <MonthlyHighlight coach={coach} goTo={goTo} />
      <DietBreakBanner coach={coach} />
      <NextWorkout coach={coach} />
      <DayCard coach={coach} />
      {IS_ROSE && <CycleCard today={coach.today} />}
      <QuickWeight coach={coach} />
      <BackupReminder coach={coach} />
      <TipCard today={coach.today} />
    </div>
  );
}
