// Progression de charge et suivi de la force.
//
// Double progression : on monte d'abord les répétitions dans la fourchette,
// puis la charge quand le haut est atteint sur toutes les séries. C'est la
// règle de la phase « Recomposition » du plan, rendue automatique.
//
// La force sert aussi de signal d'alarme : en déficit, une force qui baisse
// deux semaines de suite indique que le muscle manque de carburant ou de
// récupération (rapport, section entraînement et bilan hebdomadaire).

import type { Equipment, SetEntry, WorkoutSession } from '../types';
import { addDays } from './plan';
import { KEY_LIFTS as PROGRAM_KEY_LIFTS, TEMPLATES, type TemplateExercise } from './program';
import { toLocalISODate } from '../utils';

export function parseRange(range: string): { low: number; high: number } {
  const [a, b] = range.split('-').map((n) => parseInt(n, 10));
  const low = Number.isFinite(a) ? a : 8;
  const high = Number.isFinite(b) ? b : low;
  return { low, high };
}

/** Plus petit cran courant : 2 kg pour les haltères, 2,5 kg ailleurs. */
export function weightStep(equipment: Equipment | undefined): number {
  return equipment === 'halteres' || equipment === 'kettlebell' ? 2 : 2.5;
}

export interface Progression {
  kind: 'nouveau' | 'charge' | 'reps' | 'poids-du-corps';
  /** Charge proposée pour toutes les séries. */
  weightKg?: number;
  /** Répétitions visées par série. */
  targetReps: number;
  message: string;
}

const kg = (n: number) => n.toLocaleString('fr-CH', { maximumFractionDigits: 1 });

/** Séries réellement faites : validées, ou importées sans case à cocher. */
function workingSets(sets: SetEntry[]): SetEntry[] {
  const done = sets.filter((s) => s.completed && s.reps > 0);
  return done.length > 0 ? done : sets.filter((s) => s.reps > 0);
}

export function progressionFor(
  range: string,
  lastSets: SetEntry[] | undefined,
  equipment: Equipment | undefined
): Progression {
  const { low, high } = parseRange(range);
  const sets = workingSets(lastSets ?? []);
  if (sets.length === 0) {
    return {
      kind: 'nouveau',
      targetReps: low,
      message: `Première fois : choisis une charge qui permet ${low} à ${high} répétitions en en gardant 2 ou 3 en réserve.`,
    };
  }

  const topWeight = Math.max(...sets.map((s) => s.weightKg));
  const atTop = sets.filter((s) => s.weightKg >= topWeight);
  const allAtTop = atTop.every((s) => s.reps >= high);

  if (allAtTop && topWeight <= 0) {
    return {
      kind: 'poids-du-corps',
      targetReps: high,
      message: `Haut de fourchette atteint au poids du corps : ralentis la descente (3 secondes) ou ajoute un lest.`,
    };
  }

  if (allAtTop) {
    const next = Math.round((topWeight + weightStep(equipment)) * 4) / 4;
    return {
      kind: 'charge',
      weightKg: next,
      targetReps: low,
      message: `${high} répétitions atteintes sur toutes les séries : passe à ${kg(next)} kg et repars à ${low}.`,
    };
  }

  const best = Math.min(high, Math.max(...atTop.map((s) => s.reps)) + 1);
  const target = Math.max(low, best);
  return {
    kind: 'reps',
    weightKg: topWeight,
    targetReps: target,
    message:
      topWeight > 0
        ? `Même charge (${kg(topWeight)} kg), vise ${target} répétitions. À ${high} partout, on monte.`
        : `Vise ${target} répétitions. À ${high} partout, ajoute de la difficulté.`,
  };
}

/** Fourchette du programme pour un exercice d'une séance du programme. */
export function templateRange(templateId: string | undefined, exerciseId: string): string | undefined {
  return templateExercise(templateId, exerciseId)?.reps;
}

/** Consigne complète du programme pour un exercice d'une séance. */
export function templateExercise(templateId: string | undefined, exerciseId: string): TemplateExercise | undefined {
  const template = TEMPLATES.find((t) => t.id === templateId);
  return template?.exercises.find((e) => e.exerciseId === exerciseId);
}

/* ---------- force estimée ---------- */

/**
 * Maximum théorique sur une répétition, formule d'Epley. Peu fiable au-delà
 * de 12 répétitions : ces séries sont ignorées pour ne pas fausser la tendance.
 */
export function estimatedMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0 || reps > 12) return 0;
  return weightKg * (1 + reps / 30);
}

/** Exercices de base suivis : les polyarticulaires du programme de la version. */
export const KEY_LIFTS = PROGRAM_KEY_LIFTS;

export interface LiftPoint {
  date: string;
  e1rm: number;
}

/** Meilleure force estimée de chaque séance, par exercice. */
export function liftHistory(workouts: WorkoutSession[]): Map<string, LiftPoint[]> {
  const map = new Map<string, LiftPoint[]>();
  const finished = workouts
    .filter((w) => w.finishedAt)
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
  for (const w of finished) {
    const date = toLocalISODate(new Date(w.startedAt));
    for (const e of w.exercises) {
      const best = Math.max(0, ...workingSets(e.sets).map((s) => estimatedMax(s.weightKg, s.reps)));
      if (best <= 0) continue;
      const list = map.get(e.exerciseId) ?? [];
      list.push({ date, e1rm: best });
      map.set(e.exerciseId, list);
    }
  }
  return map;
}

export interface LiftChange {
  exerciseId: string;
  before: number;
  after: number;
  changePct: number;
}

export interface StrengthTrend {
  /** Variation moyenne en %, positive quand la force monte. */
  changePct: number;
  lifts: LiftChange[];
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Compare la force moyenne des 14 derniers jours à celle des 14 jours d'avant,
 * exercice par exercice, sur les mouvements de base. Indéfini sans au moins
 * deux exercices comparables.
 */
export function strengthTrend(workouts: WorkoutSession[], today: string): StrengthTrend | undefined {
  return compareWindows(workouts, addDays(today, -27), addDays(today, -14), addDays(today, -13), today);
}

/** Même comparaison sur deux périodes quelconques (bilan mensuel). */
export function compareWindows(
  workouts: WorkoutSession[],
  fromA: string,
  toA: string,
  fromB: string,
  toB: string
): StrengthTrend | undefined {
  const history = liftHistory(workouts);
  const lifts: LiftChange[] = [];
  for (const id of KEY_LIFTS) {
    const points = history.get(id) ?? [];
    const a = points.filter((p) => p.date >= fromA && p.date <= toA).map((p) => p.e1rm);
    const b = points.filter((p) => p.date >= fromB && p.date <= toB).map((p) => p.e1rm);
    if (a.length === 0 || b.length === 0) continue;
    const before = mean(a);
    const after = mean(b);
    lifts.push({ exerciseId: id, before, after, changePct: ((after - before) / before) * 100 });
  }
  if (lifts.length < 2) return undefined;
  return { changePct: mean(lifts.map((l) => l.changePct)), lifts };
}
