// Piliers du jour, séries de jours réussis, jalons et message du coach.
// L'auto-suivi est l'un des leviers comportementaux les mieux établis : on
// rend visible ce qui compte vraiment, et rien d'autre.

import type { RunSession, WorkoutSession } from '../types';
import type {
  BooleanHabit,
  DailyMetrics,
  DayHabits,
  FoodLogEntry,
  Profile,
  WaistEntry,
  WeightEntry,
} from '../types/coach';
import { addDays, daysBetween, weekdayIndex, weightTrend, type Targets } from './plan';
import { startOfWeek, toLocalISODate } from '../utils';

export function localDateOf(dateTime: string): string {
  return toLocalISODate(new Date(dateTime));
}

/** Jours avec une séance de musculation terminée, et jours avec une activité quelconque. */
export function activityDates(workouts: WorkoutSession[], runs: RunSession[]) {
  const training = new Set<string>();
  for (const w of workouts) if (w.finishedAt) training.add(localDateOf(w.startedAt));
  const moved = new Set<string>(training);
  for (const r of runs) moved.add(r.date);
  return { training, moved };
}

export interface DayTotals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  count: number;
}

export function emptyTotals(): DayTotals {
  return { kcal: 0, protein: 0, carbs: 0, fat: 0, count: 0 };
}

export function totalsByDate(foodLog: FoodLogEntry[]): Map<string, DayTotals> {
  const map = new Map<string, DayTotals>();
  for (const f of foodLog) {
    const t = map.get(f.date) ?? emptyTotals();
    t.kcal += f.kcal;
    t.protein += f.protein;
    t.carbs += f.carbs;
    t.fat += f.fat;
    t.count += 1;
    map.set(f.date, t);
  }
  return map;
}

export type PillarId = 'proteines' | 'calories' | 'mouvement' | 'sommeil' | 'alcool';

export interface Pillar {
  id: PillarId;
  label: string;
  detail: string;
  done: boolean;
  /** Habitude cochable à la main ; absente quand le pilier se calcule seul. */
  habitKey?: BooleanHabit;
  /** La montre a validé le pilier toute seule. */
  fromWatch?: boolean;
}

/** Seuils retenus par le rapport : 8 000 pas et 7 heures de sommeil. */
export const STEPS_GOAL = 8000;
export const SLEEP_GOAL_MIN = 420;

