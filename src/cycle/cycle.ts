// Suivi du cycle menstruel (version rose) : calculs et contenus, sans affichage.
//
// Tout part des jours notés (flux, symptômes). Les règles sont les suites de
// jours avec du flux ; un cycle va du premier jour de règles au premier jour
// des suivantes. Les estimations (ovulation, fenêtre fertile, prochaines
// règles) suivent la méthode du calendrier : elles sont indicatives et ne
// remplacent jamais une contraception.
//
// Repères :
// - FIGO 2018 (Munro et al.) : cycle normal de 24 à 38 jours, écart de 7 à 9
//   jours au plus d'un cycle à l'autre, règles de 8 jours au plus.
// - Phase lutéale d'environ 14 jours : l'ovulation tombe vers J14 d'un cycle de
//   28 jours. Fenêtre fertile de 6 jours finissant le jour de l'ovulation
//   (Wilcox 1995, NEJM).
// - Entraînement : la performance varie peu selon la phase, au plus une baisse
//   triviale en début de phase folliculaire, très variable d'une femme à
//   l'autre (méta-analyse McNulty 2020, Sports Medicine) ; aucune influence
//   nette sur la force ni sur les gains en musculation (Colenso-Semple 2023).
//   Conclusion : garder son programme et suivre ses sensations.

import { addDays, daysBetween } from '../coach/plan';

export type Flow = 'traces' | 'leger' | 'moyen' | 'abondant';

export interface CycleDay {
  flow?: Flow;
  symptoms?: string[];
  note?: string;
}

export interface CycleSettings {
  /** Durée habituelle du cycle, utilisée tant que moins de 2 cycles sont notés. */
  cycleLength: number;
  /** Durée habituelle des règles, même usage. */
  periodLength: number;
  /** Pilule, implant, stérilet hormonal… : pas d'ovulation à estimer. */
  hormonal: boolean;
}

export const DEFAULT_SETTINGS: CycleSettings = { cycleLength: 28, periodLength: 5, hormonal: false };

export const FLOWS: { id: Flow; label: string }[] = [
  { id: 'traces', label: 'Traces' },
  { id: 'leger', label: 'Léger' },
  { id: 'moyen', label: 'Moyen' },
  { id: 'abondant', label: 'Abondant' },
];

export const SYMPTOMS: { id: string; label: string }[] = [
  { id: 'crampes', label: 'Crampes' },
  { id: 'fatigue', label: 'Fatigue' },
  { id: 'ballonnements', label: 'Ballonnements' },
  { id: 'tete', label: 'Maux de tête' },
  { id: 'dos', label: 'Mal de dos' },
  { id: 'seins', label: 'Seins sensibles' },
  { id: 'humeur', label: 'Humeur changeante' },
  { id: 'fringales', label: 'Fringales' },
  { id: 'peau', label: 'Peau, boutons' },
  { id: 'sommeil', label: 'Sommeil agité' },
  { id: 'forme', label: 'Pleine d’énergie' },
  { id: 'serenite', label: 'Sereine' },
];

export const symptomLabel = (id: string) => SYMPTOMS.find((s) => s.id === id)?.label ?? id;

/** Les traces seules ne font pas commencer des règles. */
const bleeds = (day: CycleDay | undefined) => !!day?.flow && day.flow !== 'traces';

export interface Period {
  start: string;
  /** Dernier jour de flux noté. */
  end: string;
  /** Nombre de jours notés avec du flux. */
  loggedDays: number;
}

/**
 * Règles notées, de la plus ancienne à la plus récente. Un jour sans note au
 * milieu (oubli) ne coupe pas les règles : il faut 3 jours sans flux pour en
 * commencer de nouvelles.
 */
