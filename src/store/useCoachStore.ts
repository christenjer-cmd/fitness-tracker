import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CalorieAdjustment,
  DailyMetrics,
  DayHabits,
  DietBreak,
  Food,
  FoodLogEntry,
  MealTemplate,
  Profile,
  WaistEntry,
  WeightEntry,
} from '../types/coach';
import { FOODS } from '../data/foods';
import { toLocalISODate } from '../utils';
import { storageName } from '../variant';

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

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
  /** Pas, sommeil et poids de la montre, par date. */
  daily: Record<string, DailyMetrics>;
  dietBreaks: DietBreak[];
}

interface CoachState extends CoachData {
  /** Date de la dernière sauvegarde exportée, AAAA-MM-JJ. */
  lastBackupAt?: string;
  /** Rappel de sauvegarde masqué jusqu'à cette date incluse. */
  backupSnoozedUntil?: string;
  /** Dernier bilan mensuel refermé sur l'accueil (1 pour le premier mois). */
  monthlySeen: number;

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

  setHabit: <K extends keyof DayHabits>(date: string, key: K, value: DayHabits[K]) => void;

  /** Fusionne les mesures de la montre ; renvoie le nombre de pesées ajoutées. */
  ingestDaily: (rows: DailyMetrics[]) => { days: number; weights: number };
  startDietBreak: (start: string, weeks: number) => void;
  endDietBreak: (today: string) => void;

  markBackup: (date: string) => void;
  snoozeBackup: (until: string) => void;
  setMonthlySeen: (month: number) => void;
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
  'daily',
  'dietBreaks',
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
      daily: {},
      dietBreaks: [],
      lastBackupAt: undefined,
      backupSnoozedUntil: undefined,
      monthlySeen: 0,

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

      ingestDaily: (rows) => {
        const state = get();
        const daily = { ...state.daily };
        let days = 0;
        let weights = state.weights;
        let added = 0;
        const known = new Set(state.weights.map((w) => w.date));
        for (const row of rows) {
          const before = daily[row.date];
          const merged = { ...before, ...row };
          if (JSON.stringify(before) !== JSON.stringify(merged)) days += 1;
          daily[row.date] = merged;
          // Une pesée saisie à la main reste prioritaire sur celle de la balance.
          if (row.weightKg !== undefined && !known.has(row.date)) {
            weights = upsertByDate(weights, { date: row.date, kg: row.weightKg });
            known.add(row.date);
            added += 1;
          }
        }
        if (days > 0 || added > 0) set({ daily, weights });
        return { days, weights: added };
      },
      startDietBreak: (start, weeks) => {
        const endIso = shiftDate(start, weeks * 7 - 1);
        set((state) => ({
          dietBreaks: [...state.dietBreaks.filter((b) => b.end < start), { start, end: endIso }],
        }));
      },
      // Terminer la pause aujourd'hui : elle s'arrête hier, la sèche reprend ce jour.
      endDietBreak: (today) =>
        set((state) => ({
          dietBreaks: state.dietBreaks
            .map((b) => {
              if (!(b.start <= today && b.end >= today)) return b;
              return { ...b, end: shiftDate(today, -1) };
            })
            .filter((b) => b.end >= b.start),
        })),

      markBackup: (date) => set({ lastBackupAt: date, backupSnoozedUntil: undefined }),
      snoozeBackup: (until) => set({ backupSnoozedUntil: until }),
      setMonthlySeen: (month) => set({ monthlySeen: month }),
    }),
    { name: storageName('fitness-coach-storage'), version: 1 }
  )
);
