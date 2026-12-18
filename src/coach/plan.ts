// Calculs du plan, tirés du rapport « Recomposition corporelle synthèse
// scientifique » (dossier reports/). Chaque règle cite la donnée qui la fonde.

import type {
  ActivityLevel,
  CalorieAdjustment,
  DayHabits,
  DietBreak,
  FoodLogEntry,
  Pace,
  Profile,
  Sex,
  WaistEntry,
  WeightEntry,
} from '../types/coach';
import { toLocalISODate } from '../utils';
import type { StrengthTrend } from './strength';

export const ACTIVITY_LEVELS: Record<ActivityLevel, { label: string; hint: string; factor: number }> = {
  sedentaire: { label: 'Sédentaire', hint: 'Travail assis, moins de 5 000 pas par jour', factor: 1.2 },
  'peu-actif': { label: 'Peu actif', hint: '5 000 à 8 000 pas par jour', factor: 1.35 },
  actif: { label: 'Actif', hint: '8 000 à 12 000 pas, ou métier debout', factor: 1.5 },
  'tres-actif': { label: 'Très actif', hint: 'Métier physique, plus de 12 000 pas', factor: 1.7 },
};

// Murphy et Koehler 2022 : au-delà d'environ 500 kcal/jour de déficit, le gain
// de masse maigre s'efface en moyenne. « Équilibré » se place sur ce seuil.
export const PACES: Record<Pace, { label: string; deficit: number; hint: string }> = {
  doux: {
    label: 'Recomposition',
    deficit: 300,
    hint: 'Perte lente, gain musculaire maximal. Idéal si tu es déjà assez sec.',
  },
  equilibre: {
    label: 'Équilibré',
    deficit: 500,
    hint: 'Le meilleur compromis : environ 0,5 % du poids par semaine en protégeant le muscle.',
  },
  rapide: {
    label: 'Rapide',
    deficit: 750,
    hint: 'Perte plus rapide, gain musculaire plus faible. Toléré en surpoids marqué.',
  },
};

/** Énergie d'une séance de musculation d'une heure, nette du métabolisme de repos. */
const KCAL_PER_SESSION = 200;
/** Énergie stockée dans un kilo de tissu adipeux. */
const KCAL_PER_KG = 7700;

export const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Métabolisme de repos, équation de Mifflin-St Jeor. */
export function restingMetabolism(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'homme' ? base + 5 : base - 161;
}

export interface Targets {
  bmr: number;
  maintenance: number;
  deficit: number;
  kcal: number;
  protein: number;
  proteinMin: number;
  fat: number;
  carbs: number;
  /** Poids de référence utilisé pour les protéines. */
  referenceKg: number;
  /** Perte attendue, en kilos et en pourcentage du poids, par semaine. */
  weeklyLossKg: number;
  weeklyLossPct: number;
  adjustmentsTotal: number;
  /** Plancher de sécurité atteint : la cible a été relevée. */
  floored: boolean;
  /** Pause diète en cours : calories à maintenance. */
  dietBreak: boolean;
}

/** Pause diète couvrant la date donnée, s'il y en a une. */
export function activeDietBreak(breaks: DietBreak[], today: string): DietBreak | undefined {
  return breaks.find((b) => b.start <= today && b.end >= today);
}

/**
 * Objectifs du jour. Le poids courant sert aux calories ; les protéines se
 * calculent sur un poids de référence pour ne pas gonfler la cible en surpoids.
 */
