import type { Food } from '../types/coach';

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Valeurs nutritionnelles d'une quantité donnée, à partir des valeurs pour 100 g. */
export function portionValues(food: Food, grams: number) {
  const f = grams / 100;
  return {
    kcal: Math.round(food.kcal * f),
    protein: round1(food.protein * f),
    carbs: round1(food.carbs * f),
    fat: round1(food.fat * f),
  };
}
