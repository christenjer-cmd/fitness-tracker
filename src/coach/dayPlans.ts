// Journées types : des menus simples, recalculés pour tomber sur tes cibles.
//
// Chaque aliment a un rôle : les sources de protéines s'ajustent ensemble pour
// atteindre la cible de protéines, les féculents et matières grasses pour
// boucler les calories, et les légumes et fruits restent fixes. On résout ces
// deux équations, puis on arrondit à des quantités qui se pèsent facilement.

import type { Food, FoodLogEntry, Meal } from '../types/coach';
import { FOODS } from '../data/foods';
import { portionValues } from './nutrition';

type Role = 'P' | 'E' | 'F';

interface PlanItem {
  foodId: string;
  grams: number;
  role: Role;
}

export interface DayPlan {
  id: string;
  name: string;
  hint: string;
  meals: { meal: Meal; title: string; items: PlanItem[] }[];
}

const it = (foodId: string, grams: number, role: Role): PlanItem => ({ foodId, grams, role });

export const DAY_PLANS: DayPlan[] = [
  {
    id: 'classique',
    name: 'Classique',
    hint: 'Une cuisine simple : une viande ou un poisson, un féculent, des légumes.',
    meals: [
      {
        meal: 'matin',
        title: 'Porridge au skyr',
        items: [it('flocons-avoine', 60, 'E'), it('skyr', 150, 'P'), it('fruits-rouges', 125, 'F')],
      },
      {
        meal: 'midi',
        title: 'Poulet, riz, brocoli',
        items: [
          it('poulet-cuit', 150, 'P'),
          it('riz-cuit', 180, 'E'),
          it('brocoli', 200, 'F'),
          it('huile-olive', 10, 'E'),
        ],
      },
      { meal: 'collation', title: 'Séré et banane', items: [it('sere-maigre', 250, 'P'), it('banane', 120, 'F')] },
      {
        meal: 'soir',
        title: 'Saumon, pommes de terre, haricots',
        items: [it('saumon-cuit', 125, 'P'), it('pdt-cuites', 250, 'E'), it('haricots-verts', 200, 'F')],
      },
    ],
  },
  {
    id: 'sans-cuisine',
    name: 'Sans cuisiner',
    hint: 'Tout s’achète prêt : idéal pour le bureau ou les journées chargées.',
    meals: [
      {
        meal: 'matin',
        title: 'Yaourt grec, muesli, banane',
        items: [it('yaourt-grec-0', 300, 'P'), it('muesli', 50, 'E'), it('banane', 120, 'F')],
      },
      {
        meal: 'midi',
        title: 'Sandwich au thon et crudités',
        items: [
          it('thon-naturel', 112, 'P'),
          it('pain-complet', 80, 'E'),
          it('tomate', 120, 'F'),
          it('concombre', 150, 'F'),
          it('huile-olive', 10, 'E'),
        ],
      },
      {
        meal: 'collation',
        title: 'Cottage, pomme, amandes',
        items: [it('cottage', 200, 'P'), it('pomme', 150, 'F'), it('amandes', 20, 'E')],
      },
      {
        meal: 'soir',
        title: 'Wraps au poulet rôti',
        items: [
          it('poulet-cuit', 130, 'P'),
          it('tortilla', 120, 'E'),
          it('houmous', 30, 'E'),
          it('salade', 80, 'F'),
          it('poivron', 150, 'F'),
        ],
      },
    ],
  },
  {
    id: 'vegetarienne',
    name: 'Végétarienne',
    hint: 'Sans viande ni poisson : laitiers, œufs, tofu et légumineuses.',
    meals: [
      {
        meal: 'matin',
        title: 'Séré, avoine, kiwis',
        items: [it('sere-maigre', 250, 'P'), it('flocons-avoine', 50, 'E'), it('kiwi', 150, 'F')],
      },
      {
        meal: 'midi',
        title: 'Tofu sauté, quinoa, légumes',
        items: [
          it('tofu', 200, 'P'),
          it('quinoa-cuit', 180, 'E'),
          it('legumes-poeles', 200, 'F'),
          it('huile-olive', 10, 'E'),
        ],
      },
      {
        meal: 'collation',
        title: 'Skyr, fruits rouges, noix',
        items: [it('skyr', 150, 'P'), it('fruits-rouges', 125, 'F'), it('noix', 15, 'E')],
      },
      {
        meal: 'soir',
        title: 'Omelette, lentilles, épinards',
        items: [
          it('oeuf', 150, 'P'),
          it('blanc-oeuf', 99, 'P'),
          it('lentilles-cuites', 200, 'E'),
          it('epinards', 200, 'F'),
        ],
      },
    ],
  },
  {
    id: 'seance',
    name: 'Jour de séance',
    hint: 'Plus de glucides autour de l’entraînement, un shake après la séance.',
    meals: [
      {
        meal: 'matin',
        title: 'Œufs brouillés, pain, orange',
        items: [
          it('oeuf', 100, 'P'),
          it('blanc-oeuf', 99, 'P'),
          it('pain-complet', 80, 'E'),
          it('orange', 150, 'F'),
        ],
      },
      {
        meal: 'midi',
        title: 'Pâtes bolognaise maison',
        items: [
          it('boeuf-hache-5', 125, 'P'),
          it('pates-cuites', 200, 'E'),
          it('tomate', 120, 'F'),
          it('courgette', 200, 'F'),
        ],
      },
      {
        meal: 'collation',
        title: 'Shake après la séance',
        items: [it('whey', 30, 'P'), it('lait-demi', 250, 'E'), it('banane', 120, 'F')],
      },
      {
        meal: 'soir',
        title: 'Cabillaud, riz complet, haricots',
        items: [
          it('cabillaud', 150, 'P'),
          it('riz-complet-cuit', 180, 'E'),
          it('haricots-verts', 200, 'F'),
          it('huile-olive', 10, 'E'),
        ],
      },
    ],
  },
];