export function computeTargets(
  profile: Profile,
  currentWeightKg: number,
  adjustments: CalorieAdjustment[],
  options: { dietBreak?: boolean } = {}
): Targets {
  const weight = currentWeightKg || profile.startWeightKg;
  const bmr = restingMetabolism(profile.sex, weight, profile.heightCm, profile.age);
  const sessions = profile.trainingDays.length;
  const maintenance =
    bmr * ACTIVITY_LEVELS[profile.activity].factor + (sessions * KCAL_PER_SESSION) / 7;

  const wantsLoss = profile.targetWeightKg < weight - 0.5;
  // Un déficit de plus d'un quart de la maintenance ronge le muscle et l'adhérence.
  // Pendant une pause diète, on mange à maintenance : les ajustements restent,
  // car ils corrigent l'estimation de la maintenance elle-même.
  const onBreak = !!options.dietBreak && wantsLoss;
  const deficit = wantsLoss && !onBreak ? Math.min(PACES[profile.pace].deficit, maintenance * 0.25) : 0;
  const adjustmentsTotal = adjustments.reduce((acc, a) => acc + a.deltaKcal, 0);

  const floor = Math.max(bmr, profile.sex === 'homme' ? 1500 : 1200);
  const raw = maintenance - deficit + adjustmentsTotal;
  const kcal = Math.round(Math.max(raw, floor) / 10) * 10;

  // Protéines : 2,2 g/kg en déficit (Longland 2016, Refalo 2025, ISSN), 1,8 g/kg
  // sinon (Morton 2018 : plateau vers 1,6 g/kg, borne haute 2,2). En surpoids,
  // on rapporte au poids visé, sans descendre sous le poids d'un IMC de 25.
  const bmi25Kg = 25 * (profile.heightCm / 100) ** 2;
  const referenceKg = Math.min(weight, Math.max(profile.targetWeightKg, bmi25Kg));
  const perKg = wantsLoss ? 2.2 : 1.8;
  const protein = Math.round((referenceKg * perKg) / 5) * 5;
  const proteinMin = Math.round(referenceKg * 1.6);

  // Lipides : 25 % de l'énergie, jamais sous 0,6 g/kg (les régimes très pauvres
  // en graisses abaissent la testostérone, Whittaker 2021). Glucides : le reste.
  const fat = Math.round(Math.max((kcal * 0.25) / 9, weight * 0.6));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

  // Pendant une pause, l'écart restant ne vient que de l'arrondi : on affiche 0.
  const effectiveDeficit = onBreak ? 0 : maintenance - kcal;
  const weeklyLossKg = Math.max(0, (effectiveDeficit * 7) / KCAL_PER_KG);

  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    deficit: Math.round(effectiveDeficit),
    kcal,
    protein,
    proteinMin,
    fat,
    carbs,
    referenceKg: Math.round(referenceKg),
    weeklyLossKg,
    weeklyLossPct: (weeklyLossKg / weight) * 100,
    adjustmentsTotal,
    floored: raw < floor,
    dietBreak: onBreak,
  };
}

/* ---------- dates ---------- */

