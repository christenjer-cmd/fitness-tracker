// Types du volet coach : profil, plan, poids, alimentation et habitudes.

export type Sex = 'homme' | 'femme';

export type ActivityLevel = 'sedentaire' | 'peu-actif' | 'actif' | 'tres-actif';

/** Vitesse de perte visée. Le rapport de recherche situe l'optimum entre 0,5 et 1 % du poids par semaine. */
export type Pace = 'doux' | 'equilibre' | 'rapide';

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  startWeightKg: number;
  targetWeightKg: number;
  activity: ActivityLevel;
  pace: Pace;
  /** Jours d'entraînement prévus, 0 pour lundi jusqu'à 6 pour dimanche. */
  trainingDays: number[];
  /** Raison personnelle, affichée chaque jour en tête de l'accueil. */
  why: string;
  /** Date de début du plan, AAAA-MM-JJ. */
  startDate: string;
  /** Suivi facultatif de la créatine, hors score du jour. */
  creatine?: boolean;
}

export interface WeightEntry {
  date: string;
  kg: number;
}

export interface WaistEntry {
  date: string;
  cm: number;
}

export interface CalorieAdjustment {
  date: string;
  /** Positif pour manger plus, négatif pour manger moins. */
  deltaKcal: number;
  reason: string;
}

export type Meal = 'matin' | 'midi' | 'collation' | 'soir';

export type FoodCategory =
  | 'proteines'
  | 'laitiers'
  | 'feculents'
  | 'legumes'
  | 'fruits'
  | 'gras'
  | 'plats'
  | 'boissons';

/** Valeurs pour 100 g (ou 100 ml pour les boissons). */
export interface Food {
  id: string;
  name: string;
  category: FoodCategory;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  unit: 'g' | 'ml';
  portion?: { label: string; grams: number };
  isCustom?: boolean;
  /** Code-barres du produit, pour le retrouver sans réseau au prochain scan. */
  barcode?: string;
  brand?: string;
}

export interface FoodLogEntry {
  id: string;
  date: string;
  meal: Meal;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  foodId?: string;
  /** Quantité saisie, pour l'affichage : « 150 g » ou « 2 portions ». */
  amountLabel?: string;
}

/** Un repas que l'on mange souvent, réutilisable en un geste. */
export interface MealTemplate {
  id: string;
  name: string;
  items: Omit<FoodLogEntry, 'id' | 'date' | 'meal'>[];
}

/** Habitudes déclarées à la main, les autres piliers se calculent seuls. */
export interface DayHabits {
  sommeil?: boolean;
  sansAlcool?: boolean;
  marche?: boolean;
  creatine?: boolean;
  /** Faim ressentie, de 1 (aucune) à 5 (affamé). */
  faim?: number;
  /** Énergie ressentie, de 1 (épuisé) à 5 (en pleine forme). */
  energie?: number;
}

export type BooleanHabit = 'sommeil' | 'sansAlcool' | 'marche' | 'creatine';

/** Mesures quotidiennes de la montre, importées depuis Garmin. */
export interface DailyMetrics {
  date: string;
  steps?: number;
  sleepMinutes?: number;
  weightKg?: number;
}

/** Une à deux semaines à maintenance pour souffler en cours de sèche. */
export interface DietBreak {
  start: string;
  /** Dernier jour inclus. */
  end: string;
}