// Ce qui se compte à l'unité plutôt qu'au gramme.
const COUNTED = new Set(['oeuf', 'blanc-oeuf', 'pain-complet', 'tortilla', 'galette-riz']);

function roundGrams(food: Food, grams: number): number {
  if (COUNTED.has(food.id) && food.portion) {
    return Math.max(1, Math.round(grams / food.portion.grams)) * food.portion.grams;
  }
  if (food.category === 'gras') return Math.max(5, Math.round(grams / 5) * 5);
  const step = grams >= 100 ? 10 : 5;
  return Math.max(step, Math.round(grams / step) * step);
}

function amountLabel(food: Food, grams: number): string {
  if (COUNTED.has(food.id) && food.portion) {
    const n = Math.round(grams / food.portion.grams);
    if (n === 1) return food.portion.label;
    const unit = food.portion.label.replace(/^1\s+/, '');
    return `${n} ${/[sx]$/.test(unit) ? unit : `${unit}s`}`;
  }
  return `${grams} ${food.unit}`;
}

export interface ScaledItem {
  food: Food;
  grams: number;
  label: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface ScaledMeal {
  meal: Meal;
  title: string;
  items: ScaledItem[];
  kcal: number;
  protein: number;
}

export interface ScaledPlan {
  plan: DayPlan;
  meals: ScaledMeal[];
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Ajuste une journée type aux cibles de calories et de protéines. */
export function scalePlan(plan: DayPlan, kcalTarget: number, proteinTarget: number): ScaledPlan {
  const byId = new Map(FOODS.map((f) => [f.id, f]));
  const sums = { P: { k: 0, p: 0 }, E: { k: 0, p: 0 }, F: { k: 0, p: 0 } };
  for (const meal of plan.meals) {
    for (const item of meal.items) {
      const food = byId.get(item.foodId);
      if (!food) continue;
      const v = portionValues(food, item.grams);
      sums[item.role].k += v.kcal;
      sums[item.role].p += v.protein;
    }
  }

  // Deux équations, deux inconnues : facteur protéines p, facteur énergie e.
  const P = proteinTarget - sums.F.p;
  const K = kcalTarget - sums.F.k;
  const det = sums.P.p * sums.E.k - sums.E.p * sums.P.k;
  let p = 1;
  let e = 1;
  if (Math.abs(det) > 1e-6) {
    p = (P * sums.E.k - sums.E.p * K) / det;
    e = (sums.P.p * K - P * sums.P.k) / det;
  }
  // Bornes de bon sens : une journée type ne doit pas devenir méconnaissable.
  p = clamp(p, 0.5, 2.5);
  e = clamp(e, 0.3, 3);

  const meals: ScaledMeal[] = plan.meals.map((meal) => {
    const items: ScaledItem[] = [];
    for (const item of meal.items) {
      const food = byId.get(item.foodId);
      if (!food) continue;
      const factor = item.role === 'P' ? p : item.role === 'E' ? e : 1;
      // Légumes et fruits gardent leur portion d'origine, déjà ronde.
      const grams = item.role === 'F' ? item.grams : roundGrams(food, item.grams * factor);
      items.push({ food, grams, label: amountLabel(food, grams), ...portionValues(food, grams) });
    }
    return {
      meal: meal.meal,
      title: meal.title,
      items,
      kcal: items.reduce((a, i) => a + i.kcal, 0),
      protein: items.reduce((a, i) => a + i.protein, 0),
    };
  });

  const all = meals.flatMap((m) => m.items);
  return {
    plan,
    meals,
    kcal: all.reduce((a, i) => a + i.kcal, 0),
    protein: all.reduce((a, i) => a + i.protein, 0),
    carbs: all.reduce((a, i) => a + i.carbs, 0),
    fat: all.reduce((a, i) => a + i.fat, 0),
  };
}

/** Lignes de journal prêtes à ajouter pour un repas d'une journée type. */
export function mealEntries(meal: ScaledMeal, date: string): Omit<FoodLogEntry, 'id'>[] {
  return meal.items.map((i) => ({
    date,
    meal: meal.meal,
    name: i.food.name,
    foodId: i.food.id,
    amountLabel: i.label,
    kcal: i.kcal,
    protein: i.protein,
    carbs: i.carbs,
    fat: i.fat,
  }));
}
