// Programme de reprise en corps entier, deux séances A et B en alternance.
// Fondé sur la position ACSM 2026 et les méta-analyses citées dans le rapport :
// chaque muscle au moins deux fois par semaine, une dizaine de séries difficiles
// par muscle et par semaine, la plupart à 1 à 3 répétitions de l'échec, et des
// exercices qui étirent le muscle sous charge (Maeo 2021 et 2023).

export interface TemplateExercise {
  exerciseId: string;
  sets: number;
  reps: string;
  note?: string;
}

export interface WorkoutTemplate {
  id: 'A' | 'B';
  name: string;
  focus: string;
  exercises: TemplateExercise[];
}

export const TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'A',
    name: 'Séance A',
    focus: 'Squat, développé, tirage vertical',
    exercises: [
      { exerciseId: 'squat', sets: 3, reps: '6-10', note: 'Ou presse à cuisses si le dos tire' },
      { exerciseId: 'developpe-couche-halteres', sets: 3, reps: '8-12' },
      { exerciseId: 'tirage-vertical', sets: 3, reps: '8-12' },
      { exerciseId: 'souleve-de-terre-roumain', sets: 3, reps: '8-10', note: 'Descends en sentant l’étirement des ischios' },
      { exerciseId: 'elevation-laterale', sets: 2, reps: '12-20' },
      { exerciseId: 'extension-triceps-halteres', sets: 2, reps: '10-15', note: 'Au-dessus de la tête : nettement plus de croissance que bras le long du corps (Maeo 2023)' },
    ],
  },
  {
    id: 'B',
    name: 'Séance B',
    focus: 'Presse, développé incliné, rowing',
    exercises: [
      { exerciseId: 'presse-a-cuisses', sets: 3, reps: '10-15' },
      { exerciseId: 'leg-curl', sets: 3, reps: '10-15', note: 'Assis si possible : +14 % de volume musculaire contre +9 % couché (Maeo 2021)' },
      { exerciseId: 'developpe-incline-halteres', sets: 3, reps: '8-12' },
      { exerciseId: 'tirage-horizontal', sets: 3, reps: '8-12' },
      { exerciseId: 'developpe-militaire-halteres', sets: 2, reps: '8-12' },
      { exerciseId: 'curl-biceps-halteres', sets: 2, reps: '10-15' },
      { exerciseId: 'mollets-debout', sets: 2, reps: '10-15' },
    ],
  },
];

/** En phase de reprise, deux séries suffisent : le corps se réhabitue. */
export function setsForWeek(template: TemplateExercise, week: number): number {
  return week <= 2 ? Math.min(2, template.sets) : template.sets;
}

/** Nombre de répétitions par défaut : le bas de la fourchette. */
export function defaultReps(range: string): number {
  const low = parseInt(range, 10);
  return Number.isFinite(low) ? low : 10;
}

export function templateById(id: string | undefined): WorkoutTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Alterne A et B : la prochaine est celle qui n'a pas servi la dernière fois. */
export function nextTemplate(lastTemplateId: string | undefined): WorkoutTemplate {
  return lastTemplateId === 'A' ? TEMPLATES[1] : TEMPLATES[0];
}
