import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CalorieAdjustment,
  DayHabits,
  Food,
  FoodLogEntry,
  MealTemplate,
  Profile,
  WaistEntry,
  WeightEntry,
} from '../types/coach';
import { FOODS } from '../data/foods';

function uid() {
  return crypto.randomUUID();
}

/** Une seule mesure par jour : une nouvelle saisie remplace celle du jour. */
function upsertByDate<T extends { date: string }>(list: T[], entry: T): T[] {
  return [...list.filter((e) => e.date !== entry.date), entry].sort((a, b) =>
    a.date < b.date ? -1 : 1
  );
}

export interface CoachData {
  profile?: Profile;
  weights: WeightEntry[];
  waist: WaistEntry[];
  adjustments: CalorieAdjustment[];
  foodLog: FoodLogEntry[];
  customFoods: Food[];
  mealTemplates: MealTemplate[];
  habits: Record<string, DayHabits>;
}

interface CoachState extends CoachData {
  saveProfile: (profile: Profile) => void;
  resetPlan: () => void;

  logWeight: (date: string, kg: number) => void;
  deleteWeight: (date: string) => void;
  logWaist: (date: string, cm: number) => void;
  deleteWaist: (date: string) => void;
  addAdjustment: (adjustment: CalorieAdjustment) => void;
  clearAdjustments: () => void;

  addFood: (entry: Omit<FoodLogEntry, 'id'>) => void;
  addFoods: (entries: Omit<FoodLogEntry, 'id'>[]) => void;
  removeFood: (id: string) => void;
  addCustomFood: (food: Omit<Food, 'id' | 'isCustom'>) => Food;
  deleteCustomFood: (id: string) => void;
  allFoods: () => Food[];
  saveMealTemplate: (name: string, items: FoodLogEntry[]) => void;
  deleteMealTemplate: (id: string) => void;

  setHabit: (date: string, key: keyof DayHabits, value: boolean) => void;
}

export const COACH_DATA_KEYS: (keyof CoachData)[] = [
  'profile',
  'weights',
  'waist',
  'adjustments',
  'foodLog',
  'customFoods',
  'mealTemplates',
  'habits',
];

export const useCoachStore = create<CoachState>()(
  persist(
    (set, get) => ({
      profile: undefined,
      weights: [],
      waist: [],
      adjustments: [],
      foodLog: [],
      customFoods: [],
      mealTemplates: [],
      habits: {},

      saveProfile: (profile) => {
        const isNew = !get().profile;
        set((state) => ({
          profile,
          // La pesée de départ alimente la courbe dès le premier jour.
          weights: isNew
            ? upsertByDate(state.weights, { date: profile.startDate, kg: profile.startWeightKg })
            : state.weights,
        }));
      },
      // Repartir d'un nouveau plan garde le journal alimentaire et les pesées.
      resetPlan: () => set({ profile: undefined, adjustments: [] }),

      logWeight: (date, kg) => set((state) => ({ weights: upsertByDate(state.weights, { date, kg }) })),
      deleteWeight: (date) => set((state) => ({ weights: state.weights.filter((w) => w.date !== date) })),
      logWaist: (date, cm) => set((state) => ({ waist: upsertByDate(state.waist, { date, cm }) })),
      deleteWaist: (date) => set((state) => ({ waist: state.waist.filter((w) => w.date !== date) })),
      addAdjustment: (adjustment) =>
        set((state) => ({ adjustments: [...state.adjustments, adjustment] })),
      clearAdjustments: () => set({ adjustments: [] }),

      addFood: (entry) => set((state) => ({ foodLog: [...state.foodLog, { ...entry, id: uid() }] })),
      addFoods: (entries) =>
        set((state) => ({ foodLog: [...state.foodLog, ...entries.map((e) => ({ ...e, id: uid() }))] })),
      removeFood: (id) => set((state) => ({ foodLog: state.foodLog.filter((f) => f.id !== id) })),
      addCustomFood: (food) => {
        const created: Food = { ...food, id: uid(), isCustom: true };
        set((state) => ({ customFoods: [...state.customFoods, created] }));
        return created;
      },
      deleteCustomFood: (id) =>
        set((state) => ({ customFoods: state.customFoods.filter((f) => f.id !== id) })),
      allFoods: () => [...get().customFoods, ...FOODS],
      saveMealTemplate: (name, items) => {
        const template: MealTemplate = {
          id: uid(),
          name: name.trim() || 'Mon repas',
          items: items.map(({ name, kcal, protein, carbs, fat, foodId, amountLabel }) => ({
            name,
            kcal,
            protein,
            carbs,
            fat,
            foodId,
            amountLabel,
          })),
        };
        set((state) => ({ mealTemplates: [template, ...state.mealTemplates] }));
      },
      deleteMealTemplate: (id) =>
        set((state) => ({ mealTemplates: state.mealTemplates.filter((m) => m.id !== id) })),

      setHabit: (date, key, value) =>
        set((state) => ({
          habits: { ...state.habits, [date]: { ...state.habits[date], [key]: value } },
        })),
    }),
    { name: 'fitness-coach-storage', version: 1 }
  )
);
