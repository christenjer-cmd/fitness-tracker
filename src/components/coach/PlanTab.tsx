import { useState } from 'react';
import type { CoachSummary } from '../../coach/useCoach';
import { buildCalendar, downloadCalendar } from '../../coach/calendar';
import { CalendarIcon, PauseIcon, PillIcon } from '../icons';
import { ACTIVITY_LEVELS, DAY_LABELS, PACES, PHASES, formatKg, formatShort } from '../../coach/plan';
import { formatPrescription, PAIN_RULE, SESSION_LENGTH, TEMPLATES } from '../../coach/program';
import { IS_ROSE } from '../../variant';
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
      <p className="label-micro mb-2">
        Tes cibles du jour{t.dietBreak ? <span className="text-cyan-soft"> · pause diète, à maintenance</span> : null}
      </p>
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
      <p className="label-micro mb-1">{IS_ROSE ? 'Programme doux pour les articulations' : 'Programme corps entier'}</p>
      <p className="text-xs text-slate-500 mb-3 leading-relaxed">
        {IS_ROSE
          ? `Quatre séances qui tournent : corps entier, genoux et hanches, corps entier, dos et coudes. Chacune dure ${SESSION_LENGTH}, échauffement compris, et renforce les grands muscles en ménageant genoux, dos et coudes.`
          : "A et B en alternance. Avec 3 séances, chaque muscle reçoit une dizaine de séries par semaine, le volume recommandé par l'ACSM en 2026."}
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
                    {formatPrescription(e, e.sets)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-600 mt-3 leading-relaxed">
        {IS_ROSE
          ? 'Repos de 1 min à 1 min 30 entre les séries. Échauffe-toi 5 minutes (vélo, marche rapide) avant de commencer. Le vélo et la natation sont d’excellents compléments, doux pour les genoux.'
          : 'Repos de 1 min 30 à 3 min sur les gros exercices. Le cardio reste un bonus : 2 à 3 séances modérées par semaine, à vélo de préférence, ne freinent pas la prise de muscle.'}
      </p>
      {PAIN_RULE && <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">{PAIN_RULE}</p>}
    </div>
  );
}

