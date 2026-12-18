import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCoachStore } from '../../store/useCoachStore';
import { FOOD_CATEGORY_LABELS } from '../../data/foods';
import { portionValues } from '../../coach/nutrition';
import type { Food, FoodCategory, FoodLogEntry, Meal } from '../../types/coach';
import { BarcodeIcon, CheckIcon, CloseIcon, PlusIcon, SearchIcon, TrashIcon } from '../icons';
import BarcodeScanner from './BarcodeScanner';
import { MEAL_LABELS } from './meals';

interface Props {
  date: string;
  initialMeal: Meal;
  onClose: () => void;
}

type Mode = 'aliments' | 'recents' | 'repas' | 'rapide';

const MODE_LABELS: Record<Mode, string> = {
  aliments: 'Aliments',
  recents: 'Récents',
  repas: 'Mes repas',
  rapide: 'Rapide',
};

function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function num(value: string): number {
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const fr = (n: number) => n.toLocaleString('fr-CH');

/** Valeurs d'une quantité d'aliment, arrondies pour l'affichage et le journal. */
export const portionOf = portionValues;

function MealChips({ meal, onChange }: { meal: Meal; onChange: (m: Meal) => void }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
      {(Object.keys(MEAL_LABELS) as Meal[]).map((m) => (
        <button key={m} onClick={() => onChange(m)} className={meal === m ? 'chip-on' : 'chip-off'}>
          {MEAL_LABELS[m]}
        </button>
      ))}
    </div>
  );
}

function QuantityPanel({
  food,
  meal,
  onMeal,
  onAdd,
  onBack,
}: {
  food: Food;
  meal: Meal;
  onMeal: (m: Meal) => void;
  onAdd: (entry: Omit<FoodLogEntry, 'id' | 'date' | 'meal'>) => void;
  onBack: () => void;
}) {
  const [byPortion, setByPortion] = useState(!!food.portion);
  const [amount, setAmount] = useState(food.portion ? '1' : '100');
  const value = num(amount);
  const grams = byPortion && food.portion ? value * food.portion.grams : value;
  const values = portionOf(food, grams);
  const unit = food.unit === 'ml' ? 'ml' : 'g';

  function step(delta: number) {
    const stepSize = byPortion ? 0.5 : 10;
    setAmount(String(Math.max(0, round1(value + delta * stepSize))));
  }

  // « 1 filet », « 2 × 1 filet » ou « 180 g ».
  const label =
    byPortion && food.portion
      ? value === 1
        ? food.portion.label
        : `${value.toLocaleString('fr-CH')} × ${food.portion.label}`
      : `${Math.round(grams)} ${unit}`;

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4 animate-fade-in">
      <button onClick={onBack} className="text-xs text-slate-500">
        ‹ Retour à la liste
      </button>
      <div>
        <p className="text-lg font-bold">{food.name}</p>
        <p className="text-xs text-slate-500">
          Pour 100 {unit} : {fr(food.kcal)} kcal · {fr(food.protein)} g protéines · {fr(food.carbs)} g
          glucides · {fr(food.fat)} g lipides
        </p>
      </div>

      {food.portion && (
        <div className="flex gap-1.5 p-1 bg-surface-sunken border border-line rounded-2xl">
          <button
            onClick={() => {
              setByPortion(true);
              setAmount('1');
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
              byPortion ? 'bg-surface-raised text-accent' : 'text-slate-500'
            }`}
          >
            Portions ({food.portion.label} = {food.portion.grams} {unit})
          </button>
          <button
            onClick={() => {
              setByPortion(false);
              setAmount(String(food.portion!.grams));
            }}
            className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
              !byPortion ? 'bg-surface-raised text-accent' : 'text-slate-500'
            }`}
          >
            {unit === 'ml' ? 'Millilitres' : 'Grammes'}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <button onClick={() => step(-1)} className="btn-soft w-12 h-12 text-xl shrink-0" aria-label="Moins">
          −
        </button>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="field flex-1 min-w-0 h-12 text-center text-xl font-bold"
          aria-label="Quantité"
        />
        <button onClick={() => step(1)} className="btn-soft w-12 h-12 text-xl shrink-0" aria-label="Plus">
          +
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { label: 'kcal', value: values.kcal },
          { label: 'prot.', value: values.protein },
          { label: 'gluc.', value: values.carbs },
          { label: 'lip.', value: values.fat },
        ].map((v) => (
          <div key={v.label} className="bg-black/25 border border-white/[0.06] rounded-xl py-2">
            <p className={`text-base font-bold ${v.label === 'prot.' ? 'text-gradient' : ''}`}>
              {v.value.toLocaleString('fr-CH')}
            </p>
            <p className="text-[10px] text-slate-500">{v.label}</p>
          </div>
        ))}
      </div>

      <MealChips meal={meal} onChange={onMeal} />

      <button
        disabled={grams <= 0}
        onClick={() => onAdd({ name: food.name, foodId: food.id, amountLabel: label, ...values })}
        className="btn-primary w-full py-3.5"
      >
        Ajouter · {MEAL_LABELS[meal].toLowerCase()}
      </button>
    </div>
  );
}

