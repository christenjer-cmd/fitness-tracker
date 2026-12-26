// Rappels sous forme de fichier agenda (.ics). Sans serveur, une app web ne
// peut pas envoyer de notifications fiables sur iPhone ; l'agenda du
// téléphone, lui, sonne à coup sûr, et les séances y restent visibles.

import type { Profile } from '../types/coach';
import { addDays, weekdayIndex } from './plan';
import { MONTH_DAYS } from './monthly';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

export interface CalendarOptions {
  /** Heure des séances, HH:MM. */
  time: string;
  durationMin: number;
  /** Rappel avant la séance, en minutes. */
  alarmMin: number;
  weighIn: boolean;
  monthly: boolean;
  backup: boolean;
}

function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Coupe les lignes trop longues comme le demande la norme (75 octets, suite indentée). */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (new TextEncoder().encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** Heure locale « flottante » : l'agenda l'affiche à la même heure où qu'on soit. */
function localStamp(iso: string, time: string): string {
  return `${iso.replace(/-/g, '')}T${time.replace(':', '')}00`;
}

function addMinutes(time: string, minutes: number): { time: string; dayShift: number } {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const dayShift = Math.floor(total / 1440);
  const t = ((total % 1440) + 1440) % 1440;
  return {
    time: `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`,
    dayShift,
  };
}

interface EventSpec {
  uid: string;
  start: string;
  time: string;
  durationMin: number;
  rrule: string;
  summary: string;
  description: string;
  alarmMin?: number;
}

function event(spec: EventSpec, stamp: string): string[] {
  const end = addMinutes(spec.time, spec.durationMin);
  const lines = [
    'BEGIN:VEVENT',
    `UID:${spec.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${localStamp(spec.start, spec.time)}`,
    `DTEND:${localStamp(addDays(spec.start, end.dayShift), end.time)}`,
    `RRULE:${spec.rrule}`,
    `SUMMARY:${escapeText(spec.summary)}`,
    `DESCRIPTION:${escapeText(spec.description)}`,
  ];
  if (spec.alarmMin !== undefined) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(spec.summary)}`,
      `TRIGGER:${spec.alarmMin > 0 ? `-PT${spec.alarmMin}M` : 'PT0M'}`,
      'END:VALARM'
    );
  }
  lines.push('END:VEVENT');
  return lines;
}

/** Premier jour, à partir d'aujourd'hui, qui tombe sur l'un des jours demandés. */
function firstMatching(today: string, weekdays: number[]): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (weekdays.includes(weekdayIndex(d))) return d;
  }
  return today;
}

export function buildCalendar(profile: Profile, today: string, options: CalendarOptions): string {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const id = `${profile.startDate.replace(/-/g, '')}@fitness-tracker`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fitness Tracker//Coach//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Fitness Tracker',
  ];

  const days = [...profile.trainingDays].sort();
  if (days.length > 0) {
    lines.push(
      ...event(
        {
          uid: `seances-${id}`,
          start: firstMatching(today, days),
          time: options.time,
          durationMin: options.durationMin,
          rrule: `FREQ=WEEKLY;BYDAY=${days.map((d) => BYDAY[d]).join(',')}`,
          summary: 'Séance de musculation',
          description:
            "Ouvre l'app, onglet Coach : ta prochaine séance t'attend avec les charges préremplies. Une séance moyenne faite vaut mieux qu'une séance parfaite remise à demain.",
          alarmMin: options.alarmMin,
        },
        stamp
      )
    );
  }

  if (options.weighIn) {
    lines.push(
      ...event(
        {
          uid: `pesee-${id}`,
          start: addDays(today, 1),
          time: '07:00',
          durationMin: 5,
          rrule: 'FREQ=DAILY',
          summary: 'Pesée du matin',
          description: "À jeun, après les toilettes, puis note-la dans l'app. C'est la moyenne de la semaine qui compte.",
          alarmMin: 0,
        },
        stamp
      )
    );
  }

  if (options.monthly) {
    // Calé sur les bilans mensuels de l'app : tous les 28 jours depuis le début du plan.
    let next = addDays(profile.startDate, MONTH_DAYS);
    while (next < today) next = addDays(next, MONTH_DAYS);
    lines.push(
      ...event(
        {
          uid: `bilan-${id}`,
          start: next,
          time: '08:00',
          durationMin: 15,
          rrule: `FREQ=DAILY;INTERVAL=${MONTH_DAYS}`,
          summary: 'Bilan du mois',
          description: "Tour de taille au nombril et photos (face, profil, dos), même lumière que la dernière fois. Le bilan t'attend dans l'onglet Progrès.",
          alarmMin: 0,
        },
        stamp
      )
    );
  }

  if (options.backup) {
    lines.push(
      ...event(
        {
          uid: `sauvegarde-${id}`,
          start: firstMatching(addDays(today, 1), [6]),
          time: '19:00',
          durationMin: 5,
          rrule: 'FREQ=WEEKLY;BYDAY=SU',
          summary: 'Sauvegarder les données Fitness Tracker',
          description: "Historique, bouton Sauvegarder, puis range le fichier dans Fichiers, iCloud ou Drive.",
          alarmMin: 0,
        },
        stamp
      )
    );
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function downloadCalendar(content: string, name = 'fitness-tracker-rappels.ics') {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