export function periodsFrom(days: Record<string, CycleDay>): Period[] {
  const dates = Object.keys(days)
    .filter((d) => bleeds(days[d]))
    .sort();
  const periods: Period[] = [];
  for (const date of dates) {
    const last = periods[periods.length - 1];
    if (last && daysBetween(last.end, date) <= 2) {
      last.end = date;
      last.loggedDays += 1;
    } else {
      periods.push({ start: date, end: date, loggedDays: 1 });
    }
  }
  // Des traces collées aux règles en font partie (début ou fin).
  for (const p of periods) {
    while (days[addDays(p.start, -1)]?.flow === 'traces') p.start = addDays(p.start, -1);
    while (days[addDays(p.end, 1)]?.flow === 'traces') p.end = addDays(p.end, 1);
  }
  return periods;
}

export interface CycleRecord {
  start: string;
  length: number;
  periodLength: number;
}

/** Cycles complets (du début de règles au suivant), du plus ancien au plus récent. */
export function cyclesFrom(periods: Period[]): CycleRecord[] {
  const cycles: CycleRecord[] = [];
  for (let i = 0; i + 1 < periods.length; i++) {
    cycles.push({
      start: periods[i].start,
      length: daysBetween(periods[i].start, periods[i + 1].start),
      periodLength: daysBetween(periods[i].start, periods[i].end) + 1,
    });
  }
  return cycles;
}

/** Cycle plausible pour une moyenne : écarte les oublis (cycle « double ») et les erreurs. */
const plausible = (c: CycleRecord) => c.length >= 18 && c.length <= 60;

export interface CycleStats {
  cycleLength: number;
  periodLength: number;
  /** Vrai si les moyennes viennent des cycles notés (2 au moins). */
  fromHistory: boolean;
  cyclesCounted: number;
  /** Écart entre le cycle le plus court et le plus long des derniers notés. */
  variation: number | null;
  shortest: number | null;
  longest: number | null;
}

export function cycleStats(periods: Period[], settings: CycleSettings): CycleStats {
  const recent = cyclesFrom(periods).filter(plausible).slice(-6);
  const mean = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  // Durée des règles : seulement celles notées sur plusieurs jours.
  const periodLengths = periods
    .filter((p) => p.loggedDays >= 2)
    .slice(-6)
    .map((p) => daysBetween(p.start, p.end) + 1);
  const lengths = recent.map((c) => c.length);
  return {
    cycleLength: recent.length >= 2 ? mean(lengths) : settings.cycleLength,
    periodLength: periodLengths.length >= 2 ? mean(periodLengths) : settings.periodLength,
    fromHistory: recent.length >= 2,
    cyclesCounted: recent.length,
    variation: lengths.length >= 2 ? Math.max(...lengths) - Math.min(...lengths) : null,
    shortest: lengths.length ? Math.min(...lengths) : null,
    longest: lengths.length ? Math.max(...lengths) : null,
  };
}

/* ---------- phases ---------- */

export type PhaseId = 'regles' | 'folliculaire' | 'ovulation' | 'luteale' | 'premenstruelle' | 'hormonal';

/** Jour du cycle (1 = premier jour des règles) où tombe l'ovulation estimée. */
export function ovulationDay(cycleLength: number): number {
  return Math.max(8, cycleLength - 14);
}

export interface CycleToday {
  /** Premier jour des dernières règles. */
  start: string;
  /** Jour du cycle, 1 = premier jour des règles. */
  day: number;
  phase: PhaseId;
  /** Règles en cours (notées ou dans la durée habituelle). */
  inPeriod: boolean;
  nextPeriod: string;
  /** Jours avant les prochaines règles ; négatif en cas de retard. */
  daysUntilNext: number;
  ovulation: string | null;
  fertileFrom: string | null;
  fertileTo: string | null;
  stats: CycleStats;
}

/** Dernier jour (estimé) des règles qui commencent à `period.start`. */
function periodEnd(period: Period, stats: CycleStats, today: string): string {
  // Plusieurs jours notés et le dernier n'est ni aujourd'hui ni hier : terminées.
  if (period.loggedDays >= 2 && daysBetween(period.end, today) > 1) return period.end;
  // Sinon, la durée habituelle sert d'estimation (règles encore en cours, ou
  // seul le premier jour a été noté).
  const usual = addDays(period.start, stats.periodLength - 1);
  return period.end > usual ? period.end : usual;
}