export function formatSleep(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

export interface DayContext {
  date: string;
  totals?: DayTotals;
  habits?: DayHabits;
  trained: boolean;
  moved: boolean;
  plannedTraining: boolean;
  targets: Targets;
  metrics?: DailyMetrics;
}

const fmt = (n: number) => Math.round(n).toLocaleString('fr-CH');

export function pillarsFor(ctx: DayContext): Pillar[] {
  const { totals, habits, targets } = ctx;
  const kcal = totals?.kcal ?? 0;
  const protein = totals?.protein ?? 0;
  const logged = (totals?.count ?? 0) > 0;

  const caloriesDone = logged && kcal >= targets.kcal * 0.8 && kcal <= targets.kcal + 100;
  let caloriesDetail = 'Rien noté pour l’instant';
  if (logged) {
    caloriesDetail = `${fmt(kcal)} / ${fmt(targets.kcal)} kcal`;
    if (kcal > targets.kcal + 100) caloriesDetail += ` · ${fmt(kcal - targets.kcal)} de trop`;
  }

  const steps = ctx.metrics?.steps;
  const sleep = ctx.metrics?.sleepMinutes;
  const stepsDone = steps !== undefined && steps >= STEPS_GOAL;
  const sleepDone = sleep !== undefined && sleep >= SLEEP_GOAL_MIN;

  let movementDetail = 'Jour de repos : 30 min de marche ou 8 000 pas';
  if (ctx.trained) movementDetail = 'Séance de musculation faite';
  else if (ctx.moved) movementDetail = 'Activité enregistrée';
  else if (ctx.plannedTraining) movementDetail = 'Jour de séance prévu';
  if (steps !== undefined) {
    const stepsText = `${fmt(steps)} pas`;
    movementDetail =
      ctx.trained || ctx.moved
        ? `${movementDetail} · ${stepsText}`
        : stepsDone
          ? `${stepsText}, objectif atteint`
          : `${stepsText} sur ${fmt(STEPS_GOAL)}`;
  }
  const movementAuto = ctx.trained || ctx.moved || stepsDone;

  const sleepDetail =
    sleep !== undefined ? `${formatSleep(sleep)} cette nuit (montre)` : '7 heures ou plus';

  return [
    {
      id: 'proteines',
      label: 'Protéines',
      detail: `${fmt(protein)} / ${fmt(targets.protein)} g`,
      done: protein >= targets.protein * 0.9,
    },
    { id: 'calories', label: 'Calories', detail: caloriesDetail, done: caloriesDone },
    {
      id: 'mouvement',
      label: 'Bouger',
      detail: movementDetail,
      done: movementAuto || !!habits?.marche,
      habitKey: movementAuto ? undefined : 'marche',
      fromWatch: stepsDone && !ctx.trained && !ctx.moved,
    },
    {
      id: 'sommeil',
      label: 'Sommeil',
      detail: sleepDetail,
      // La montre se trompe parfois : on peut toujours cocher à la main.
      done: sleepDone || !!habits?.sommeil,
      habitKey: sleepDone ? undefined : 'sommeil',
      fromWatch: sleepDone,
    },
    {
      id: 'alcool',
      label: 'Sans alcool',
      detail: 'Aucun verre aujourd’hui',
      done: !!habits?.sansAlcool,
      habitKey: 'sansAlcool',
    },
  ];
}

/** Un jour est réussi à partir de 4 piliers sur 5 : viser la perfection fait abandonner. */
export const SUCCESS_SCORE = 4;

export interface MotivationInput {
  profile: Profile;
  targets: Targets;
  today: string;
  foodLog: FoodLogEntry[];
  habits: Record<string, DayHabits>;
  workouts: WorkoutSession[];
  runs: RunSession[];
  daily?: Record<string, DailyMetrics>;
}

/** Score de chaque jour depuis le début du plan. */
export function dailyScores(input: MotivationInput): Map<string, { score: number; pillars: Pillar[] }> {
  const { profile, targets, today, foodLog, habits, workouts, runs, daily = {} } = input;
  const totals = totalsByDate(foodLog);
  const { training, moved } = activityDates(workouts, runs);
  const scores = new Map<string, { score: number; pillars: Pillar[] }>();
  const start = profile.startDate < today ? profile.startDate : today;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const pillars = pillarsFor({
      date: d,
      totals: totals.get(d),
      habits: habits[d],
      trained: training.has(d),
      moved: moved.has(d),
      plannedTraining: profile.trainingDays.includes(weekdayIndex(d)),
      targets,
      metrics: daily[d],
    });
    scores.set(d, { score: pillars.filter((p) => p.done).length, pillars });
  }
  return scores;
}

