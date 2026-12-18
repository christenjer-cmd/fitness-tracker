import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { DAY_PLANS, mealEntries, scalePlan } from '../../coach/dayPlans';
import { useCoachStore } from '../../store/useCoachStore';
import { formatDate } from '../../utils';
import { CheckIcon, CloseIcon, PlusIcon } from '../icons';
import { MEAL_LABELS } from './meals';

interface Props {
  date: string;
  isToday: boolean;
  kcal: number;
  protein: number;
  onClose: () => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString('fr-CH');

const TO_MEAL: Record<string, string> = {
  matin: 'au petit-déjeuner',
  midi: 'au déjeuner',
  collation: 'à la collation',
  soir: 'au dîner',
};

/** Menus d'une journée complète, recalculés sur les cibles, à ajouter en un geste. */
export default function DayPlansSheet({ date, isToday, kcal, protein, onClose }: Props) {
  const addFoods = useCoachStore((s) => s.addFoods);
  const [planId, setPlanId] = useState(DAY_PLANS[0].id);
  const [added, setAdded] = useState<string[]>([]);
  const plan = DAY_PLANS.find((p) => p.id === planId) ?? DAY_PLANS[0];
  const scaled = useMemo(() => scalePlan(plan, kcal, protein), [plan, kcal, protein]);
  const dayLabel = isToday ? 'aujourd’hui' : `le ${formatDate(date)}`;

  function addMeal(index: number) {
    addFoods(mealEntries(scaled.meals[index], date));
    setAdded((a) => [...a, `${planId}:${index}`]);
  }

  function addAll() {
    addFoods(scaled.meals.flatMap((m) => mealEntries(m, date)));
    setAdded(scaled.meals.map((_, i) => `${planId}:${i}`));
  }

  return createPortal(
    <div className="fixed inset-0 bg-ink/95 backdrop-blur-md z-40 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Journées types">
      <div className="max-w-lg mx-auto px-4 pt-4 pb-10">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold">Journées types</h2>
          <button onClick={onClose} className="p-2 -m-2 text-slate-400" aria-label="Fermer">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Quantités calculées pour tes cibles : {fmt(kcal)} kcal et {fmt(protein)} g de protéines. Suis-les
          telles quelles, ou ajoute un repas et adapte-le.
        </p>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-3">
          {DAY_PLANS.map((p) => (
            <button key={p.id} onClick={() => setPlanId(p.id)} className={p.id === planId ? 'chip-on' : 'chip-off'}>
              {p.name}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-300 mt-3">{plan.hint}</p>

        <div className="card-glow p-3 mt-3 grid grid-cols-4 gap-2 text-center">
          {[
            { label: 'kcal', value: fmt(scaled.kcal) },
            { label: 'protéines', value: `${fmt(scaled.protein)} g` },
            { label: 'glucides', value: `${fmt(scaled.carbs)} g` },
            { label: 'lipides', value: `${fmt(scaled.fat)} g` },
          ].map((t) => (
            <div key={t.label}>
              <p className="text-base font-bold tabular-nums">{t.value}</p>
              <p className="text-[10px] text-slate-500">{t.label}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3 mt-3">
          {scaled.meals.map((meal, index) => {
            const done = added.includes(`${planId}:${index}`);
            return (
              <section key={index} className="card p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="label-micro">{MEAL_LABELS[meal.meal]}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {fmt(meal.kcal)} kcal · {fmt(meal.protein)} g prot.
                  </p>
                </div>
                <p className="text-sm font-semibold mt-1">{meal.title}</p>
                <ul className="mt-2 space-y-1">
                  {meal.items.map((i) => (
                    <li key={i.food.id} className="flex justify-between gap-2 text-xs">
                      <span className="text-slate-300 min-w-0 truncate">{i.food.name}</span>
                      <span className="text-slate-400 tabular-nums shrink-0">{i.label}</span>
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => addMeal(index)}
                  className={`w-full mt-3 py-2 text-sm flex items-center justify-center gap-1.5 ${
                    done ? 'btn-soft text-accent' : 'btn-accent-soft'
                  }`}
                >
                  {done ? <CheckIcon className="w-4 h-4" /> : <PlusIcon className="w-4 h-4" />}
                  {done ? 'Ajouté' : `Ajouter ${TO_MEAL[meal.meal]}`}
                </button>
              </section>
            );
          })}
        </div>

        <button onClick={addAll} className="btn-primary w-full py-3.5 mt-4">
          Ajouter toute la journée pour {dayLabel}
        </button>
        <p className="text-[11px] text-slate-600 mt-3 text-center leading-relaxed">
          Les sources de protéines s’ajustent à ta cible de protéines, les féculents et matières grasses à tes
          calories. Légumes et fruits restent fixes : manges-en autant que tu veux.
        </p>
      </div>
    </div>,
    document.body
  );
}