export function phaseOnDay(day: number, stats: CycleStats, periodDays: number, hormonal: boolean): PhaseId {
  if (day <= periodDays) return 'regles';
  if (hormonal) return 'hormonal';
  const ov = ovulationDay(stats.cycleLength);
  if (day >= ov - 1 && day <= ov + 1) return 'ovulation';
  if (day < ov - 1) return 'folliculaire';
  if (day > stats.cycleLength - 5) return 'premenstruelle';
  return 'luteale';
}

export function cycleToday(days: Record<string, CycleDay>, settings: CycleSettings, today: string): CycleToday | null {
  const periods = periodsFrom(days).filter((p) => p.start <= today);
  const current = periods[periods.length - 1];
  if (!current) return null;
  const stats = cycleStats(periods, settings);
  const day = daysBetween(current.start, today) + 1;
  const end = periodEnd(current, stats, today);
  const periodDays = daysBetween(current.start, end) + 1;
  const inPeriod = today <= end;
  const nextPeriod = addDays(current.start, stats.cycleLength);
  const ov = settings.hormonal ? null : addDays(current.start, ovulationDay(stats.cycleLength) - 1);
  return {
    start: current.start,
    day,
    phase: phaseOnDay(day, stats, periodDays, settings.hormonal),
    inPeriod,
    nextPeriod,
    daysUntilNext: daysBetween(today, nextPeriod),
    ovulation: ov,
    fertileFrom: ov ? addDays(ov, -5) : null,
    fertileTo: ov,
    stats,
  };
}

/* ---------- calendrier ---------- */

export type DayMark = {
  /** Flux noté ce jour-là. */
  flow?: Flow;
  /** Règles prévues (estimation). */
  predicted?: boolean;
  fertile?: boolean;
  ovulation?: boolean;
  symptoms?: boolean;
};

/**
 * Marques du calendrier entre deux dates : jours notés, et pour l'avenir les
 * règles prévues et les fenêtres fertiles estimées des 3 prochains cycles.
 */
export function calendarMarks(
  days: Record<string, CycleDay>,
  settings: CycleSettings,
  today: string,
  from: string,
  to: string
): Record<string, DayMark> {
  const marks: Record<string, DayMark> = {};
  const mark = (date: string, patch: DayMark) => {
    if (date < from || date > to) return;
    marks[date] = { ...marks[date], ...patch };
  };
  for (const [date, entry] of Object.entries(days)) {
    if (entry.flow) mark(date, { flow: entry.flow });
    if (entry.symptoms?.length || entry.note) mark(date, { symptoms: true });
  }
  const now = cycleToday(days, settings, today);
  if (!now) return marks;
  const { stats } = now;

  // Fin des règles en cours, si elles ne sont pas encore toutes notées.
  if (now.inPeriod) {
    for (let d = 0; d < stats.periodLength; d++) {
      const date = addDays(now.start, d);
      if (date > today && !days[date]?.flow) mark(date, { predicted: true });
    }
  }
  for (let k = 0; k <= 3; k++) {
    const start = addDays(now.start, k * stats.cycleLength);
    if (k > 0) {
      for (let d = 0; d < stats.periodLength; d++) {
        const date = addDays(start, d);
        if (date >= today && !days[date]?.flow) mark(date, { predicted: true });
      }
    }
    if (settings.hormonal) continue;
    const ov = addDays(start, ovulationDay(stats.cycleLength) - 1);
    for (let d = -5; d <= 0; d++) {
      const date = addDays(ov, d);
      if (date >= today) mark(date, { fertile: true, ...(d === 0 ? { ovulation: true } : {}) });
    }
  }
  return marks;
}

/* ---------- symptômes ---------- */

