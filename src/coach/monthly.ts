// Bilan mensuel : toutes les 4 semaines depuis le début du plan, on fait le
// point sur tous les indicateurs à la fois. Le rapport insiste : la
// recomposition se juge en croisant poids moyen, tour de taille, force et
// photos, jamais sur un seul chiffre.

import type { WorkoutSession } from '../types';
import type { Profile, WaistEntry, WeightEntry } from '../types/coach';
import { addDays, daysBetween, formatKg, weightTrend } from './plan';
import { localDateOf, SUCCESS_SCORE, type Pillar } from './motivation';
import { compareWindows, type StrengthTrend } from './strength';

export const MONTH_DAYS = 28;

/** Nombre de blocs de 4 semaines entièrement écoulés. */
export function completedMonths(profile: Profile, today: string): number {
  return Math.max(0, Math.floor(daysBetween(profile.startDate, today) / MONTH_DAYS));
}

export function nextMonthlyDate(profile: Profile, today: string): string {
  return addDays(profile.startDate, (completedMonths(profile, today) + 1) * MONTH_DAYS);
}

export interface MonthlyReview {
  month: number;
  from: string;
  to: string;
  /** Variation de la tendance de poids, négative pour une perte. */
  weightChange?: number;
  waistChange?: number;
  sessions: number;
  plannedSessions: number;
  successDays: number;
  proteinDays: number;
  strength?: StrengthTrend;
  highlights: string[];
}

function valueAt<T extends { date: string }>(list: T[], date: string): T | undefined {
  let found: T | undefined;
  for (const item of list) if (item.date <= date) found = item;
  return found;
}

const signed = (n: number, unit: string) =>
  `${n <= 0 ? '−' : '+'}${formatKg(Math.abs(n))} ${unit}`;

export function monthlyReview(input: {
  month: number;
  profile: Profile;
  weights: WeightEntry[];
  waist: WaistEntry[];
  workouts: WorkoutSession[];
  scores: Map<string, { score: number; pillars: Pillar[] }>;
}): MonthlyReview {
  const { month, profile, weights, waist, workouts, scores } = input;
  const from = addDays(profile.startDate, (month - 1) * MONTH_DAYS);
  const to = addDays(from, MONTH_DAYS - 1);

  const trend = weightTrend(weights);
  const startPoint = valueAt(trend, from) ?? trend.find((p) => p.date >= from);
  const endPoint = valueAt(trend, to);
  const weightChange =
    startPoint && endPoint && endPoint.date > startPoint.date ? endPoint.trend - startPoint.trend : undefined;

  const sortedWaist = [...waist].sort((a, b) => (a.date < b.date ? -1 : 1));
  const waistStart = valueAt(sortedWaist, from) ?? sortedWaist.find((w) => w.date >= from);
  const waistEnd = valueAt(sortedWaist, to);
  const waistChange =
    waistStart && waistEnd && waistEnd.date > waistStart.date ? waistEnd.cm - waistStart.cm : undefined;

  const sessions = workouts.filter((w) => {
    if (!w.finishedAt) return false;
    const d = localDateOf(w.startedAt);
    return d >= from && d <= to;
  }).length;

  let successDays = 0;
  let proteinDays = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const s = scores.get(d);
    if (!s) continue;
    if (s.score >= SUCCESS_SCORE) successDays += 1;
    if (s.pillars.find((p) => p.id === 'proteines')?.done) proteinDays += 1;
  }

  const strength = compareWindows(workouts, from, addDays(from, 13), addDays(from, 14), to);

  const highlights: string[] = [];
  if (weightChange !== undefined && weightChange < -0.2) highlights.push(`${signed(weightChange, 'kg')} sur la tendance`);
  if (waistChange !== undefined && waistChange <= -0.5) highlights.push(`${signed(waistChange, 'cm')} de tour de taille`);
  if (strength && strength.changePct >= 2) {
    highlights.push(`+${Math.round(strength.changePct)} % de force sur les exercices de base`);
  }
  if (sessions >= profile.trainingDays.length * 4) highlights.push('toutes les séances prévues faites');

  return {
    month,
    from,
    to,
    weightChange,
    waistChange,
    sessions,
    plannedSessions: profile.trainingDays.length * 4,
    successDays,
    proteinDays,
    strength,
    highlights,
  };
}
