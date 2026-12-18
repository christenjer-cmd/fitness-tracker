import { useState } from 'react';
import { useCoachStore } from '../../store/useCoachStore';
import type { ActivityLevel, Pace, Profile, Sex } from '../../types/coach';
import {
  ACTIVITY_LEVELS,
  DAY_LABELS,
  PACES,
  bmi,
  computeTargets,
  formatKg,
  todayISO,
} from '../../coach/plan';
import { TargetIcon } from '../icons';

interface Props {
  initial?: Profile;
  onDone: () => void;
}

function toNumber(value: string): number {
  return Number(value.replace(',', '.'));
}

export default function ProfileForm({ initial, onDone }: Props) {
  const saveProfile = useCoachStore((s) => s.saveProfile);
  const [sex, setSex] = useState<Sex | undefined>(initial?.sex);
  const [age, setAge] = useState(initial ? String(initial.age) : '');
  const [height, setHeight] = useState(initial ? String(initial.heightCm) : '');
  const [weight, setWeight] = useState(initial ? String(initial.startWeightKg) : '');
  const [target, setTarget] = useState(initial ? String(initial.targetWeightKg) : '');
  const [activity, setActivity] = useState<ActivityLevel>(initial?.activity ?? 'peu-actif');
  const [pace, setPace] = useState<Pace>(initial?.pace ?? 'equilibre');
  const [trainingDays, setTrainingDays] = useState<number[]>(initial?.trainingDays ?? [0, 2, 4]);
  const [why, setWhy] = useState(initial?.why ?? '');

  const heightCm = toNumber(height);
  const weightKg = toNumber(weight);
  const ageYears = toNumber(age);
  const validBody = heightCm >= 130 && heightCm <= 230 && weightKg >= 35 && weightKg <= 300;
  const currentBmi = validBody ? bmi(weightKg, heightCm) : undefined;
  // Suggestion de poids visé : celui d'un IMC de 25 si on est au-dessus, sinon le poids actuel.
  const suggestedTarget = validBody
    ? Math.round(currentBmi! > 25 ? 25 * (heightCm / 100) ** 2 : weightKg)
    : undefined;
  const targetKg = target ? toNumber(target) : suggestedTarget ?? 0;

  const draft: Profile | undefined =
    sex && validBody && ageYears >= 14 && ageYears <= 100 && targetKg >= 35 && trainingDays.length > 0
      ? {
          sex,
          age: Math.round(ageYears),
          heightCm: Math.round(heightCm),
          startWeightKg: weightKg,
          targetWeightKg: targetKg,
          activity,
          pace,
          trainingDays: [...trainingDays].sort(),
          why: why.trim(),
          startDate: initial?.startDate ?? todayISO(),
        }
      : undefined;

  const preview = draft ? computeTargets(draft, draft.startWeightKg, []) : undefined;

  function toggleDay(day: number) {
    setTrainingDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));
  }

  function submit() {
    if (!draft) return;
    saveProfile(draft);
    onDone();
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="card-glow p-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl grid place-items-center bg-accent/10 border border-accent/25">
            <TargetIcon className="w-5 h-5 text-accent" />
          </span>
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {initial ? 'Modifier mon plan' : 'Construisons ton plan'}
            </h2>
            <p className="text-xs text-slate-500">
              Calories, protéines et entraînement calculés d'après la recherche.
            </p>
          </div>
        </div>
      </div>

      <section className="card p-4 space-y-4">
        <p className="label-micro">Toi</p>
        <div>
          <p className="text-xs text-slate-400 mb-1.5">Sexe (pour le calcul du métabolisme)</p>
          <div className="flex gap-2">
            {(['homme', 'femme'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSex(s)}
                className={`flex-1 ${sex === s ? 'chip-on' : 'chip-off'} py-2 text-sm`}
              >
                {s === 'homme' ? 'Homme' : 'Femme'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="text-xs text-slate-400">Âge</span>
            <input
              inputMode="numeric"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="ans"
              className="field w-full px-3 py-2.5 mt-1 text-sm font-semibold"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-400">Taille (cm)</span>
            <input
              inputMode="numeric"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="ex. 175"
              className="field w-full px-3 py-2.5 mt-1 text-sm font-semibold"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-400">Poids (kg)</span>
            <input
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="ex. 80"
              className="field w-full px-3 py-2.5 mt-1 text-sm font-semibold"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-slate-400">Poids visé (kg)</span>
          <input
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={suggestedTarget ? `suggestion : ${suggestedTarget}` : 'kg'}
            className="field w-full px-3 py-2.5 mt-1 text-sm font-semibold"
          />
          {currentBmi && (
            <span className="block text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              IMC actuel {formatKg(currentBmi)}. Le poids visé reste indicatif : en recomposition,
              le tour de taille et la force comptent plus que la balance.
            </span>
          )}
        </label>
      </section>

      <section className="card p-4 space-y-3">
        <p className="label-micro">Activité en dehors de la salle</p>
        <div className="space-y-1.5">
          {(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setActivity(level)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition ${
                activity === level
                  ? 'border-accent/40 bg-accent/[0.08]'
                  : 'border-white/[0.07] bg-black/20'
              }`}
            >
              <span className={`block text-sm font-semibold ${activity === level ? 'text-accent' : ''}`}>
                {ACTIVITY_LEVELS[level].label}
              </span>
              <span className="block text-xs text-slate-500">{ACTIVITY_LEVELS[level].hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-4 space-y-3">
        <p className="label-micro">Jours de musculation</p>
        <div className="grid grid-cols-7 gap-1.5">
          {DAY_LABELS.map((label, day) => (
            <button
              key={label}
              type="button"
              onClick={() => toggleDay(day)}
              className={`py-2 rounded-xl text-xs font-semibold border transition ${
                trainingDays.includes(day)
                  ? 'border-transparent text-accent-ink bg-gradient-to-br from-accent-light to-accent'
                  : 'border-white/10 bg-white/[0.04] text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Trois séances suffisent : chaque muscle travaillé deux fois par semaine, c'est ce que
          recommande l'ACSM depuis 2026. Choisir des jours fixes aide à tenir.
        </p>
      </section>

      <section className="card p-4 space-y-3">
        <p className="label-micro">Rythme</p>
        <div className="space-y-1.5">
          {(Object.keys(PACES) as Pace[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPace(p)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition ${
                pace === p ? 'border-accent/40 bg-accent/[0.08]' : 'border-white/[0.07] bg-black/20'
              }`}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className={`text-sm font-semibold ${pace === p ? 'text-accent' : ''}`}>
                  {PACES[p].label}
                  {p === 'equilibre' && (
                    <span className="ml-2 text-[10px] uppercase tracking-wider text-cyan-soft">
                      conseillé
                    </span>
                  )}
                </span>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  −{PACES[p].deficit} kcal/j
                </span>
              </span>
              <span className="block text-xs text-slate-500 mt-0.5">{PACES[p].hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-4 space-y-2">
        <p className="label-micro">Ton pourquoi</p>
        <textarea
          value={why}
          onChange={(e) => setWhy(e.target.value)}
          rows={3}
          placeholder="Pourquoi tu fais ça, avec tes mots. Tu le reliras chaque jour."
          className="field w-full px-3 py-2.5 text-sm resize-none"
        />
      </section>

      {preview && (
        <div className="card p-4 grid grid-cols-2 gap-2">
          <div className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
            <p className="label-micro">Calories</p>
            <p className="text-xl font-bold text-gradient">
              {preview.kcal.toLocaleString('fr-CH')}
              <span className="text-xs font-normal text-slate-400"> kcal</span>
            </p>
          </div>
          <div className="bg-black/25 border border-white/[0.06] rounded-xl px-3 py-2.5">
            <p className="label-micro">Protéines</p>
            <p className="text-xl font-bold text-gradient">
              {preview.protein}
              <span className="text-xs font-normal text-slate-400"> g</span>
            </p>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {initial && (
          <button type="button" onClick={onDone} className="btn-soft flex-1 py-3.5">
            Annuler
          </button>
        )}
        <button type="button" onClick={submit} disabled={!draft} className="btn-primary flex-[2] py-3.5">
          {initial ? 'Enregistrer' : 'Lancer mon plan'}
        </button>
      </div>
      {!draft && (
        <p className="text-xs text-slate-500 text-center -mt-2">
          Renseigne ton sexe, ton âge, ta taille, ton poids et au moins un jour d'entraînement.
        </p>
      )}
    </div>
  );
}