/** Symptômes les plus fréquents et la phase où ils reviennent le plus. */
export function symptomPatterns(
  days: Record<string, CycleDay>,
  settings: CycleSettings
): { id: string; count: number; phase: PhaseId }[] {
  const periods = periodsFrom(days);
  if (periods.length === 0) return [];
  const stats = cycleStats(periods, settings);
  const tally = new Map<string, { count: number; byPhase: Map<PhaseId, number> }>();
  for (const [date, entry] of Object.entries(days)) {
    if (!entry.symptoms?.length) continue;
    let index = -1;
    for (let i = periods.length - 1; i >= 0; i--) {
      if (periods[i].start <= date) {
        index = i;
        break;
      }
    }
    if (index === -1) continue;
    const period = periods[index];
    const next = periods[index + 1];
    const length = next ? daysBetween(period.start, next.start) : stats.cycleLength;
    const day = daysBetween(period.start, date) + 1;
    if (day > length) continue;
    // Règles notées sur un seul jour : la durée habituelle sert d'estimation.
    const logged = daysBetween(period.start, period.end) + 1;
    const periodDays = period.loggedDays >= 2 ? logged : Math.max(logged, stats.periodLength);
    const phase = phaseOnDay(day, { ...stats, cycleLength: length }, periodDays, settings.hormonal);
    for (const id of entry.symptoms) {
      const t = tally.get(id) ?? { count: 0, byPhase: new Map() };
      t.count += 1;
      t.byPhase.set(phase, (t.byPhase.get(phase) ?? 0) + 1);
      tally.set(id, t);
    }
  }
  return [...tally.entries()]
    .map(([id, t]) => ({
      id,
      count: t.count,
      phase: [...t.byPhase.entries()].sort((a, b) => b[1] - a[1])[0][0],
    }))
    .sort((a, b) => b.count - a.count);
}

/* ---------- signaux à surveiller ---------- */

/** Repères FIGO 2018 : ce qui mérite d'en parler à un médecin. */
export function healthFlags(periods: Period[], stats: CycleStats, today: string): string[] {
  const flags: string[] = [];
  const recent = cyclesFrom(periods).slice(-6);
  if (recent.length >= 2 && recent.filter((c) => c.length < 24 || c.length > 38).length >= 2) {
    flags.push('Plusieurs cycles plus courts que 24 jours ou plus longs que 38 jours.');
  }
  if (stats.variation !== null && stats.cyclesCounted >= 3 && stats.variation > 9) {
    flags.push(`Tes cycles varient de ${stats.variation} jours d’un mois à l’autre (repère : 9 jours au plus).`);
  }
  if (periods.slice(-3).some((p) => p.loggedDays >= 2 && daysBetween(p.start, p.end) + 1 > 8)) {
    flags.push('Des règles de plus de 8 jours.');
  }
  const last = periods[periods.length - 1];
  if (last && daysBetween(last.start, today) > 90) {
    flags.push('Pas de règles notées depuis plus de 3 mois.');
  }
  return flags;
}

/* ---------- contenus par phase ---------- */

export interface PhaseInfo {
  name: string;
  short: string;
  hormones: string;
  feel: string;
  training: string;
  food: string;
  wellbeing: string;
}

