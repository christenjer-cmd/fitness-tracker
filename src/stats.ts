/**
 * Statistiques d'entraînement : records, régularité, évolution.
 *
 * Fonctions pures, sans état : elles prennent les séances et les activités du
 * store et rendent des chiffres prêts à afficher.
 */
import type { Exercise, MuscleGroup, RunSession, SetEntry, WorkoutSession } from './types';
import { addDays, daysBetween, weekdayIndex } from './coach/plan';
import { startOfWeek, toLocalISODate } from './utils';

export type Period = '30j' | '90j' | '365j' | 'tout';

export const PERIODS: { id: Period; label: string; days: number | null }[] = [
  { id: '30j', label: '30 jours', days: 30 },
  { id: '90j', label: '3 mois', days: 91 },
  { id: '365j', label: '1 an', days: 365 },
  { id: 'tout', label: 'Tout', days: null },
];

export interface Window {
  from: string;
  to: string;
}

/** Fenêtre de la période, et la fenêtre de même durée juste avant, pour comparer. */
export function windows(period: Period, today: string, firstDate: string | null): { current: Window; previous: Window | null } {
  const days = PERIODS.find((p) => p.id === period)?.days ?? null;
  if (days === null) {
    return { current: { from: firstDate ?? today, to: today }, previous: null };
  }
  const from = addDays(today, -(days - 1));
  return {
    current: { from, to: today },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

const inWindow = (date: string, w: Window) => date >= w.from && date <= w.to;

/** Séances terminées, de la plus ancienne à la plus récente. */
export function finishedWorkouts(workouts: WorkoutSession[]): WorkoutSession[] {
  return workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => (a.date === b.date ? (a.startedAt < b.startedAt ? -1 : 1) : a.date < b.date ? -1 : 1));
}

/** Les séries réellement faites : au moins une répétition. */
function doneSets(sets: SetEntry[]): SetEntry[] {
  return sets.filter((s) => s.reps > 0);
}

/** Mouvements que la montre ou le carnet n'ont pas su nommer : pas de record possible. */
const UNNAMED = /non (identifié|noté)/i;

function workoutMinutes(w: WorkoutSession): number {
  if (!w.finishedAt) return 0;
  const minutes = (new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60000;
  // Une séance oubliée ouverte toute la nuit ne doit pas fausser les totaux.
  return minutes > 0 && minutes < 240 ? minutes : 60;
}

/* ---------- résumé de la période ---------- */

export interface Summary {
  workouts: number;
  sets: number;
  /** Charge totale soulevée (kg × répétitions). */
  volumeKg: number;
  runs: number;
  runKm: number;
  cardio: number;
  cardioKm: number;
  minutes: number;
  activeDays: number;
}

export function summarize(workouts: WorkoutSession[], runs: RunSession[], w: Window): Summary {
  const days = new Set<string>();
  const s: Summary = { workouts: 0, sets: 0, volumeKg: 0, runs: 0, runKm: 0, cardio: 0, cardioKm: 0, minutes: 0, activeDays: 0 };
  for (const workout of workouts) {
    if (!workout.finishedAt || !inWindow(workout.date, w)) continue;
    s.workouts += 1;
    s.minutes += workoutMinutes(workout);
    days.add(workout.date);
    for (const e of workout.exercises) {
      const sets = doneSets(e.sets);
      s.sets += sets.length;
      s.volumeKg += sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0);
    }
  }
  for (const run of runs) {
    if (!inWindow(run.date, w)) continue;
    days.add(run.date);
    s.minutes += run.durationMin;
    if (run.sport === 'course') {
      s.runs += 1;
      s.runKm += run.distanceKm;
    } else {
      s.cardio += 1;
      s.cardioKm += run.distanceKm;
    }
  }
  s.activeDays = days.size;
  return s;
}

/** Variation en pourcentage, ou null quand la période précédente est vide. */
export function change(current: number, previous: number | undefined): number | null {
  if (previous === undefined || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/* ---------- records de musculation ---------- */

/** Force maximale estimée (Epley), fiable jusqu'à 12 répétitions. */
export function epley(weightKg: number, reps: number): number {
  return weightKg * (1 + reps / 30);
}

export type StrengthPrKind = 'charge' | 'force' | 'reps';

export interface StrengthPr {
  date: string;
  exerciseId: string;
  kind: StrengthPrKind;
  /** kg pour charge et force, répétitions pour reps. */
  value: number;
  previous: number;
  /** Répétitions faites à la charge record. */
  reps?: number;
}

export interface ExerciseBest {
  exerciseId: string;
  sessions: number;
  firstDate: string;
  lastDate: string;
  maxWeight: number;
  maxWeightReps: number;
  maxWeightDate: string;
  bestEstimate: number;
  bestEstimateDate: string;
  /** Force estimée lors de la première séance, pour mesurer le chemin parcouru. */
  firstEstimate: number;
  /** Exercice au poids du corps : le record se compte en répétitions. */
  bodyweight: boolean;
  maxReps: number;
  maxRepsDate: string;
}

export function strengthRecords(
  workouts: WorkoutSession[],
  exercisesById: Record<string, Exercise | undefined>
): { prs: StrengthPr[]; bests: ExerciseBest[] } {
  const bests = new Map<string, ExerciseBest>();
  const prs: StrengthPr[] = [];

  for (const workout of finishedWorkouts(workouts)) {
    for (const e of workout.exercises) {
      const name = exercisesById[e.exerciseId]?.name ?? '';
      if (UNNAMED.test(name)) continue;
      const sets = doneSets(e.sets);
      if (sets.length === 0) continue;

      const top = sets.reduce((best, s) => (s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.reps > best.reps) ? s : best));
      const estimate = Math.max(0, ...sets.filter((s) => s.weightKg > 0 && s.reps <= 12).map((s) => epley(s.weightKg, s.reps)));
      const maxReps = Math.max(...sets.map((s) => s.reps));
      const bodyweight = top.weightKg <= 0;

      const known = bests.get(e.exerciseId);
      if (!known) {
        bests.set(e.exerciseId, {
          exerciseId: e.exerciseId,
          sessions: 1,
          firstDate: workout.date,
          lastDate: workout.date,
          maxWeight: top.weightKg,
          maxWeightReps: top.reps,
          maxWeightDate: workout.date,
          bestEstimate: estimate,
          bestEstimateDate: workout.date,
          firstEstimate: estimate,
          bodyweight,
          maxReps,
          maxRepsDate: workout.date,
        });
        continue;
      }

      known.sessions += 1;
      known.lastDate = workout.date;
      known.bodyweight = known.bodyweight && bodyweight;
      // Un seul record par exercice et par séance : la charge prime, elle se lit le mieux.
      if (top.weightKg > known.maxWeight + 0.01 && top.weightKg > 0) {
        prs.push({ date: workout.date, exerciseId: e.exerciseId, kind: 'charge', value: top.weightKg, previous: known.maxWeight, reps: top.reps });
      } else if (estimate > known.bestEstimate + 0.5 && known.bestEstimate > 0) {
        prs.push({ date: workout.date, exerciseId: e.exerciseId, kind: 'force', value: estimate, previous: known.bestEstimate });
      } else if (bodyweight && known.bodyweight && maxReps > known.maxReps) {
        prs.push({ date: workout.date, exerciseId: e.exerciseId, kind: 'reps', value: maxReps, previous: known.maxReps });
      }

      if (top.weightKg > known.maxWeight || (top.weightKg === known.maxWeight && top.reps > known.maxWeightReps)) {
        known.maxWeight = top.weightKg;
        known.maxWeightReps = top.reps;
        known.maxWeightDate = workout.date;
      }
      if (estimate > known.bestEstimate) {
        known.bestEstimate = estimate;
        known.bestEstimateDate = workout.date;
      }
      if (known.firstEstimate <= 0 && estimate > 0) known.firstEstimate = estimate;
      if (maxReps > known.maxReps) {
        known.maxReps = maxReps;
        known.maxRepsDate = workout.date;
      }
    }
  }

  return {
    prs: prs.reverse(),
    bests: [...bests.values()].sort((a, b) => b.sessions - a.sessions || (a.lastDate < b.lastDate ? 1 : -1)),
  };
}

/* ---------- records de course ---------- */

export type RunRecordKey = '1k' | '5k' | '10k' | 'semi' | 'longest' | 'pace' | 'walk';

export interface RunRecord {
  key: RunRecordKey;
  label: string;
  date: string;
  /** Secondes pour les distances, km pour la plus longue, min/km pour l'allure. */
  value: number;
  /** Déduit de l'allure moyenne d'une sortie, faute de chrono par la montre. */
  estimated: boolean;
}

const DISTANCES: { key: '1k' | '5k' | '10k' | 'semi'; label: string; km: number }[] = [
  { key: '1k', label: '1 km', km: 1 },
  { key: '5k', label: '5 km', km: 5 },
  { key: '10k', label: '10 km', km: 10 },
  { key: 'semi', label: 'Semi-marathon', km: 21.0975 },
];

const WALK = /march|walk|rando|hik|promenade/i;

/** Temps sur une distance : le chrono de la montre, sinon l'allure d'une sortie de cette longueur. */
function distanceTime(run: RunSession, km: number, key: '1k' | '5k' | '10k' | 'semi'): { seconds: number; estimated: boolean } | null {
  const measured = run.bestEfforts?.[key];
  if (measured) return { seconds: measured, estimated: false };
  // Seulement les sorties à peine plus longues : l'allure moyenne d'un 15 km
  // dirait peu du meilleur 5 km.
  if (key === '1k' || run.distanceKm < km * 0.99 || run.distanceKm > km * 1.15) return null;
  return { seconds: (run.durationMin * 60 * km) / run.distanceKm, estimated: true };
}

export interface RunPr {
  date: string;
  key: RunRecordKey;
  label: string;
  value: number;
  previous: number;
}

export function runRecords(runs: RunSession[]): { records: RunRecord[]; prs: RunPr[] } {
  const sorted = [...runs].sort((a, b) => (a.date < b.date ? -1 : 1));
  const best = new Map<RunRecordKey, RunRecord>();
  const prs: RunPr[] = [];

  const consider = (record: RunRecord, better: (a: number, b: number) => boolean) => {
    const known = best.get(record.key);
    if (!known) {
      best.set(record.key, record);
      return;
    }
    if (better(record.value, known.value)) {
      prs.push({ date: record.date, key: record.key, label: record.label, value: record.value, previous: known.value });
      best.set(record.key, record);
    }
  };
  const faster = (a: number, b: number) => a < b - 0.5;

  for (const run of sorted) {
    if (run.sport === 'cardio') {
      if (run.distanceKm > 0 && WALK.test(run.notes ?? '')) {
        consider({ key: 'walk', label: 'Plus longue marche', date: run.date, value: run.distanceKm, estimated: false }, (a, b) => a > b + 0.05);
      }
      continue;
    }
    if (run.distanceKm <= 0) continue;
    consider({ key: 'longest', label: 'Plus longue course', date: run.date, value: run.distanceKm, estimated: false }, (a, b) => a > b + 0.05);
    if (run.distanceKm >= 3) {
      consider(
        { key: 'pace', label: 'Meilleure allure (3 km et plus)', date: run.date, value: run.durationMin / run.distanceKm, estimated: false },
        (a, b) => a < b - 0.01
      );
    }
    for (const d of DISTANCES) {
      const time = distanceTime(run, d.km, d.key);
      if (time) consider({ key: d.key, label: d.label, date: run.date, value: time.seconds, estimated: time.estimated }, faster);
    }
  }

  const order: RunRecordKey[] = ['1k', '5k', '10k', 'semi', 'pace', 'longest', 'walk'];
  return {
    records: order.map((k) => best.get(k)).filter((r): r is RunRecord => !!r),
    prs: prs.reverse(),
  };
}

/* ---------- régularité ---------- */

export interface DayActivity {
  date: string;
  count: number;
  minutes: number;
}

export function activityByDay(workouts: WorkoutSession[], runs: RunSession[]): Map<string, DayActivity> {
  const days = new Map<string, DayActivity>();
  const add = (date: string, minutes: number) => {
    const day = days.get(date) ?? { date, count: 0, minutes: 0 };
    day.count += 1;
    day.minutes += minutes;
    days.set(date, day);
  };
  for (const w of workouts) if (w.finishedAt) add(w.date, workoutMinutes(w));
  for (const r of runs) add(r.date, r.durationMin);
  return days;
}

/** Nombre d'activités par jour de la semaine (lundi en premier). */
export function weekdayCounts(days: Map<string, DayActivity>, w: Window): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const day of days.values()) {
    if (inWindow(day.date, w)) counts[weekdayIndex(day.date)] += day.count;
  }
  return counts;
}

