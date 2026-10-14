export function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('fr-CH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatDuration(startIso: string, endIso?: string): string {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const totalMin = Math.max(0, Math.floor((end - start) / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${m} min`;
}

/* ---------- semaines ---------- */

/** Lundi de la semaine contenant cette date, en heure locale. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay() rend 0 pour dimanche : on décale pour une semaine qui commence lundi.
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

export function toLocalISODate(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Bornes de la semaine en cours et de la précédente, au format AAAA-MM-JJ. */
export function weekBounds(reference = new Date()) {
  const thisWeek = startOfWeek(reference);
  const lastWeek = new Date(thisWeek);
  lastWeek.setDate(lastWeek.getDate() - 7);
  return {
    thisWeekStart: toLocalISODate(thisWeek),
    lastWeekStart: toLocalISODate(lastWeek),
  };
}

export function formatMinutes(totalMin: number): string {
  const rounded = Math.round(totalMin);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return h > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${m} min`;
}

/* ---------- zones cardiaques ---------- */

export interface HeartZone {
  index: 1 | 2 | 3 | 4 | 5;
  label: string;
  /** Classes Tailwind pour la pastille. */
  tone: string;
  /** Teinte pleine, pour les barres de répartition. */
  bar: string;
}

const ZONES: HeartZone[] = [
  { index: 1, label: 'Récupération', tone: 'text-sky-300 bg-sky-400/10 border-sky-400/25', bar: 'bg-sky-400' },
  { index: 2, label: 'Endurance', tone: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/25', bar: 'bg-emerald-400' },
  { index: 3, label: 'Tempo', tone: 'text-lime-300 bg-lime-400/10 border-lime-400/25', bar: 'bg-lime-400' },
  { index: 4, label: 'Seuil', tone: 'text-amber-300 bg-amber-400/10 border-amber-400/25', bar: 'bg-amber-400' },
  { index: 5, label: 'Maximal', tone: 'text-rose-300 bg-rose-400/10 border-rose-400/25', bar: 'bg-rose-400' },
];

/**
 * Zone d'effort d'après le pourcentage de la fréquence cardiaque maximale.
 * Découpage classique : 60, 70, 80 et 90 pour cent.
 */
export function heartZone(bpm: number | undefined, maxHeartRate: number): HeartZone | undefined {
  if (!bpm || maxHeartRate <= 0) return undefined;
  const ratio = bpm / maxHeartRate;
  if (ratio < 0.6) return ZONES[0];
  if (ratio < 0.7) return ZONES[1];
  if (ratio < 0.8) return ZONES[2];
  if (ratio < 0.9) return ZONES[3];
  return ZONES[4];
}

export const HEART_ZONES = ZONES;
