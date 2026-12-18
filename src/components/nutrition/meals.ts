import type { Meal } from '../../types/coach';

export const MEAL_LABELS: Record<Meal, string> = {
  matin: 'Petit-déjeuner',
  midi: 'Déjeuner',
  collation: 'Collation',
  soir: 'Dîner',
};

export const MEAL_ORDER: Meal[] = ['matin', 'midi', 'collation', 'soir'];

/** Le repas le plus probable à cette heure-ci. */
export function mealForNow(date = new Date()): Meal {
  const h = date.getHours();
  if (h < 10) return 'matin';
  if (h < 14) return 'midi';
  if (h < 18) return 'collation';
  return 'soir';
}