/** Grille du calendrier : semaines complètes (lundi à dimanche) jusqu'à aujourd'hui. */
export function calendarWeeks(days: Map<string, DayActivity>, today: string, weeks: number): (DayActivity & { future: boolean })[][] {
  const monday = toLocalISODate(startOfWeek(new Date(`${today}T12:00:00`)));
  const grid: (DayActivity & { future: boolean })[][] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(monday, -7 * i);
    const column = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      const day = days.get(date);
      column.push({ date, count: day?.count ?? 0, minutes: day?.minutes ?? 0, future: date > today });
    }
    grid.push(column);
  }
  return grid;
}

/** Semaines d'affilée avec au moins une activité : en cours et meilleure série. */
export function weeklyStreaks(days: Map<string, DayActivity>, today: string): { current: number; best: number } {
  const activeWeeks = new Set<string>();
  for (const day of days.values()) {
    activeWeeks.add(toLocalISODate(startOfWeek(new Date(`${day.date}T12:00:00`))));
  }
  if (activeWeeks.size === 0) return { current: 0, best: 0 };
  const sorted = [...activeWeeks].sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    run = daysBetween(sorted[i - 1], sorted[i]) === 7 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  // La semaine en cours compte si elle est déjà active, sinon la série court
  // encore depuis la semaine dernière.
  const thisWeek = toLocalISODate(startOfWeek(new Date(`${today}T12:00:00`)));
  let cursor = activeWeeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let current = 0;
  while (activeWeeks.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -7);
  }
  return { current, best };
}