function CustomFoodForm({
  onCreated,
  onCancel,
  barcode,
}: {
  onCreated: (food: Food) => void;
  onCancel: () => void;
  /** Code scanné sans fiche : l'aliment créé sera retrouvé au prochain scan. */
  barcode?: string;
}) {
  const addCustomFood = useCoachStore((s) => s.addCustomFood);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [portionLabel, setPortionLabel] = useState('');
  const [portionGrams, setPortionGrams] = useState('');
  const valid = name.trim() && num(kcal) > 0;

  function save() {
    if (!valid) return;
    const food = addCustomFood({
      name: name.trim(),
      category: 'plats',
      kcal: num(kcal),
      protein: num(protein),
      carbs: num(carbs),
      fat: num(fat),
      unit: 'g',
      portion:
        portionLabel.trim() && num(portionGrams) > 0
          ? { label: portionLabel.trim(), grams: num(portionGrams) }
          : undefined,
      barcode,
    });
    onCreated(food);
  }

  const field = 'field w-full px-3 py-2.5 text-sm';
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3 animate-fade-in">
      <button onClick={onCancel} className="text-xs text-slate-500">
        ‹ Retour à la liste
      </button>
      <p className="text-lg font-bold">Nouvel aliment</p>
      <p className="text-xs text-slate-500">Recopie l'étiquette, valeurs pour 100 g.</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className={field} />
      <div className="grid grid-cols-2 gap-2">
        <input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="kcal" className={field} />
        <input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="Protéines (g)" className={field} />
        <input inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} placeholder="Glucides (g)" className={field} />
        <input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} placeholder="Lipides (g)" className={field} />
      </div>
      <p className="text-xs text-slate-500 pt-1">Portion habituelle (facultatif)</p>
      <div className="grid grid-cols-2 gap-2">
        <input value={portionLabel} onChange={(e) => setPortionLabel(e.target.value)} placeholder="ex. 1 pot" className={field} />
        <input inputMode="decimal" value={portionGrams} onChange={(e) => setPortionGrams(e.target.value)} placeholder="grammes" className={field} />
      </div>
      <button onClick={save} disabled={!valid} className="btn-primary w-full py-3.5">
        Enregistrer l'aliment
      </button>
    </div>
  );
}