function DietBreakCard({ coach }: { coach: CoachSummary }) {
  const dietBreaks = useCoachStore((s) => s.dietBreaks);
  const startDietBreak = useCoachStore((s) => s.startDietBreak);
  const endDietBreak = useCoachStore((s) => s.endDietBreak);
  const week = coach.phase.week;
  const past = dietBreaks.filter((b) => b.end < coach.today);
  const maintenance = coach.targets.maintenance + coach.targets.adjustmentsTotal;
  const suggested = week >= 10 && past.length === 0;

  return (
    <div className={suggested && !coach.dietBreak ? 'card-glow p-4' : 'card p-4'}>
      <div className="flex items-center gap-2 mb-1">
        <PauseIcon className="w-4 h-4 text-slate-500" />
        <p className="label-micro">Pause diète</p>
      </div>
      {coach.dietBreak ? (
        <>
          <p className="text-sm text-slate-300 leading-relaxed">
            En cours jusqu’au {formatShort(coach.dietBreak.end)}. Cible à maintenance :{' '}
            {fmt(coach.targets.kcal)} kcal.
          </p>
          <button
            onClick={() => window.confirm('Reprendre le déficit dès aujourd’hui ?') && endDietBreak(coach.today)}
            className="btn-soft w-full py-2.5 mt-3 text-sm"
          >
            Reprendre le déficit maintenant
          </button>
        </>
      ) : (
        <>
          <p className="text-xs text-slate-400 leading-relaxed">
            Une à deux semaines à maintenance (environ {fmt(maintenance)} kcal), entraînement et protéines
            inchangés. Chez les pratiquants, elle ne fait pas perdre plus de gras mais réduit nettement la faim
            (Peos 2021). {suggested ? 'Tu arrives au bon moment : semaine 10 ou plus.' : 'Conseillée vers la semaine 10 à 12, ou dès que la faim devient pénible.'}
          </p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => startDietBreak(coach.today, 1)} className="btn-soft flex-1 py-2.5 text-sm">
              1 semaine
            </button>
            <button onClick={() => startDietBreak(coach.today, 2)} className="btn-soft flex-1 py-2.5 text-sm">
              2 semaines
            </button>
          </div>
          {past.length > 0 && (
            <p className="text-[11px] text-slate-600 mt-2">
              Dernière pause terminée le {formatShort(past[past.length - 1].end)}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function CreatineCard({ coach }: { coach: CoachSummary }) {
  const saveProfile = useCoachStore((s) => s.saveProfile);
  const on = !!coach.profile.creatine;
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-1">
        <PillIcon className="w-4 h-4 text-slate-500" />
        <p className="label-micro">Créatine</p>
      </div>
      <p className="text-xs text-slate-400 leading-relaxed">
        Avec la protéine, le seul supplément à preuve solide : un peu plus de masse maigre et de force avec la
        musculation. 3 à 5 g de monohydrate par jour, à n’importe quelle heure. Prévois 1 à 2 kg de plus sur la
        balance les premières semaines : c’est de l’eau dans le muscle, pas du gras.
      </p>
      <label className="flex items-center justify-between gap-3 mt-3">
        <span className="text-sm text-slate-200">Suivre la prise chaque jour</span>
        <button
          role="switch"
          aria-checked={on}
          onClick={() => saveProfile({ ...coach.profile, creatine: !on })}
          className={`w-11 h-6 rounded-full transition relative shrink-0 ${on ? 'bg-accent' : 'bg-white/10'}`}
        >
          <span
            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}
          />
        </button>
      </label>
    </div>
  );
}

function CalendarCard({ coach }: { coach: CoachSummary }) {
  const [time, setTime] = useState('18:00');
  const [weighIn, setWeighIn] = useState(true);
  const [monthly, setMonthly] = useState(true);
  const [backup, setBackup] = useState(true);
  const [done, setDone] = useState(false);
  const days = coach.profile.trainingDays.map((d) => DAY_LABELS[d].toLowerCase()).join(', ');
  const options: { label: string; value: boolean; set: (v: boolean) => void }[] = [
    { label: 'Pesée chaque matin à 7 h', value: weighIn, set: setWeighIn },
    { label: 'Bilan du mois (taille et photos), toutes les 4 semaines', value: monthly, set: setMonthly },
    { label: 'Sauvegarde des données, le dimanche à 19 h', value: backup, set: setBackup },
  ];

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-1">
        <CalendarIcon className="w-4 h-4 text-slate-500" />
        <p className="label-micro">Rappels dans ton agenda</p>
      </div>
      <p className="text-xs text-slate-400 leading-relaxed">
        Tes séances ({days}) avec une alarme 30 minutes avant. Ton agenda sonne même quand l’app est fermée.
      </p>
      <div className="flex items-center gap-2 mt-3">
        <span className="text-sm text-slate-300">Heure des séances</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value || '18:00')}
          className="field px-2 py-1.5 text-sm ml-auto"
        />
      </div>
      <div className="space-y-2 mt-3">
        {options.map((o) => (
          <label key={o.label} className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={o.value}
              onChange={(e) => o.set(e.target.checked)}
              className="accent-accent w-4 h-4 shrink-0"
            />
            {o.label}
          </label>
        ))}
      </div>
      <button
        onClick={() => {
          downloadCalendar(
            buildCalendar(coach.profile, coach.today, {
              time,
              durationMin: 60,
              alarmMin: 30,
              weighIn,
              monthly,
              backup,
            })
          );
          setDone(true);
        }}
        className="btn-accent-soft w-full py-2.5 mt-3 text-sm"
      >
        Ajouter à mon agenda
      </button>
      {done && (
        <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
          Fichier créé. Ouvre-le s’il ne s’est pas ouvert tout seul, puis choisis « Tout ajouter ». Si tu changes
          tes jours de séance, recrée-le et supprime l’ancien calendrier.
        </p>
      )}
    </div>
  );
}

export default function PlanTab({ coach, onEdit }: Props) {
  const resetPlan = useCoachStore((s) => s.resetPlan);
  const p = coach.profile;
  return (
    <div className="space-y-4">
      <Targets coach={coach} />
      <DietBreakCard coach={coach} />
      <Phases coach={coach} />
      <Program week={coach.phase.week} />
      <CalendarCard coach={coach} />
      <CreatineCard coach={coach} />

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
