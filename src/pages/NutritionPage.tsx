import { useMemo, useState } from 'react';
import { themeColor } from '../theme';
import { Link } from 'react-router-dom';
import { useCoachStore } from '../store/useCoachStore';
import { useCoach } from '../coach/useCoach';
import { addDays, todayISO } from '../coach/plan';
import { PROTEIN_BOOSTERS } from '../data/foods';
import FoodPicker, { portionOf } from '../components/nutrition/FoodPicker';
import DayPlansSheet from '../components/nutrition/DayPlansSheet';
import { MEAL_LABELS, MEAL_ORDER, mealForNow } from '../components/nutrition/meals';
import { CalendarIcon, ChevronIcon, PlusIcon, TrashIcon } from '../components/icons';
import { formatDate } from '../utils';
import type { Meal } from '../types/coach';

const fmt = (n: number) => Math.round(n).toLocaleString('fr-CH');

function Ring({ value, target }: { value: number; target: number }) {
  const size = 112;
  const r = 48;
  const c = 2 * Math.PI * r;
  const ratio = target > 0 ? Math.min(1, value / target) : 0;
  const over = target > 0 && value > target + 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <defs>
        <linearGradient id="kcal-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style={{ stopColor: themeColor('accent-light') }} />
          <stop offset="100%" style={{ stopColor: themeColor('cyan') }} />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="8" style={{ stroke: themeColor('white', 0.07) }} />
      {ratio > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          style={{ stroke: over ? themeColor('warn') : 'url(#kcal-ring)' }}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${ratio * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}

export default function NutritionPage() {
  const coach = useCoach();
  const foodLog = useCoachStore((s) => s.foodLog);
  const removeFood = useCoachStore((s) => s.removeFood);
  const addFood = useCoachStore((s) => s.addFood);
  const allFoods = useCoachStore((s) => s.allFoods);
  const saveMealTemplate = useCoachStore((s) => s.saveMealTemplate);
  const [date, setDate] = useState(todayISO());
  const [picker, setPicker] = useState<Meal | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const today = todayISO();

  const entries = useMemo(() => foodLog.filter((f) => f.date === date), [foodLog, date]);
  const totals = entries.reduce(
    (acc, f) => ({
      kcal: acc.kcal + f.kcal,
      protein: acc.protein + f.protein,
      carbs: acc.carbs + f.carbs,
      fat: acc.fat + f.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const targets = coach?.targets;
  const kcalLeft = targets ? targets.kcal - totals.kcal : 0;
  const proteinLeft = targets ? targets.protein - totals.protein : 0;

  // Compléments qui rentrent dans le budget restant, les plus riches en protéines d'abord.
  const boosters = useMemo(() => {
    if (!targets || proteinLeft < 15) return [];
    const foods = allFoods();
    return PROTEIN_BOOSTERS.map((id) => foods.find((f) => f.id === id))
      .filter((f): f is NonNullable<typeof f> => !!f && !!f.portion)
      .map((f) => ({ food: f, values: portionOf(f, f.portion!.grams) }))
      // Une portion qui rapporte moins de 15 g ne vaut pas la suggestion.
      .filter((b) => b.values.protein >= 15 && b.values.kcal <= Math.max(kcalLeft, 150))
      .sort((a, b) => b.values.protein / b.values.kcal - a.values.protein / a.values.kcal)
      .slice(0, 3);
  }, [targets, proteinLeft, kcalLeft, allFoods]);

  const isToday = date === today;

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setDate(addDays(date, -1))}
          className="w-10 h-10 rounded-xl bg-surface-raised border border-line grid place-items-center text-slate-400"
          aria-label="Jour précédent"
        >
          <ChevronIcon className="w-4 h-4 rotate-90" />
        </button>
        <button onClick={() => setDate(today)} className="text-sm font-semibold">
          {isToday ? 'Aujourd’hui' : formatDate(date)}
        </button>
        <button
          onClick={() => setDate(addDays(date, 1))}
          disabled={date >= today}
          className="w-10 h-10 rounded-xl bg-surface-raised border border-line grid place-items-center text-slate-400 disabled:opacity-30"
          aria-label="Jour suivant"
        >
          <ChevronIcon className="w-4 h-4 -rotate-90" />
        </button>
      </div>

      {!targets && (
        <Link to="/" className="card-glow p-4 block">
          <p className="text-sm font-semibold">Crée ton plan pour avoir tes cibles</p>
          <p className="text-xs text-slate-500 mt-1">
            L'onglet Coach calcule tes calories et tes protéines en deux minutes.
          </p>
        </Link>
      )}

      <div className="card-glow p-4">
        <div className="flex items-center gap-4">
          <div className="relative grid place-items-center shrink-0">
            <Ring value={totals.kcal} target={targets?.kcal ?? 0} />
            <div className="absolute text-center">
              <p className="text-xl font-bold leading-none">
                {targets ? fmt(Math.abs(kcalLeft)) : fmt(totals.kcal)}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">
                {targets ? (kcalLeft >= 0 ? 'kcal restantes' : 'kcal de trop') : 'kcal'}
              </p>
            </div>
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="font-semibold text-slate-200">Protéines</span>
                <span className="text-slate-400 tabular-nums">
                  {fmt(totals.protein)}
                  {targets ? ` / ${targets.protein}` : ''} g
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-cyan"
                  style={{ width: `${targets ? Math.min(100, (totals.protein / targets.protein) * 100) : 0}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <p className="text-slate-500">Glucides</p>
                <p className="font-semibold tabular-nums">
                  {fmt(totals.carbs)}
                  <span className="text-slate-500 font-normal">{targets ? ` / ${targets.carbs}` : ''} g</span>
                </p>
              </div>
              <div>
                <p className="text-slate-500">Lipides</p>
                <p className="font-semibold tabular-nums">
                  {fmt(totals.fat)}
                  <span className="text-slate-500 font-normal">{targets ? ` / ${targets.fat}` : ''} g</span>
                </p>
              </div>
            </div>
          </div>
        </div>
        {targets && (
          <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
            Les deux chiffres qui comptent : les calories et les protéines. La répartition entre glucides
            et lipides est à ton goût, tant que les lipides ne tombent pas trop bas.
          </p>
        )}
      </div>

      {targets && (
        <button
          onClick={() => setPlansOpen(true)}
          className="card w-full p-4 flex items-center gap-3 text-left active:scale-[0.99] transition"
        >
          <span className="w-10 h-10 rounded-xl grid place-items-center bg-accent/10 border border-accent/20 shrink-0">
            <CalendarIcon className="w-5 h-5 text-accent" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold">Journées types</span>
            <span className="block text-xs text-slate-500">
              {entries.length === 0
                ? 'Pas d’idée ? 4 menus calés sur tes cibles, à ajouter en un geste.'
                : '4 menus calés sur tes cibles, à reprendre repas par repas.'}
            </span>
          </span>
          <ChevronIcon className="w-4 h-4 -rotate-90 text-slate-500 shrink-0" />
        </button>
      )}

      {boosters.length > 0 && isToday && (
        <div className="card p-4">
          <p className="text-sm font-semibold">Il te manque {fmt(proteinLeft)} g de protéines</p>
          <p className="text-xs text-slate-500 mb-3">De quoi boucler la journée sans exploser les calories :</p>
          <div className="space-y-1.5">
            {boosters.map(({ food, values }) => (
              <button
                key={food.id}
                onClick={() =>
                  addFood({
                    date,
                    meal: mealForNow(),
                    name: food.name,
                    foodId: food.id,
                    amountLabel: food.portion!.label,
                    ...values,
                  })
                }
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl bg-black/20 border border-white/[0.05] active:scale-[0.99] transition text-left"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-sm truncate">
                    {food.name} <span className="text-slate-500">· {food.portion!.label}</span>
                  </span>
                  <span className="block text-xs text-slate-500">
                    <span className="text-accent font-semibold">{fmt(values.protein)} g</span> pour {fmt(values.kcal)} kcal
                  </span>
                </span>
                <PlusIcon className="w-4 h-4 text-accent shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {MEAL_ORDER.map((meal) => {
        const items = entries.filter((e) => e.meal === meal);
        const kcal = items.reduce((a, i) => a + i.kcal, 0);
        const protein = items.reduce((a, i) => a + i.protein, 0);
        return (
          <section key={meal} className="card p-4">
            <div className="flex items-baseline justify-between mb-2">
              <p className="text-sm font-semibold">{MEAL_LABELS[meal]}</p>
              {items.length > 0 && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {fmt(kcal)} kcal · {fmt(protein)} g prot.
                </p>
              )}
            </div>
            {items.length > 0 && (
              <ul className="divide-y divide-white/[0.05] mb-2">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2">
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm truncate">{i.name}</span>
                      <span className="block text-xs text-slate-500">
                        {i.amountLabel ? `${i.amountLabel} · ` : ''}
                        {fmt(i.kcal)} kcal · {i.protein.toLocaleString('fr-CH')} g prot.
                      </span>
                    </span>
                    <button onClick={() => removeFood(i.id)} className="text-slate-600 p-1" aria-label="Supprimer">
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <button onClick={() => setPicker(meal)} className="btn-accent-soft flex-1 py-2 text-sm flex items-center justify-center gap-1.5">
                <PlusIcon className="w-4 h-4" /> Ajouter
              </button>
              {items.length > 0 && (
                <button
                  onClick={() => {
                    const name = window.prompt('Nom de ce repas', MEAL_LABELS[meal]);
                    if (name !== null) saveMealTemplate(name, items);
                  }}
                  className="btn-soft px-3 py-2 text-xs"
                >
                  Enregistrer ce repas
                </button>
              )}
            </div>
          </section>
        );
      })}

      <p className="text-[11px] text-slate-600 text-center leading-relaxed px-4">
        Valeurs moyennes des tables CIQUAL et USDA. Pour un produit précis, crée l'aliment à partir de
        son étiquette.
      </p>

      {picker && <FoodPicker date={date} initialMeal={picker} onClose={() => setPicker(null)} />}
      {plansOpen && targets && (
        <DayPlansSheet
          date={date}
          isToday={isToday}
          kcal={targets.kcal}
          protein={targets.protein}
          onClose={() => setPlansOpen(false)}
        />
      )}
    </div>
  );
}