/* ---------- évolution ---------- */

export interface MonthTotal {
  month: string; // AAAA-MM
  workouts: number;
  runKm: number;
}

export function monthlyTotals(workouts: WorkoutSession[], runs: RunSession[], today: string, months: number): MonthTotal[] {
  const list: MonthTotal[] = [];
  const [y, m] = today.split('-').map(Number);
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date(y, m - 1 - i, 1);
    list.push({ month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, workouts: 0, runKm: 0 });
  }
  const byMonth = new Map(list.map((entry) => [entry.month, entry]));
  for (const w of workouts) {
    const entry = w.finishedAt ? byMonth.get(w.date.slice(0, 7)) : undefined;
    if (entry) entry.workouts += 1;
  }
  for (const r of runs) {
    const entry = r.sport === 'course' ? byMonth.get(r.date.slice(0, 7)) : undefined;
    if (entry) entry.runKm += r.distanceKm;
  }
  return list;
}

/** Séries par groupe musculaire principal, sur la période. */
export function setsByMuscle(
  workouts: WorkoutSession[],
  exercisesById: Record<string, Exercise | undefined>,
  w: Window
): { group: MuscleGroup; sets: number }[] {
  const counts = new Map<MuscleGroup, number>();
  for (const workout of workouts) {
    if (!workout.finishedAt || !inWindow(workout.date, w)) continue;
    for (const e of workout.exercises) {
      const exercise = exercisesById[e.exerciseId];
      const group = exercise?.muscleGroups[0];
      if (!group || UNNAMED.test(exercise.name)) continue;
      counts.set(group, (counts.get(group) ?? 0) + doneSets(e.sets).length);
    }
  }
  return [...counts.entries()]
    .filter(([, sets]) => sets > 0)
    .map(([group, sets]) => ({ group, sets }))
    .sort((a, b) => b.sets - a.sets);
}

/* ---------- formats ---------- */

export function formatSeconds(total: number): string {
  const s = Math.round(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h} h ` : ''}${mm} min ${String(sec).padStart(2, '0')}`;
}

export function formatPace(minPerKm: number): string {
  const total = Math.round(minPerKm * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} /km`;
}

export function formatVolume(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toLocaleString('fr-CH', { maximumFractionDigits: 1 })} t`;
  return `${Math.round(kg).toLocaleString('fr-CH')} kg`;
}
