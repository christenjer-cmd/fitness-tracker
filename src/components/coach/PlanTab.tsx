import type { CoachSummary } from '../../coach/useCoach';
import { ACTIVITY_LEVELS, DAY_LABELS, PACES, PHASES, formatKg, formatShort } from '../../coach/plan';
import { TEMPLATES } from '../../coach/program';
import { useCoachStore } from '../../store/useCoachStore';
import { useStore } from '../../store/useStore';

interface Props {
  coach: CoachSummary;
  onEdit: () => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString('fr-CH');

function Targets({ coach }: { coach: CoachSummary }) {
  const adjustments = useCoachStore((s) => s.adjustments);
  const clearAdjustments = useCoachStore((s) => s.clearAdjustments);
  const t = coach.targets;
  const macros = [
    { label: 'Protéines', value: t.protein, unit: 'g', note: `minimum ${t.proteinMin} g` },
    { label: 'Lipides', value: t.fat, unit: 'g', note: 'environ 25 %' },
    { label: 'Glucides', value: t.carbs, unit: 'g', note: 'le reste' },
  ];
  return (
    <div className="card-glow p-4">
      <p className="label-micro mb-2">Tes cibles du jour</p>
      <p className="text-4xl font-bold tracking-tight text-gradient">
        {fmt(t.kcal)}
        <span className="text-base font-normal text-slate-400"> kcal</span>
      </p>
      <div className="grid grid-cols-3 gap-2 mt-3">
        {macros.map((m) => (
          <div key={m.label} className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
            <p className="label-micro">{m.label}</p>
            <p className="text-lg font-bold leading-tight mt-0.5">
              {m.value}
              <span className="text-xs font-normal text-slate-400"> {m.unit}</span>
            </p>
            <p className="text-[10px] text-slate-500">{m.note}</p>
          </div>
        ))}
      </div>

      <dl className="mt-4 space-y-1.5 text-xs">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Métabolisme de repos (Mifflin-St Jeor)</dt>
          <dd className="tabular-nums text-slate-300">{fmt(t.bmr)} kcal</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Maintenance estimée, séances comprises</dt>
          <dd className="tabular-nums text-slate-300">{fmt(t.maintenance)} kcal</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Déficit</dt>
          <dd className="tabular-nums text-slate-300">{fmt(t.deficit)} kcal</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Perte attendue</dt>
          <dd className="tabular-nums text-slate-300">
            {formatKg(t.weeklyLossKg)} kg/sem ({t.weeklyLossPct.toLocaleString('fr-CH', { maximumFractionDigits: 2 })} %)
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Protéines calculées sur</dt>
          <dd className="tabular-nums text-slate-300">{t.referenceKg} kg de référence</dd>
        </div>
      </dl>

      {t.floored && (
        <p className="text-xs text-amber-300/90 mt-3">
          Cible relevée au plancher de sécurité : descendre plus bas ferait fondre le muscle.
        </p>
      )}

      {adjustments.length > 0 && (
        <div className="mt-4 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-xs text-slate-400">
              Ajustements des bilans : {t.adjustmentsTotal > 0 ? '+' : ''}
              {t.adjustmentsTotal} kcal
            </p>
            <button
              onClick={() => window.confirm('Revenir au calcul de départ ?') && clearAdjustments()}
              className="text-xs text-slate-500 underline"
            >
              Réinitialiser
            </button>
          </div>
          <ul className="space-y-1">
            {adjustments.map((a, i) => (
              <li key={i} className="text-[11px] text-slate-500 flex justify-between gap-2">
                <span>
                  {formatShort(a.date)} · {a.reason}
                </span>
                <span className="tabular-nums">
                  {a.deltaKcal > 0 ? '+' : ''}
                  {a.deltaKcal}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-slate-600 mt-3 leading-relaxed">
        Toute formule se trompe de 10 % environ. Le bilan hebdomadaire corrige la cible avec ta
        vraie courbe de poids : c'est lui qui fait foi après deux semaines.
      </p>
    </div>
  );
}

function Phases({ coach }: { coach: CoachSummary }) {
  return (
    <div className="card p-4">
      <p className="label-micro mb-3">Les étapes</p>
      <ol className="space-y-3">
        {PHASES.map((p) => {
          const current = p.id === coach.phase.phase.id;
          return (
            <li
              key={p.id}
              className={`rounded-xl border px-3.5 py-3 ${
                current ? 'border-accent/35 bg-accent/[0.06]' : 'border-white/[0.06] bg-black/20'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className={`text-sm font-semibold ${current ? 'text-accent' : ''}`}>{p.name}</p>
                <p className="text-[11px] text-slate-500">
                  {p.weeks}
                  {current ? ' · en cours' : ''}
                </p>
              </div>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                <span className="text-slate-300">Salle :</span> {p.training}
              </p>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                <span className="text-slate-300">Assiette :</span> {p.nutrition}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Program({ week }: { week: number }) {
  const allExercises = useStore((s) => s.allExercises);
  const names = Object.fromEntries(allExercises().map((e) => [e.id, e.name]));
  return (
    <div className="card p-4">
      <p className="label-micro mb-1">Programme corps entier</p>
      <p className="text-xs text-slate-500 mb-3 leading-relaxed">
        A et B en alternance. Avec 3 séances, chaque muscle reçoit une dizaine de séries par semaine,
        le volume recommandé par l'ACSM en 2026.
        {week <= 2 ? ' En reprise : 2 séries par exercice.' : ''}
      </p>
      <div className="space-y-3">
        {TEMPLATES.map((t) => (
          <div key={t.id}>
            <p className="text-sm font-semibold mb-1.5">
              {t.name} <span className="text-xs font-normal text-slate-500">· {t.focus}</span>
            </p>
            <ul className="space-y-1">
              {t.exercises.map((e) => (
                <li key={e.exerciseId} className="flex justify-between gap-2 text-xs">
                  <span className="text-slate-300">{names[e.exerciseId] ?? e.exerciseId}</span>
                  <span className="text-slate-500 tabular-nums shrink-0">
                    {e.sets} × {e.reps}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-600 mt-3 leading-relaxed">
        Repos de 1 min 30 à 3 min sur les gros exercices. Le cardio reste un bonus : 2 à 3 séances
        modérées par semaine, à vélo de préférence, ne freinent pas la prise de muscle.
      </p>
    </div>
  );
}

export default function PlanTab({ coach, onEdit }: Props) {
  const resetPlan = useCoachStore((s) => s.resetPlan);
  const p = coach.profile;
  return (
    <div className="space-y-4">
      <Targets coach={coach} />
      <Phases coach={coach} />
      <Program week={coach.phase.week} />

      <div className="card p-4">
        <p className="label-micro mb-2">Profil</p>
        <p className="text-sm text-slate-300 leading-relaxed">
          {p.sex === 'homme' ? 'Homme' : 'Femme'}, {p.age} ans, {p.heightCm} cm. Départ à{' '}
          {formatKg(p.startWeightKg)} kg le {formatShort(p.startDate)}, objectif {formatKg(p.targetWeightKg)} kg.
        </p>
        <p className="text-xs text-slate-500 mt-1.5">
          {ACTIVITY_LEVELS[p.activity].label} · rythme {PACES[p.pace].label.toLowerCase()} · séances le{' '}
          {p.trainingDays.map((d) => DAY_LABELS[d].toLowerCase()).join(', ')}
        </p>
        <div className="flex gap-2 mt-3">
          <button onClick={onEdit} className="btn-soft flex-1 py-2.5 text-sm">
            Modifier
          </button>
          <button
            onClick={() =>
              window.confirm('Recommencer un plan à zéro ? Tes pesées et tes repas sont conservés.') && resetPlan()
            }
            className="btn-soft flex-1 py-2.5 text-sm"
          >
            Nouveau plan
          </button>
        </div>
      </div>

      <p className="text-[11px] text-slate-600 text-center leading-relaxed px-4">
        Règles tirées du rapport « Recomposition corporelle synthèse scientifique » (dossier reports du
        dépôt). Ce n'est pas un avis médical.
      </p>
    </div>
  );
}