export function streaks(scores: Map<string, { score: number }>, today: string) {
  let current = 0;
  // Aujourd'hui n'est pas fini : il compte s'il est déjà réussi, sinon la série
  // court jusqu'à hier sans être cassée.
  let d = (scores.get(today)?.score ?? 0) >= SUCCESS_SCORE ? today : addDays(today, -1);
  while ((scores.get(d)?.score ?? 0) >= SUCCESS_SCORE) {
    current += 1;
    d = addDays(d, -1);
  }
  let best = 0;
  let run = 0;
  for (const [, v] of [...scores.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    run = v.score >= SUCCESS_SCORE ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

/** Séances de musculation terminées depuis le lundi de la semaine en cours. */
export function sessionsThisWeek(workouts: WorkoutSession[], today: string): number {
  const monday = toLocalISODate(startOfWeek(new Date(`${today}T12:00:00`)));
  return workouts.filter((w) => w.finishedAt && localDateOf(w.startedAt) >= monday).length;
}

/* ---------- jalons ---------- */

export interface Badge {
  id: string;
  label: string;
  detail: string;
  earned: boolean;
  /** Avancement entre 0 et 1. */
  progress: number;
}

export function computeBadges(input: {
  profile: Profile;
  workouts: WorkoutSession[];
  weights: WeightEntry[];
  waist: WaistEntry[];
  scores: Map<string, { score: number; pillars: Pillar[] }>;
  bestStreak: number;
}): Badge[] {
  const { profile, workouts, weights, waist, scores, bestStreak } = input;
  const since = workouts.filter((w) => w.finishedAt && localDateOf(w.startedAt) >= profile.startDate);
  const sessions = since.length;

  const perWeek = new Map<string, number>();
  for (const w of since) {
    const monday = toLocalISODate(startOfWeek(new Date(w.startedAt)));
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + 1);
  }
  const bestWeek = Math.max(0, ...perWeek.values());
  const planned = Math.max(1, profile.trainingDays.length);

  let proteinDays = 0;
  for (const v of scores.values()) if (v.pillars.find((p) => p.id === 'proteines')?.done) proteinDays += 1;

  const trend = weightTrend(weights);
  const currentKg = trend.length ? trend[trend.length - 1].trend : profile.startWeightKg;
  const lost = Math.max(0, profile.startWeightKg - currentKg);
  const goal = Math.max(0, profile.startWeightKg - profile.targetWeightKg);

  const firstWaist = waist[0]?.cm;
  const lastWaist = waist[waist.length - 1]?.cm;
  const waistDrop = firstWaist && lastWaist ? Math.max(0, firstWaist - lastWaist) : 0;

  const ratio = (value: number, target: number) => Math.min(1, target > 0 ? value / target : 0);
  const badge = (id: string, label: string, detail: string, value: number, target: number): Badge => ({
    id,
    label,
    detail,
    earned: value >= target,
    progress: ratio(value, target),
  });

  const list: Badge[] = [
    badge('premiere', 'Le retour', 'Première séance du plan', sessions, 1),
    badge('semaine', 'Semaine complète', `${planned} séances dans la même semaine`, bestWeek, planned),
    badge('proteines', 'Bâtisseur', 'Protéines atteintes 7 jours', proteinDays, 7),
    badge('serie', 'Inarrêtable', '7 jours réussis d’affilée', bestStreak, 7),
    badge('pesees', 'Lucide', '30 pesées enregistrées', weights.length, 30),
    badge('seances-10', 'Régulier', '10 séances depuis le début', sessions, 10),
    badge('kg-2', 'Premier cran', '2 kg perdus (tendance)', lost, 2),
    badge('taille-3', 'Ceinture', '3 cm de tour de taille en moins', waistDrop, 3),
    badge('seances-25', 'Habitué', '25 séances depuis le début', sessions, 25),
  ];
  if (goal >= 5) list.push(badge('kg-5', 'Cap des 5', '5 kg perdus (tendance)', lost, 5));
  if (goal >= 10) list.push(badge('kg-10', 'Transformation', '10 kg perdus (tendance)', lost, 10));
  list.push(badge('seances-50', 'Athlète', '50 séances depuis le début', sessions, 50));
  if (goal > 0) list.push(badge('objectif', 'Objectif', 'Poids visé atteint', lost, goal));
  return list;
}

/* ---------- message du coach ---------- */

export function coachMessage(input: {
  today: string;
  trainedToday: boolean;
  plannedToday: boolean;
  lastTraining?: string;
  week: number;
}): string {
  const { today, trainedToday, plannedToday, lastTraining, week } = input;
  if (trainedToday) return 'Séance faite. Les protéines et le sommeil font le reste du travail.';
  const gap = lastTraining ? daysBetween(lastTraining, today) : Infinity;
  if (gap >= 5 && week <= 2) {
    return 'Une pause de quelques semaines, c’est court à l’échelle d’une vie : la force revient vite. Une séance aujourd’hui relance la machine.';
  }
  if (gap >= 5 && Number.isFinite(gap)) {
    return `${gap} jours sans séance. Pas besoin de rattraper : reprends simplement là où tu en étais.`;
  }
  if (plannedToday) {
    return 'Jour de séance. Une séance moyenne faite vaut mieux qu’une séance parfaite remise à demain.';
  }
  return 'Jour de repos : marche, mange tes protéines, dors. C’est pendant le repos que le muscle se construit.';
}