export default function FoodPicker({ date, initialMeal, onClose }: Props) {
  const allFoods = useCoachStore((s) => s.allFoods);
  const customFoods = useCoachStore((s) => s.customFoods);
  const foodLog = useCoachStore((s) => s.foodLog);
  const mealTemplates = useCoachStore((s) => s.mealTemplates);
  const addFood = useCoachStore((s) => s.addFood);
  const addFoods = useCoachStore((s) => s.addFoods);
  const deleteMealTemplate = useCoachStore((s) => s.deleteMealTemplate);
  const deleteCustomFood = useCoachStore((s) => s.deleteCustomFood);

  const [mode, setMode] = useState<Mode>('aliments');
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FoodCategory | 'tous' | 'perso'>('tous');
  const [selected, setSelected] = useState<Food | null>(null);
  const [creating, setCreating] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pendingBarcode, setPendingBarcode] = useState<string | undefined>(undefined);
  const [flash, setFlash] = useState<string | null>(null);

  // Saisie rapide
  const [quickName, setQuickName] = useState('');
  const [quickKcal, setQuickKcal] = useState('');
  const [quickProtein, setQuickProtein] = useState('');

  // customFoods dans les dépendances : allFoods() lit le store au moment de l'appel.
  const foods = useMemo(() => allFoods(), [allFoods, customFoods]);
  const filtered = useMemo(() => {
    const q = normalise(query.trim());
    return foods.filter((f) => {
      if (category === 'perso' && !f.isCustom) return false;
      if (category !== 'tous' && category !== 'perso' && f.category !== category) return false;
      return !q || normalise(f.name).includes(q);
    });
  }, [foods, query, category]);

  // Les derniers aliments notés, sans doublon, du plus récent au plus ancien.
  const recents = useMemo(() => {
    const seen = new Set<string>();
    const list: FoodLogEntry[] = [];
    for (let i = foodLog.length - 1; i >= 0 && list.length < 25; i--) {
      const f = foodLog[i];
      const key = `${f.name}|${f.amountLabel ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(f);
    }
    return list;
  }, [foodLog]);

  function confirm(text: string) {
    setFlash(text);
    window.setTimeout(() => setFlash((current) => (current === text ? null : current)), 1800);
  }

  function addEntry(entry: Omit<FoodLogEntry, 'id' | 'date' | 'meal'>) {
    addFood({ ...entry, date, meal });
    confirm(`${entry.name} ajouté`);
  }

  const categories: (FoodCategory | 'tous' | 'perso')[] = [
    'tous',
    ...(customFoods.length ? (['perso'] as const) : []),
    ...(Object.keys(FOOD_CATEGORY_LABELS) as FoodCategory[]),
  ];

  let body: JSX.Element;
  if (scanning) {
    body = (
      <BarcodeScanner
        onFound={(food) => {
          setScanning(false);
          setSelected(food);
        }}
        onCreateManual={(code) => {
          setScanning(false);
          setPendingBarcode(code);
          setCreating(true);
        }}
      />
    );
  } else if (creating) {
    body = (
      <CustomFoodForm
        barcode={pendingBarcode}
        onCancel={() => {
          setCreating(false);
          setPendingBarcode(undefined);
        }}
        onCreated={(food) => {
          setCreating(false);
          setPendingBarcode(undefined);
          setSelected(food);
        }}
      />
    );
  } else if (selected) {
    body = (
      <QuantityPanel
        food={selected}
        meal={meal}
        onMeal={setMeal}
        onBack={() => setSelected(null)}
        onAdd={(entry) => {
          addEntry(entry);
          setSelected(null);
        }}
      />
    );
  } else if (mode === 'aliments') {
    body = (
      <>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-4 pb-3">
          {categories.map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={category === c ? 'chip-on' : 'chip-off'}>
              {c === 'tous' ? 'Tous' : c === 'perso' ? 'Mes aliments' : FOOD_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto px-4 space-y-1.5 pb-4">
          <button
            onClick={() => setCreating(true)}
            className="w-full flex items-center gap-2 px-4 py-3 rounded-2xl border border-dashed border-white/15 text-sm text-slate-400"
          >
            <PlusIcon className="w-4 h-4" /> Créer un aliment depuis une étiquette
          </button>
          {filtered.map((f) => (
            <div key={f.id} className="card flex items-center">
              <button onClick={() => setSelected(f)} className="flex-1 min-w-0 text-left px-4 py-3">
                <span className="block text-sm font-semibold truncate">{f.name}</span>
                <span className="block text-xs text-slate-500">
                  {fr(f.kcal)} kcal · <span className="text-slate-300">{fr(f.protein)} g prot.</span> pour 100 {f.unit}
                  {f.portion ? ` · ${f.portion.label} ${f.portion.grams} ${f.unit}` : ''}
                </span>
              </button>
              {f.isCustom && (
                <button
                  onClick={() => window.confirm(`Supprimer « ${f.name} » ?`) && deleteCustomFood(f.id)}
                  className="px-3 text-slate-600"
                  aria-label="Supprimer l'aliment"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="text-sm text-slate-500 text-center py-6">
              Aucun aliment trouvé. Crée-le, ou utilise la saisie rapide.
            </p>
          )}
        </div>
      </>
    );
  } else if (mode === 'recents') {
    body = (
      <div className="flex-1 overflow-y-auto px-4 space-y-1.5 pb-4">
        {recents.length === 0 && (
          <p className="text-sm text-slate-500 text-center py-6">Les aliments notés apparaîtront ici.</p>
        )}
        {recents.map((f) => (
          <button
            key={f.id}
            onClick={() =>
              addEntry({
                name: f.name,
                kcal: f.kcal,
                protein: f.protein,
                carbs: f.carbs,
                fat: f.fat,
                foodId: f.foodId,
                amountLabel: f.amountLabel,
              })
            }
            className="card w-full text-left px-4 py-3 flex items-center gap-3 active:scale-[0.99] transition"
          >
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold truncate">{f.name}</span>
              <span className="block text-xs text-slate-500">
                {f.amountLabel ? `${f.amountLabel} · ` : ''}
                {fr(f.kcal)} kcal · {fr(f.protein)} g prot.
              </span>
            </span>
            <PlusIcon className="w-4 h-4 text-accent shrink-0" />
          </button>
        ))}
      </div>
    );
  } else if (mode === 'repas') {
    body = (
      <div className="flex-1 overflow-y-auto px-4 space-y-1.5 pb-4">
        {mealTemplates.length === 0 && (
          <p className="text-sm text-slate-500 text-center py-6 leading-relaxed">
            Aucun repas enregistré. Dans le journal, « Enregistrer ce repas » mémorise un repas que tu
            manges souvent pour le rajouter ensuite en un geste.
          </p>
        )}
        {mealTemplates.map((t) => {
          const kcal = t.items.reduce((a, i) => a + i.kcal, 0);
          const protein = t.items.reduce((a, i) => a + i.protein, 0);
          return (
            <div key={t.id} className="card flex items-center">
              <button
                onClick={() => {
                  addFoods(t.items.map((i) => ({ ...i, date, meal })));
                  confirm(`${t.name} ajouté`);
                }}
                className="flex-1 min-w-0 text-left px-4 py-3"
              >
                <span className="block text-sm font-semibold truncate">{t.name}</span>
                <span className="block text-xs text-slate-500 truncate">
                  {Math.round(kcal)} kcal · {Math.round(protein)} g prot. · {t.items.map((i) => i.name).join(', ')}
                </span>
              </button>
              <button
                onClick={() => window.confirm(`Supprimer « ${t.name} » ?`) && deleteMealTemplate(t.id)}
                className="px-3 text-slate-600"
                aria-label="Supprimer le repas"
              >
                <TrashIcon className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    );
  } else {
    const kcal = num(quickKcal);
    body = (
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
        <p className="text-xs text-slate-500 leading-relaxed">
          Pour un plat au restaurant ou chez des amis : une estimation honnête vaut mieux qu'un jour
          non noté.
        </p>
        <input
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Nom (facultatif)"
          className="field w-full px-3 py-2.5 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            inputMode="decimal"
            value={quickKcal}
            onChange={(e) => setQuickKcal(e.target.value)}
            placeholder="kcal"
            className="field w-full px-3 py-2.5 text-sm"
          />
          <input
            inputMode="decimal"
            value={quickProtein}
            onChange={(e) => setQuickProtein(e.target.value)}
            placeholder="Protéines (g)"
            className="field w-full px-3 py-2.5 text-sm"
          />
        </div>
        <MealChips meal={meal} onChange={setMeal} />
        <button
          disabled={kcal <= 0}
          onClick={() => {
            addEntry({
              name: quickName.trim() || 'Saisie rapide',
              kcal: Math.round(kcal),
              protein: round1(num(quickProtein)),
              carbs: 0,
              fat: 0,
            });
            setQuickName('');
            setQuickKcal('');
            setQuickProtein('');
          }}
          className="btn-primary w-full py-3.5"
        >
          Ajouter · {MEAL_LABELS[meal].toLowerCase()}
        </button>
      </div>
    );
  }

  return createPortal(
    <div className="fixed inset-0 bg-ink/95 backdrop-blur-md z-40 flex flex-col animate-fade-in">
      <div className="w-full max-w-md mx-auto flex flex-col h-full">
        <div className="px-4 pt-4 pb-3 flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setMode('aliments');
                setSelected(null);
                setCreating(false);
                setScanning(false);
              }}
              placeholder="Rechercher un aliment..."
              className="field w-full pl-9 pr-3 py-2.5 text-sm"
            />
          </div>
          <button
            onClick={() => {
              setScanning(!scanning);
              setSelected(null);
              setCreating(false);
            }}
            className={`w-10 h-10 rounded-xl border grid place-items-center active:scale-90 transition shrink-0 ${
              scanning ? 'bg-accent/15 border-accent/40 text-accent' : 'bg-surface-raised border-line text-slate-400'
            }`}
            aria-label={scanning ? 'Fermer le scanner' : 'Scanner un code-barres'}
            aria-pressed={scanning}
          >
            <BarcodeIcon className="w-[18px] h-[18px]" />
          </button>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-surface-raised border border-line grid place-items-center text-slate-400 active:scale-90 transition shrink-0"
            aria-label="Fermer"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {!selected && !creating && !scanning && (
          <div className="px-4 pb-3">
            <div className="flex gap-1 p-1 bg-surface-sunken border border-line rounded-2xl">
              {(Object.keys(MODE_LABELS) as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-semibold transition ${
                    mode === m ? 'bg-surface-raised text-accent shadow-card' : 'text-slate-500'
                  }`}
                >
                  {MODE_LABELS[m]}
                </button>
              ))}
            </div>
            {mode !== 'rapide' && (
              <p className="text-[11px] text-slate-500 mt-2">
                Ajout dans : <span className="text-slate-300">{MEAL_LABELS[meal]}</span>
              </p>
            )}
          </div>
        )}

        {body}

        {flash && (
          <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-2 rounded-xl bg-accent/15 border border-accent/30 px-3 py-2.5 text-sm text-accent animate-fade-up">
              <CheckIcon className="w-4 h-4" />
              <span className="truncate">{flash}</span>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
