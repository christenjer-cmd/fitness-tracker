// Programmes d'entraînement du coach, un par version de l'app (voir variant.ts).
//
// Version d'origine : reprise en corps entier, deux séances A et B en alternance.
// Fondé sur la position ACSM 2026 et les méta-analyses citées dans le rapport :
// chaque muscle au moins deux fois par semaine, une dizaine de séries difficiles
// par muscle et par semaine, la plupart à 1 à 3 répétitions de l'échec, et des
// exercices qui étirent le muscle sous charge (Maeo 2021 et 2023).
//
// Version rose : renforcement général qui ménage genoux, dos et coudes, en
// quatre séances de moins d'une heure qui alternent corps entier et ciblage.
// - Genoux : renforcer quadriceps et muscles de la hanche réduit la douleur
//   fémoro-patellaire (méta-analyse Lack 2015, BJSM). Amplitude contrôlée
//   (squat sur banc, presse à 90°), fente arrière plutôt qu'avant, et
//   isométrie (chaise contre le mur), en général bien tolérée.
// - Dos : l'exercice est le premier traitement de la lombalgie chronique
//   (Cochrane, Hayden 2021). Gainage sans flexion répétée (bird dog, planche
//   latérale, dead bug, Pallof), charnière de hanche légère, rowing buste appuyé.
// - Coudes : prises neutres pour tirer et pousser, pas de barre droite ni de
//   barre au front, et travail excentrique des extenseurs du poignet,
//   recommandé contre l'épicondylite (revue Cullinane 2014).

import { IS_ROSE } from '../variant';

export interface TemplateExercise {
  exerciseId: string;
  sets: number;
  /** Fourchette de répétitions, ou de secondes si `seconds`. */
  reps: string;
  note?: string;
  /** Exercice tenu : la fourchette est en secondes. */
  seconds?: boolean;
  /** Répétitions par côté (jambe, bras). */
  perSide?: boolean;
}

export interface WorkoutTemplate {
  id: string;
  /** Repère court affiché dans la pastille de la séance. */
  badge: string;
  name: string;
  focus: string;
  exercises: TemplateExercise[];
}

const NEON_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'A',
    badge: 'A',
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
    badge: 'B',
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

const ROSE_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'F1',
    badge: '1',
    name: 'Corps entier 1',
    focus: 'Jambes, tirage, poussée, gainage',
    exercises: [
      { exerciseId: 'squat-gobelet-banc', sets: 3, reps: '10-12', note: 'Assieds-toi sur le banc à chaque répétition : profondeur maîtrisée, genoux dans l’axe des pieds' },
      { exerciseId: 'rowing-buste-appuye', sets: 3, reps: '10-12', note: 'Poitrine posée sur un banc incliné : le dos ne porte rien' },
      { exerciseId: 'developpe-halteres-prise-neutre', sets: 3, reps: '8-12', note: 'Paumes face à face : plus doux pour les coudes et les épaules' },
      { exerciseId: 'pont-fessier', sets: 3, reps: '12-15', note: 'Serre les fessiers 2 secondes en haut, sans creuser le dos' },
      { exerciseId: 'face-pull', sets: 2, reps: '12-15', note: 'Corde ou élastique, coudes hauts : épaules et posture' },
      { exerciseId: 'bird-dog', sets: 2, reps: '6-8', perSide: true, note: 'Lentement, 5 secondes tenues : le dos reste immobile' },
    ],
  },
  {
    id: 'G',
    badge: '2',
    name: 'Genoux et hanches',
    focus: 'Renforcer autour du genou sans le brusquer',
    exercises: [
      { exerciseId: 'presse-a-cuisses', sets: 3, reps: '10-15', note: 'Descends jusqu’à 90° au genou, pas plus bas pour commencer' },
      { exerciseId: 'step-up', sets: 3, reps: '8-10', perSide: true, note: 'Marche de 20 à 30 cm, pousse par le talon, redescends doucement' },
      { exerciseId: 'hip-thrust', sets: 3, reps: '10-12', note: 'Dos appuyé sur un banc ; à défaut, pont fessier lesté' },
      { exerciseId: 'leg-curl', sets: 2, reps: '10-15', note: 'Assis si possible' },
      { exerciseId: 'marche-laterale-elastique', sets: 2, reps: '12-15', perSide: true, note: 'Élastique au-dessus des genoux : garde-les alignés avec les pieds' },
      { exerciseId: 'chaise-murale', sets: 3, reps: '30-45', seconds: true, note: 'Genoux à 90° au plus, dos au mur : l’isométrie est souvent bien tolérée par les genoux sensibles' },
      { exerciseId: 'mollets-debout', sets: 2, reps: '12-15' },
    ],
  },
  {
    id: 'F2',
    badge: '3',
    name: 'Corps entier 2',
    focus: 'Charnière de hanche, tirage vertical, poussée',
    exercises: [
      { exerciseId: 'souleve-de-terre-roumain-halteres', sets: 3, reps: '8-12', note: 'Dos neutre, hanches vers l’arrière, haltères le long des cuisses : arrête-toi sous les genoux au début' },
      { exerciseId: 'tirage-vertical-prise-neutre', sets: 3, reps: '10-12', note: 'Poignée prise neutre : ménage les coudes' },
      { exerciseId: 'fente-arriere', sets: 2, reps: '8-10', perSide: true, note: 'En arrière plutôt qu’en avant : moins de contrainte sur le genou. Appui à une main si besoin' },
      { exerciseId: 'pompes-inclinees', sets: 3, reps: '8-12', note: 'Plus le banc est haut, plus c’est facile. Mains en prise neutre sur des haltères si les poignets tirent' },
      { exerciseId: 'elevation-laterale', sets: 2, reps: '12-15', note: 'Léger, sans élan, jusqu’à hauteur d’épaules' },
      { exerciseId: 'planche-laterale', sets: 2, reps: '20-30', seconds: true, perSide: true, note: 'Sur les genoux pour commencer, puis sur les pieds' },
    ],
  },
  {
    id: 'D',
    badge: '4',
    name: 'Dos, gainage et coudes',
    focus: 'Un tronc solide, des coudes et des épaules protégés',
    exercises: [
      { exerciseId: 'tirage-horizontal', sets: 3, reps: '10-12', note: 'Poignée triangle (prise neutre), buste droit, omoplates serrées' },
      { exerciseId: 'pull-through-poulie', sets: 3, reps: '12-15', note: 'Apprend la charnière de hanche sans charger le dos' },
      { exerciseId: 'hyperextension', sets: 2, reps: '10-12', note: 'Banc à 45°, amplitude confortable, sans cambrer en haut' },
      { exerciseId: 'dead-bug', sets: 2, reps: '6-8', perSide: true, note: 'Bas du dos collé au sol tout du long' },
      { exerciseId: 'pallof-press', sets: 2, reps: '10', perSide: true, note: 'Le tronc résiste à la rotation : il ne tourne pas' },
      { exerciseId: 'extension-poignet-excentrique', sets: 3, reps: '15', perSide: true, note: 'Haltère léger : remonte avec l’autre main, redescends en 3 à 4 secondes. Contre la douleur au coude' },
      { exerciseId: 'rotation-externe-elastique', sets: 2, reps: '12-15', perSide: true, note: 'Coude collé au corps, mouvement lent' },
    ],
  },
];