export function todayISO(): string {
  return toLocalISODate(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round(
    (new Date(`${toIso}T12:00:00`).getTime() - new Date(`${fromIso}T12:00:00`).getTime()) / 86400000
  );
}

/** 0 pour lundi, 6 pour dimanche. */
export function weekdayIndex(iso: string): number {
  return (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;
}

/* ---------- poids ---------- */

export interface TrendPoint {
  date: string;
  kg: number;
  trend: number;
}

/**
 * Moyenne mobile exponentielle des pesées. Un jour de pesée pèse pour 20 %,
 * ce qui gomme l'eau et le sel d'un repas sans masquer la vraie tendance.
 * Les jours sans pesée accélèrent le rattrapage au lieu de figer la courbe.
 */
export function weightTrend(entries: WeightEntry[]): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
  const points: TrendPoint[] = [];
  let trend = 0;
  let previous = '';
  for (const e of sorted) {
    if (!previous) {
      trend = e.kg;
    } else {
      const gap = Math.max(1, daysBetween(previous, e.date));
      const alpha = 1 - Math.pow(0.8, gap);
      trend = trend + alpha * (e.kg - trend);
    }
    points.push({ date: e.date, kg: e.kg, trend });
    previous = e.date;
  }
  return points;
}

export function latestWeight(entries: WeightEntry[], fallback: number): number {
  const points = weightTrend(entries);
  return points.length ? points[points.length - 1].trend : fallback;
}

function average(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Poids moyen sur une fenêtre de 7 jours finissant à `end` inclus. */
function weekAverage(entries: WeightEntry[], end: string) {
  const start = addDays(end, -6);
  const inWindow = entries.filter((e) => e.date >= start && e.date <= end);
  return { count: inWindow.length, avg: inWindow.length ? average(inWindow.map((e) => e.kg)) : 0 };
}

/* ---------- bilan hebdomadaire ---------- */

export type ReviewStatus =
  | 'trop-tot'
  | 'donnees'
  | 'attendre'
  | 'trop-vite'
  | 'recomposition'
  | 'adherence'
  | 'trop-lent'
  | 'plancher'
  | 'en-route'
  | 'maintien'
  | 'pause'
  | 'force'
  | 'recuperation'
  | 'fatigue';

export interface WeeklyReview {
  status: ReviewStatus;
  title: string;
  message: string;
  suggestedDelta?: number;
  /** Variation hebdomadaire en pourcentage du poids, positive pour une perte. */
  ratePct?: number;
  avgThisWeek?: number;
  avgLastWeek?: number;
  /** Proposer une pause diète plutôt qu'un réglage de calories. */
  suggestBreak?: boolean;
}

const STEP_KCAL = 150;

/** Faim et énergie moyennes des 7 derniers jours notés (au moins 4). */
export function wellbeing(habits: Record<string, DayHabits>, today: string) {
  const faim: number[] = [];
  const energie: number[] = [];
  for (let i = 0; i < 7; i++) {
    const h = habits[addDays(today, -i)];
    if (h?.faim) faim.push(h.faim);
    if (h?.energie) energie.push(h.energie);
  }
  return {
    faim: faim.length >= 4 ? average(faim) : undefined,
    energie: energie.length >= 4 ? average(energie) : undefined,
  };
}

const pct = (n: number) => n.toLocaleString('fr-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Force : un chiffre après la virgule suffit, l'estimation n'est pas plus précise. */
const pct1 = (n: number) => n.toLocaleString('fr-CH', { maximumFractionDigits: 1 });

/**
 * Compare les deux dernières semaines de pesées et propose, au besoin, un
 * ajustement de 150 kcal. La cible de vitesse : 0,5 à 1 % du poids par semaine
 * (Garthe 2011, Helms 2014), sans jamais dépasser 1 %.
 */
export function weeklyReview(input: {
  profile: Profile;
  weights: WeightEntry[];
  waist: WaistEntry[];
  foodLog: FoodLogEntry[];
  adjustments: CalorieAdjustment[];
  targets: Targets;
  today: string;
  habits?: Record<string, DayHabits>;
  strength?: StrengthTrend;
  dietBreaks?: DietBreak[];
}): WeeklyReview {
  const { profile, weights, waist, foodLog, adjustments, targets, today } = input;
  const { habits = {}, strength, dietBreaks = [] } = input;
  const elapsed = daysBetween(profile.startDate, today);

  const currentBreak = activeDietBreak(dietBreaks, today);
  if (currentBreak) {
    return {
      status: 'pause',
      title: `Pause diète jusqu’au ${formatShort(currentBreak.end)}`,
      message:
        "Mange à maintenance et garde l'entraînement. Le poids peut remonter de 0,5 à 1 kg : c'est de l'eau et du glycogène, pas du gras. Le bilan reprend une semaine après la pause.",
    };
  }

  if (elapsed < 14) {
    return {
      status: 'trop-tot',
      title: `Premier bilan le ${formatShort(addDays(profile.startDate, 14))}`,
      message:
        "Les deux premières semaines, l'eau et le glycogène brouillent la balance, surtout à la reprise de l'entraînement. On juge sur la tendance, pas sur la pesée du jour.",
    };
  }

  const thisWeek = weekAverage(weights, today);
  const lastWeek = weekAverage(weights, addDays(today, -7));
  if (thisWeek.count < 3 || lastWeek.count < 3) {
    return {
      status: 'donnees',
      title: 'Pas encore assez de pesées',
      message:
        "Pèse-toi au moins 3 matins par semaine, à jeun, après être passé aux toilettes. La pesée régulière aide à perdre du poids, et elle rend ce bilan fiable.",
    };
  }

  const ratePct = ((lastWeek.avg - thisWeek.avg) / lastWeek.avg) * 100;
  const base = { ratePct, avgThisWeek: thisWeek.avg, avgLastWeek: lastWeek.avg };
  const wantsLoss = profile.targetWeightKg < thisWeek.avg - 0.5;

  if (!wantsLoss) {
    return {
      ...base,
      status: 'maintien',
      title: 'Objectif de poids atteint',
      message:
        "Passe en maintenance et continue l'entraînement : la recomposition se poursuit à calories stables. Ajuste ton poids visé dans l'onglet Plan si tu veux aller plus loin.",
    };
  }

  const lastAdjustment = adjustments[adjustments.length - 1];
  if (lastAdjustment && daysBetween(lastAdjustment.date, today) < 7) {
    return {
      ...base,
      status: 'attendre',
      title: 'Laisse le dernier réglage agir',
      message: `Cible modifiée le ${formatShort(lastAdjustment.date)}. Il faut une semaine complète pour en voir l'effet sur la tendance.`,
    };
  }

  const lastBreak = [...dietBreaks].sort((a, b) => (a.end < b.end ? -1 : 1)).pop();
  if (lastBreak && lastBreak.end < today && daysBetween(lastBreak.end, today) <= 7) {
    return {
      ...base,
      status: 'attendre',
      title: 'Retour de pause : on laisse la balance se recaler',
      message:
        "L'eau reprise pendant la pause repart dans les premiers jours. Le bilan redevient fiable une semaine après la reprise du déficit.",
    };
  }

  if (ratePct > 1) {
    return {
      ...base,
      status: 'trop-vite',
      title: 'Tu perds trop vite',
      message:
        "Plus de 1 % par semaine, c'est le rythme où le muscle commence à partir avec le gras (Garthe 2011). On remonte un peu les calories pour le protéger.",
      suggestedDelta: STEP_KCAL,
    };
  }

  // Force en baisse sur les mouvements de base : premier signe que le déficit
  // coûte du muscle. On protège le muscle avant de chercher à perdre plus vite.
  if (strength && strength.changePct <= -5) {
    const drop = pct1(Math.abs(strength.changePct));
    if (ratePct >= 0.25) {
      return {
        ...base,
        status: 'force',
        title: 'Ta force baisse',
        message: `Tes exercices de base ont perdu ${drop} % en deux semaines. En déficit, c'est le signe que le muscle manque de carburant : on remonte de ${STEP_KCAL} kcal. Vérifie aussi tes protéines et ton sommeil.`,
        suggestedDelta: STEP_KCAL,
      };
    }
    return {
      ...base,
      status: 'recuperation',
      title: 'Force en baisse, perte lente',
      message: `Tes exercices de base ont perdu ${drop} % en deux semaines alors que le poids bouge peu. Le problème vient plutôt de la récupération : vise 7 heures de sommeil, et allège une séance si la fatigue s'accumule.`,
    };
  }

  // Faim forte ou énergie basse toute la semaine : le déficit devient dur à tenir.
  const feel = wellbeing(habits, today);
  const hungry = feel.faim !== undefined && feel.faim >= 4;
  const drained = feel.energie !== undefined && feel.energie <= 2;
  if (hungry || drained) {
    const what = hungry && drained ? 'Faim forte et énergie basse' : hungry ? 'Faim forte' : 'Énergie basse';
    if (ratePct >= 0.5) {
      return {
        ...base,
        status: 'fatigue',
        title: `${what} cette semaine`,
        message: `Tu perds bien (${pct(ratePct)} % par semaine), mais le déficit commence à peser. ${STEP_KCAL} kcal de plus rendent le plan tenable sur la durée, ce qui compte plus que la vitesse.`,
        suggestedDelta: STEP_KCAL,
      };
    }
    return {
      ...base,
      status: 'fatigue',
      title: `${what} cette semaine`,
      message:
        "Plutôt que de serrer encore, fais une pause diète d'une à deux semaines à maintenance. Elle ne fait pas perdre plus de gras, mais elle réduit nettement la faim (Peos 2021).",
      suggestBreak: true,
    };
  }

  const expected = targets.weeklyLossPct;
  const lowBound = Math.max(0.15, expected * 0.5);
  if (ratePct < lowBound) {
    const waistNow = waist.filter((w) => w.date > addDays(today, -7));
    const waistBefore = waist.filter(
      (w) => w.date <= addDays(today, -14) && w.date > addDays(today, -28)
    );
    if (waistNow.length && waistBefore.length) {
      const drop = waistBefore[waistBefore.length - 1].cm - waistNow[waistNow.length - 1].cm;
      if (drop >= 0.5) {
        return {
          ...base,
          status: 'recomposition',
          title: 'La balance stagne, la taille fond',
          message: `Tour de taille en baisse de ${formatKg(drop)} cm alors que le poids bouge peu : tu perds du gras et tu gagnes du muscle. Ne change rien.`,
        };
      }
    }

    const loggedDays = new Map<string, number>();
    for (const f of foodLog) {
      if (f.date > addDays(today, -7) && f.date <= today) {
        loggedDays.set(f.date, (loggedDays.get(f.date) ?? 0) + f.kcal);
      }
    }
    if (loggedDays.size >= 4) {
      const avgKcal = average([...loggedDays.values()]);
      if (avgKcal > targets.kcal + 150) {
        return {
          ...base,
          status: 'adherence',
          title: 'Vise d’abord ta cible actuelle',
          message: `Tu as mangé en moyenne ${Math.round(avgKcal)} kcal les jours notés, pour une cible de ${targets.kcal}. Baisser la cible ne servirait à rien : rapproche-toi d'abord de celle-ci.`,
        };
      }
    }

    if (targets.floored) {
      return {
        ...base,
        status: 'plancher',
        title: 'Calories au plancher',
        message:
          "Descendre plus bas ferait perdre du muscle. Ajoute plutôt 2 000 à 3 000 pas par jour, ou fais une pause d'une à deux semaines à maintenance avant de repartir.",
      };
    }

    return {
      ...base,
      status: 'trop-lent',
      title: 'Perte plus lente que prévu',
      message: `Ta tendance baisse de ${pct(ratePct)} % par semaine, pour ${pct(expected)} % prévus. Une petite baisse de ${STEP_KCAL} kcal suffit.`,
      suggestedDelta: -STEP_KCAL,
    };
  }

  const stronger =
    strength && strength.changePct >= 2
      ? ` Et ta force monte de ${pct1(strength.changePct)} % : c'est la recomposition en action.`
      : '';
  return {
    ...base,
    status: 'en-route',
    title: 'Pile dans le bon rythme',
    message: `Tu perds ${pct(ratePct)} % de ton poids par semaine : assez pour fondre, assez lent pour garder et construire du muscle. Ne change rien.${stronger}`,
  };
}

/* ---------- phases du plan ---------- */

export interface Phase {
  id: 'reprise' | 'recomposition' | 'bilan';
  name: string;
  weeks: string;
  training: string;
  nutrition: string;
}

export const PHASES: Phase[] = [
  {
    id: 'reprise',
    name: 'Reprise',
    weeks: 'Semaines 1 et 2',
    training:
      "2 séries par exercice en gardant 3 répétitions en réserve. Le but : retrouver le geste et éviter les grosses courbatures qui font sauter la séance suivante.",
    nutrition:
      "Installer les habitudes : d'abord atteindre les protéines chaque jour, ensuite seulement viser les calories.",
  },
  {
    id: 'recomposition',
    name: 'Recomposition',
    weeks: 'Semaines 3 à 12',
    training:
      'Toutes les séries prévues, la plupart à 1 ou 2 répétitions de l’échec. Ajoute une répétition ou un peu de charge dès que le haut de la fourchette est atteint.',
    nutrition:
      'Déficit modéré, protéines élevées, bilan chaque semaine. Les ajustements se font par petits pas de 150 kcal.',
  },
  {
    id: 'bilan',
    name: 'Bilan et suite',
    weeks: 'Semaine 13 et après',
    training:
      "Garde la charge, change quelques exercices si la progression cale. Une semaine plus légère toutes les 6 à 8 semaines si la fatigue s'accumule.",
    nutrition:
      "Objectif atteint : maintenance, voire léger surplus pour gagner du muscle. Sinon : une à deux semaines à maintenance pour souffler, puis on repart.",
  },
];

export function currentPhase(profile: Profile, today: string): { phase: Phase; week: number; day: number } {
  const day = Math.max(0, daysBetween(profile.startDate, today)) + 1;
  const week = Math.floor((day - 1) / 7) + 1;
  const phase = week <= 2 ? PHASES[0] : week <= 12 ? PHASES[1] : PHASES[2];
  return { phase, week, day };
}

/* ---------- formatage ---------- */

export function formatShort(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('fr-CH', { day: 'numeric', month: 'long' });
}

export function formatKg(kg: number): string {
  return kg.toLocaleString('fr-CH', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