export const PHASES: Record<PhaseId, PhaseInfo> = {
  regles: {
    name: 'Règles',
    short: 'Phase menstruelle',
    hormones: 'Œstrogènes et progestérone sont au plus bas.',
    feel: 'Fatigue et crampes possibles, surtout les deux premiers jours.',
    training:
      'Si tu te sens bien, entraîne-toi normalement. Les jours difficiles, allège : une série de moins, des charges plus légères. Bouger en douceur (marche, vélo) soulage souvent les crampes (Cochrane, Armour 2019).',
    food:
      'Le sang perdu contient du fer : viande rouge, lentilles, pois chiches, épinards, avec une source de vitamine C (agrumes, poivron) pour mieux l’absorber. Bois bien.',
    wellbeing:
      'La chaleur (bouillotte, patch chauffant) calme les crampes. La rétention d’eau culmine au premier jour des règles (White 2011) : la balance peut monter, ce n’est pas du gras.',
  },
  folliculaire: {
    name: 'Phase folliculaire',
    short: 'Après les règles',
    hormones: 'Les œstrogènes remontent jour après jour.',
    feel: 'Énergie et humeur souvent en hausse.',
    training:
      'Bon moment pour viser un petit progrès (une répétition ou un peu de charge en plus) si tu te sens en forme. Les études ne montrent pas de différence nette de force selon la phase (Colenso-Semple 2023) : tes sensations priment.',
    food: 'Rien de particulier. L’appétit est souvent plus calme : c’est le moment le plus facile pour tenir tes repères.',
    wellbeing: 'Profite de l’élan pour caler tes séances et tes repas de la semaine.',
  },
  ovulation: {
    name: 'Ovulation',
    short: 'Milieu du cycle (estimation)',
    hormones: 'Pic d’œstrogènes et de LH, qui déclenche l’ovulation.',
    feel: 'Énergie souvent haute. Certaines ressentent une petite douleur d’un côté du bas-ventre.',
    training: 'Entraîne-toi normalement, en soignant l’échauffement et le contrôle des genoux, comme toujours.',
    food: 'Rien de particulier.',
    wellbeing:
      'Après l’ovulation, la température du corps monte d’environ 0,3 à 0,5 °C. Cette date est une estimation de calendrier, qui ne remplace pas une contraception.',
  },
  luteale: {
    name: 'Phase lutéale',
    short: 'Après l’ovulation',
    hormones: 'La progestérone domine et la température reste un peu plus haute.',
    feel: 'Appétit en hausse, sommeil parfois moins profond.',
    training:
      'Programme habituel. La chaleur est un peu moins bien tolérée : bois davantage pendant le cardio.',
    food:
      'La dépense au repos augmente légèrement (Benton 2020), l’appétit aussi : une collation riche en protéines (skyr, séré, œufs) aide à rester dans ton plan sans frustration.',
    wellbeing: 'Garde des horaires de coucher réguliers si le sommeil devient plus léger.',
  },
  premenstruelle: {
    name: 'Fin de cycle',
    short: 'Quelques jours avant les règles',
    hormones: 'Œstrogènes et progestérone redescendent.',
    feel: 'Syndrome prémenstruel possible : irritabilité, ballonnements, fringales, seins sensibles.',
    training:
      'Garde tes séances, quitte à les alléger si l’énergie baisse : une activité régulière réduit les symptômes prémenstruels (méta-analyse Pearce 2020).',
    food:
      'Les fringales sont normales : prévois un en-cas sucré et protéiné plutôt que de te priver. Moins de sel et d’alcool peut limiter les ballonnements.',
    wellbeing:
      'La balance peut monter de quelques centaines de grammes : c’est de l’eau. Compare plutôt d’un cycle à l’autre, au même moment du cycle.',
  },
  hormonal: {
    name: 'Contraception hormonale',
    short: 'Hors des saignements',
    hormones:
      'Avec une contraception hormonale, il n’y a en général pas d’ovulation : les phases du cycle naturel ne s’appliquent pas.',
    feel: 'Tes sensations et tes symptômes notés restent les meilleurs repères.',
    training: 'Programme habituel, adapté à ton énergie du jour.',
    food: 'Rien de particulier.',
    wellbeing: 'Note tes saignements et symptômes : en cas de changement durable, parles-en à ton médecin ou ta gynécologue.',
  },
};

/** Conseil court pour la carte de l'accueil. */
export function shortTip(phase: PhaseId): string {
  switch (phase) {
    case 'regles':
      return 'Allège si besoin, bouger en douceur soulage les crampes. Pense au fer.';
    case 'folliculaire':
      return 'L’énergie remonte : bon moment pour viser un petit progrès.';
    case 'ovulation':
      return 'Énergie souvent haute. Échauffe-toi bien, comme toujours.';
    case 'luteale':
      return 'Faim en hausse : une collation protéinée aide à tenir le plan.';
    case 'premenstruelle':
      return 'La balance peut monter : c’est de l’eau. Garde tes séances, quitte à alléger.';
    case 'hormonal':
      return 'Suis ton énergie du jour et note tes symptômes.';
  }
}