export const TEMPLATES: WorkoutTemplate[] = IS_ROSE ? ROSE_TEMPLATES : NEON_TEMPLATES;

/** Mouvements suivis pour mesurer la progression de force. */
export const KEY_LIFTS: string[] = IS_ROSE
  ? [
      'squat-gobelet-banc',
      'presse-a-cuisses',
      'hip-thrust',
      'souleve-de-terre-roumain-halteres',
      'rowing-buste-appuye',
      'tirage-vertical-prise-neutre',
      'tirage-horizontal',
      'developpe-halteres-prise-neutre',
    ]
  : [
      'squat',
      'presse-a-cuisses',
      'developpe-couche-halteres',
      'developpe-incline-halteres',
      'tirage-vertical',
      'tirage-horizontal',
      'souleve-de-terre-roumain',
      'developpe-militaire-halteres',
    ];

/**
 * Règle de la douleur, pour un programme qui ménage des articulations
 * fragiles (modèle de suivi de la douleur, Silbernagel 2007).
 */
export const PAIN_RULE: string | null = IS_ROSE
  ? 'Une gêne jusqu’à 3 sur 10 pendant l’effort est acceptable si elle est revenue à la normale le lendemain. Au-delà, allège la charge, réduis l’amplitude ou remplace l’exercice, et parles-en à un physio si elle persiste.'
  : null;

/** Durée visée d'une séance, échauffement compris. */
export const SESSION_LENGTH: string = IS_ROSE ? '45 à 55 min' : '50 à 60 min';

/** En phase de reprise, deux séries suffisent : le corps se réhabitue. */
export function setsForWeek(template: TemplateExercise, week: number): number {
  return week <= 2 ? Math.min(2, template.sets) : template.sets;
}

/** Nombre de répétitions par défaut : le bas de la fourchette. */
export function defaultReps(range: string): number {
  const low = parseInt(range, 10);
  return Number.isFinite(low) ? low : 10;
}

/** « 3 × 10-12 », « 2 × 8 par jambe », « 3 × 30-45 s ». */
export function formatPrescription(e: TemplateExercise, sets: number): string {
  const unit = e.seconds ? ' s' : '';
  return `${sets} × ${e.reps}${unit}${e.perSide ? ' par côté' : ''}`;
}

export function templateById(id: string | undefined): WorkoutTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Fait tourner les séances : la suivante est celle qui suit la dernière faite. */
export function nextTemplate(lastTemplateId: string | undefined): WorkoutTemplate {
  const index = TEMPLATES.findIndex((t) => t.id === lastTemplateId);
  return TEMPLATES[(index + 1) % TEMPLATES.length];
}
