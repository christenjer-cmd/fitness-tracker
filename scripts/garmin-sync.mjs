/**
 * Récupère les dernières activités de Garmin Connect et écrit un fichier JSON
 * à importer dans l'app (onglet Course, bloc « Importer depuis Garmin »).
 *
 * Les identifiants ne quittent jamais cette machine : ils sont lus dans des
 * variables d'environnement ou dans garmin.local.json, fichier ignoré par git.
 * Après la première connexion, un jeton est mis en cache pour éviter de se
 * reconnecter à chaque exécution.
 *
 * Le fichier contient aussi, jour par jour, les pas, la durée de sommeil et
 * le poids, que l'onglet Coach utilise.
 *
 * Tout fichier écrit dans public/ part sur un dépôt public. Si un verrou est
 * posé (public/verrou.json, créé depuis l'app), le fichier y est chiffré :
 * seule l'app, avec le mot de passe, peut le relire, et les données de santé
 * peuvent donc y figurer. Sans verrou, elles n'y sont ajoutées que si --sante
 * est demandé explicitement.
 *
 * Usage :
 *   node scripts/garmin-sync.mjs
 *   node scripts/garmin-sync.mjs --limit 50 --out mes-activites.json
 *   node scripts/garmin-sync.mjs --publish
 *   node scripts/garmin-sync.mjs --out public/garmin-recent.json --exiger-verrou
 *       (ce que lance GitHub toutes les quelques heures)
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// garmin-connect est un module CommonJS : selon la version de Node, l'import
// nommé échoue. L'import par défaut fonctionne partout.
import garminConnect from 'garmin-connect';
import { readVerrou, writeEncrypted } from './lib/chiffrement.mjs';
import { openKey, openTokens, sealTokens } from './lib/jetons.mjs';

const { GarminConnect } = garminConnect;

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN_DIR = path.join(projectRoot, '.garmin-tokens');
const CREDENTIALS_FILE = path.join(projectRoot, 'garmin.local.json');
const PUBLIC_DIR = path.join(projectRoot, 'public');
// Dossiers publiés sur le site : celui de la version d'origine et celui de la
// version rose (servi sous /rose/). Chacun a son propre verrou.
const PUBLIC_DIRS = [PUBLIC_DIR, path.join(projectRoot, 'public-rose')];

/* ---------- arguments ---------- */

function parseArgs(argv) {
  const args = {
    limit: 30,
    out: path.join(projectRoot, 'garmin-export.json'),
    days: 0,
    publish: false,
    sante: false,
    sansSante: false,
    joursSante: 14,
    exigerVerrou: false,
    jetons: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const next = () => argv[++i];
    if (argv[i] === '--limit') args.limit = Number(next());
    else if (argv[i] === '--out') args.out = path.resolve(process.cwd(), next());
    else if (argv[i] === '--days') args.days = Number(next());
    else if (argv[i] === '--publish') args.publish = true;
    else if (argv[i] === '--sante') args.sante = true;
    else if (argv[i] === '--sans-sante') args.sansSante = true;
    else if (argv[i] === '--jours-sante') args.joursSante = Number(next());
    else if (argv[i] === '--exiger-verrou') args.exigerVerrou = true;
    else if (argv[i] === '--jetons') args.jetons = path.resolve(process.cwd(), next());
    else if (argv[i] === '--help') args.help = true;
  }
  // En mode publication, le fichier va dans public/ pour être servi par le site.
  if (args.publish && !argv.includes('--out')) {
    args.out = path.join(projectRoot, 'public', 'garmin-data.json');
  }
  return args;
}

/* ---------- identifiants ---------- */

function readCredentials() {
  const fromEnv = {
    username: process.env.GARMIN_EMAIL,
    password: process.env.GARMIN_PASSWORD,
  };
  if (fromEnv.username && fromEnv.password) return fromEnv;

  if (fs.existsSync(CREDENTIALS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf8'));
    // Le fichier est livré avec des valeurs d'exemple : mieux vaut le dire
    // clairement que de laisser Garmin répondre « identifiants invalides ».
    const stillPlaceholder =
      /exemple\.com$/i.test(raw.email ?? '') || /^ton-mot-de-passe$/i.test(raw.password ?? '');
    if (stillPlaceholder) {
      console.error(
        [
          `Le fichier ${path.basename(CREDENTIALS_FILE)} contient encore les valeurs d'exemple.`,
          '',
          'Ouvre-le et remplace :',
          '  "email"    par ton adresse de connexion Garmin Connect',
          '  "password" par ton mot de passe Garmin Connect',
        ].join('\n')
      );
      process.exit(1);
    }
    if (raw.email && raw.password) return { username: raw.email, password: raw.password };
  }

  console.error(
    [
      'Identifiants Garmin introuvables.',
      '',
      'Crée un fichier garmin.local.json à la racine du projet, avec ce contenu :',
      '',
      '  {',
      '    "email": "ton.adresse@exemple.com",',
      '    "password": "ton-mot-de-passe"',
      '  }',
      '',
      'Ce fichier est ignoré par git, il ne partira jamais sur GitHub.',
    ].join('\n')
  );
  process.exit(1);
}

/* ---------- classement des activités ---------- */

// Tout ce qui se mesure en distance ou en durée, hors musculation.
const RUN_TYPES = /^(running|trail_running|treadmill_running|track_running|virtual_run|indoor_running|walking|hiking|casual_walking|speed_walking|indoor_walking|elliptical|stair_climbing|indoor_cardio|cycling|indoor_cycling|virtual_ride)$/;
// Le cardio se compte à part : allure et ressenti n'ont rien à voir avec la course.
const CARDIO_TYPES = /^(walking|hiking|casual_walking|speed_walking|indoor_walking|elliptical|stair_climbing|indoor_cardio|cycling|indoor_cycling|virtual_ride)$/;
const STRENGTH_TYPES = /^(strength_training|indoor_cardio|fitness_equipment|pilates|yoga)$/;

// Garmin nomme les exercices en majuscules techniques : on rend ça lisible.
const EXERCISE_LABELS = {
  BENCH_PRESS: 'Développé couché barre',
  BARBELL_BENCH_PRESS: 'Développé couché barre',
  DUMBBELL_BENCH_PRESS: 'Développé couché haltères',
  INCLINE_BENCH_PRESS: 'Développé incliné barre',
  SQUAT: 'Squat barre',
  BARBELL_BACK_SQUAT: 'Squat barre',
  FRONT_SQUAT: 'Squat avant',
  DEADLIFT: 'Soulevé de terre',
  BARBELL_DEADLIFT: 'Soulevé de terre',
  ROMANIAN_DEADLIFT: 'Soulevé de terre roumain',
  SHOULDER_PRESS: 'Développé militaire',
  OVERHEAD_PRESS: 'Développé militaire',
  LATERAL_RAISE: 'Élévations latérales',
  ROW: 'Rowing barre',
  BARBELL_ROW: 'Rowing barre',
  PULL_UP: 'Tractions',
  CHIN_UP: 'Tractions supination',
  LAT_PULLDOWN: 'Tirage vertical',
  PUSH_UP: 'Pompes',
  TRICEPS_EXTENSION: 'Extension triceps',
  CURL: 'Curl biceps',
  BICEPS_CURL: 'Curl biceps',
  HAMMER_CURL: 'Curl marteau',
  LUNGE: 'Fentes',
  LEG_PRESS: 'Presse à cuisses',
  LEG_CURL: 'Leg curl',
  LEG_EXTENSION: 'Leg extension',
  CALF_RAISE: 'Mollets debout',
  PLANK: 'Gainage',
  CRUNCH: 'Crunch',
  HIP_THRUST: 'Hip thrust',
  DIP: 'Dips',
};

function prettifyExercise(raw) {
  // La montre devine le mouvement et se trompe souvent. Autant l'annoncer
  // clairement plutôt que d'afficher le « UNKNOWN » brut de Garmin.
  if (!raw || raw === 'UNKNOWN') return 'Exercice non identifié';
  if (EXERCISE_LABELS[raw]) return EXERCISE_LABELS[raw];
  const words = raw.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function localDate(iso) {
  // startTimeLocal arrive au format "2026-08-13 07:12:05", déjà en heure locale.
  return String(iso).slice(0, 10);
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/* ---------- transformation ---------- */

export function toRun(activity) {
  const distanceKm = (activity.distance ?? 0) / 1000;
  const durationMin = (activity.duration ?? 0) / 60;
  const typeKey = activity.activityType?.typeKey ?? '';
  const sport = CARDIO_TYPES.test(typeKey) ? 'cardio' : 'course';
  // Un escalier ou un vélo d'appartement ne produit pas toujours de distance :
  // en cardio, la durée suffit. Une course sans distance reste inexploitable.
  if (durationMin <= 0) return null;
  if (sport === 'course' && distanceKm <= 0) return null;
  return {
    externalId: `garmin:${activity.activityId}`,
    date: localDate(activity.startTimeLocal),
    sport,
    distanceKm: round(distanceKm, 2),
    durationMin: round(durationMin, 1),
    avgHeartRate: activity.averageHR ? Math.round(activity.averageHR) : undefined,
    notes: activity.activityName || undefined,
    ...(sport === 'course' ? bestEfforts(activity) : {}),
  };
}

/**
 * Meilleurs passages chronométrés par la montre au cours d'une course (en
 * secondes), quand Garmin les fournit : ils font les records 1 km, 5 km, 10 km.
 */
const SPLITS = { fastestSplit_1000: '1k', fastestSplit_5000: '5k', fastestSplit_10000: '10k', fastestSplit_21098: 'semi' };

export function bestEfforts(activity) {
  const efforts = {};
  for (const [field, key] of Object.entries(SPLITS)) {
    const seconds = Number(activity[field]);
    if (Number.isFinite(seconds) && seconds > 0) efforts[key] = round(seconds, 1);
  }
  return Object.keys(efforts).length > 0 ? { bestEfforts: efforts } : {};
}

export function toWorkout(activity, exerciseSets) {
  // Les séries de repos ne nous intéressent pas.
  const active = (exerciseSets ?? []).filter((s) => s.setType === 'ACTIVE');
  if (active.length === 0) return null;

  // Regroupe les séries consécutives portant sur le même exercice.
  const exercises = [];
  for (const set of active) {
    const raw = set.exercises?.[0]?.name || set.exercises?.[0]?.category;
    const name = prettifyExercise(raw);
    const reps = set.repetitionCount ?? 0;
    // Garmin stocke la charge en grammes.
    const weightKg = set.weight ? round(set.weight / 1000, 1) : 0;

    const last = exercises[exercises.length - 1];
    if (last && last.name === name) last.sets.push({ reps, weightKg });
    else exercises.push({ name, sets: [{ reps, weightKg }] });
  }

  const startedAt = new Date(String(activity.startTimeLocal).replace(' ', 'T'));
  const finishedAt = new Date(startedAt.getTime() + (activity.duration ?? 0) * 1000);

  return {
    externalId: `garmin:${activity.activityId}`,
    date: localDate(activity.startTimeLocal),
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    notes: activity.activityName || undefined,
    exercises,
  };
}

/* ---------- pas, sommeil et poids du jour ---------- */

function isoDay(date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

/**
 * Une ligne par jour : { date, steps?, sleepMinutes?, weightKg? }.
 * Le sommeil d'une date est celui de la nuit qui se termine ce matin-là,
 * c'est la convention de Garmin. Un jour sans aucune mesure est omis.
 */
export async function fetchDailyMetrics(gc, days) {
  const api = 'https://connectapi.garmin.com';
  const today = new Date();
  const dates = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(isoDay(d));
  }
  const byDate = new Map(dates.map((date) => [date, { date }]));
  const problems = [];

  // Les pas d'une période entière arrivent en une seule requête.
  try {
    const list = await gc.get(
      `${api}/usersummary-service/stats/steps/daily/${dates[0]}/${dates[dates.length - 1]}`
    );
    for (const day of list ?? []) {
      const row = byDate.get(day.calendarDate);
      if (row && typeof day.totalSteps === 'number' && day.totalSteps > 0) row.steps = day.totalSteps;
    }
  } catch (e) {
    problems.push(`pas : ${cleanErrorMessage(e)}`);
  }

  for (const date of dates) {
    const row = byDate.get(date);
    try {
      const sleep = await gc.get(`${api}/sleep-service/sleep/dailySleepData`, {
        params: { date },
      });
      const seconds = sleep?.dailySleepDTO?.sleepTimeSeconds;
      if (typeof seconds === 'number' && seconds > 0) row.sleepMinutes = Math.round(seconds / 60);
    } catch (e) {
      if (problems.length < 5) problems.push(`sommeil du ${date} : ${cleanErrorMessage(e)}`);
    }
    try {
      const weight = await gc.get(`${api}/weight-service/weight/dayview/${date}`);
      const list = weight?.dateWeightList ?? [];
      // Garmin stocke le poids en grammes. On garde la première pesée du jour,
      // celle du matin, la plus comparable d'un jour à l'autre.
      const sorted = [...list].sort((a, b) => (a.date ?? 0) - (b.date ?? 0));
      const grams = sorted[0]?.weight;
      if (typeof grams === 'number' && grams > 0) row.weightKg = round(grams / 1000, 1);
    } catch (e) {
      if (problems.length < 5) problems.push(`poids du ${date} : ${cleanErrorMessage(e)}`);
    }
  }

  const daily = [...byDate.values()].filter(
    (r) => r.steps !== undefined || r.sleepMinutes !== undefined || r.weightKg !== undefined
  );
  return { daily, problems };
}

/* ---------- erreurs lisibles ---------- */

// Garmin répond parfois par une page HTML complète. Brute, elle noie la console
// sous des milliers de caractères et masque l'information utile.
export function cleanErrorMessage(error) {
  const raw = String(error?.message ?? error ?? 'erreur inconnue');
  const withoutHtml = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const status = raw.match(/\((\d{3})\)/)?.[1];
  const short = withoutHtml.length > 180 ? `${withoutHtml.slice(0, 180)}...` : withoutHtml;
  if (status === '401' || status === '403') return `refus d'authentification (${status})`;
  if (status === '429') return 'trop de requêtes, Garmin demande de patienter (429)';
  if (status) return `Garmin a répondu ${status} : ${short}`;
  return short;
}

/* ---------- publication vers GitHub ---------- */

// Dépose le fichier sur le dépôt : GitHub reconstruit le site, et l'app va
// ensuite lire les données toute seule à son ouverture.
const git = (...gitArgs) =>
  execFileSync('git', gitArgs, { cwd: projectRoot, encoding: 'utf8', stdio: 'pipe' });

/**
 * Remet le dossier à jour avant de publier : sinon GitHub refuse l'envoi dès
 * que le dépôt a avancé, et le verrou posé depuis l'app ne serait pas connu.
 */
export function updateFromGitHub() {
  try {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
    git('pull', '--ff-only', 'origin', branch);
    return true;
  } catch (error) {
    console.error('');
    console.error('Impossible de mettre le dossier à jour depuis GitHub :');
    console.error(`  ${String(error.stderr || error.message).trim().split('\n')[0]}`);
    console.error('Le dossier a probablement des modifications locales. Rien n\'a été publié.');
    return false;
  }
}

export function publishToGitHub(filePath) {
  const relative = path.relative(projectRoot, filePath).split(path.sep).join('/');

  const pending = git('status', '--porcelain', '--', relative).trim();
  if (!pending) {
    console.log('Aucun changement à publier, les données en ligne sont déjà à jour.');
    return;
  }

  console.log('Publication sur GitHub...');
  git('add', '--', relative);
  git('commit', '-m', `Données Garmin du ${new Date().toISOString().slice(0, 10)}`);
  git('push', 'origin', 'HEAD');
  console.log('Publié. Le site se reconstruit, compte une à deux minutes.');
  console.log("Ouvre ensuite l'app sur ton téléphone, les activités arriveront seules.");
}

/* ---------- connexion ---------- */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Retient l'adresse de la dernière requête envoyée à Garmin (sans ses
 * paramètres, qui peuvent contenir un ticket) : en cas de refus, on sait quelle
 * étape a bloqué, connexion ou renouvellement de la session.
 */
export function watchSteps(gc) {
  const tracker = { last: '' };
  gc.client?.client?.interceptors?.request?.use?.((config) => {
    try {
      const url = new URL(config.url, config.baseURL);
      tracker.last = url.host + url.pathname;
    } catch {
      /* adresse illisible : on garde la précédente */
    }
    return config;
  });
  return tracker;
}

let steps = { last: '' };

/** Message d'erreur court, avec l'étape refusée quand on la connaît. */
function describeFailure(error) {
  return steps.last ? `${cleanErrorMessage(error)}, étape ${steps.last}` : cleanErrorMessage(error);
}

/**
 * Garmin limite les connexions complètes (429), surtout depuis les serveurs de
 * GitHub. Une limite passagère se lève souvent en quelques minutes : on retente
 * une fois, après une pause, avant d'abandonner jusqu'au passage suivant.
 */
export async function loginWithRetry(gc, { pauseMs = 120_000, tracker = steps } = {}) {
  try {
    await gc.login();
  } catch (error) {
    if (!/\(429\)/.test(String(error?.message ?? error))) throw error;
    const where = tracker.last ? `, étape ${tracker.last}` : '';
    console.log(`Garmin limite les connexions (429${where}), nouvel essai dans ${Math.round(pauseMs / 60000)} min...`);
    await sleep(pauseMs);
    await gc.login();
  }
}

/* ---------- programme principal ---------- */

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      [
        'node scripts/garmin-sync.mjs [options]',
        '',
        '  --publish       dépose les données sur GitHub, pour que l\'app les récupère seule',
        '  --limit <n>     nombre d\'activités à examiner (30 par défaut)',
        '  --days <n>      ne garder que les n derniers jours',
        '  --out <fichier> chemin du fichier de sortie',
        '  --exiger-verrou ne rien écrire dans public/ sans mot de passe posé',
        '  --jetons <fichier> session Garmin chiffrée, gardée d\'un passage à l\'autre',
        '                  (clé tirée de GARMIN_PASSWORD : pour la synchro automatique)',
        '',
        '  Pas, sommeil et poids (onglet Coach) :',
        '  --jours-sante <n>  nombre de jours à récupérer (14 par défaut)',
        '  --sante            les inclure en clair dans public/ même sans mot de passe',
        '  --sans-sante       ne pas les récupérer du tout',
      ].join('\n')
    );
    return;
  }

  // Le fichier part-il sur le site public ? Si oui, chiffré avec le verrou de
  // son dossier dès qu'il existe.
  const publicDir = PUBLIC_DIRS.find((dir) => path.resolve(args.out).startsWith(dir + path.sep));
  const intoPublic = !!publicDir;
  if (args.publish && !updateFromGitHub()) process.exit(1);
  const verrou = publicDir ? readVerrou(publicDir) : null;
  if (intoPublic && !verrou && args.exigerVerrou) {
    console.log(`Pas de verrou (${path.relative(projectRoot, publicDir)}/verrou.json) : rien n'est publié en clair.`);
    console.log("Choisis d'abord un mot de passe dans l'app, onglet Historique.");
    return;
  }

  const credentials = readCredentials();
  const gc = new GarminConnect(credentials);
  steps = watchSteps(gc);

  // Sessions déjà ouvertes, essayées avant toute connexion complète (c'est la
  // connexion que Garmin limite), de la plus récente à la plus ancienne.
  const sessions = [];
  if (args.jetons) {
    const cached = openTokens(args.jetons, credentials.password);
    if (cached) sessions.push({ label: 'gardée au passage précédent', tokens: cached });
    // Clé créée depuis la maison (scripts/garmin-cle.mjs), rangée dans un secret.
    if (process.env.GARMIN_SESSION) {
      const fromKey = openKey(process.env.GARMIN_SESSION, credentials.password);
      if (fromKey) sessions.push({ label: 'clé créée depuis la maison', tokens: fromKey });
      else {
        console.log('Clé Garmin (secret GARMIN_SESSION) illisible : collage incomplet, ou mot de passe');
        console.log('Garmin différent de celui qui a servi à la créer.');
      }
    }
  } else if (fs.existsSync(TOKEN_DIR)) {
    sessions.push({ label: 'jeton du dossier', fromDir: true });
  }

  console.log(`Récupération des ${args.limit} dernières activités...`);
  let activities;
  for (const session of sessions) {
    try {
      if (session.fromDir) gc.loadTokenByFile(TOKEN_DIR);
      else gc.loadToken(session.tokens.oauth1, session.tokens.oauth2);
      activities = await gc.getActivities(0, args.limit);
      console.log(`Session Garmin réutilisée (${session.label}) : pas de nouvelle connexion.`);
      break;
    } catch (error) {
      console.log(`Session Garmin refusée (${session.label}) : ${describeFailure(error)}.`);
    }
  }

  if (!activities) {
    if (sessions.length === 0) console.log('Aucune session Garmin gardée : connexion complète.');
    if (!args.jetons) fs.rmSync(TOKEN_DIR, { recursive: true, force: true });
    console.log('Connexion à Garmin Connect...');
    await loginWithRetry(gc);
    // Avec --jetons, la session est gardée chiffrée en fin de passage, pas ici :
    // deux comptes peuvent se suivre sur la même machine.
    if (!args.jetons) {
      fs.mkdirSync(TOKEN_DIR, { recursive: true });
      gc.exportTokenToFile(TOKEN_DIR);
      console.log('Connecté, jeton mis en cache.');
    } else {
      console.log('Connecté.');
    }
    activities = await gc.getActivities(0, args.limit);
  }

  if (args.days > 0) {
    const floor = Date.now() - args.days * 86400000;
    activities = activities.filter((a) => new Date(String(a.startTimeLocal).replace(' ', 'T')).getTime() >= floor);
  }

  const runs = [];
  const workouts = [];
  const ignored = [];

  for (const activity of activities) {
    const typeKey = activity.activityType?.typeKey ?? '';

    if (RUN_TYPES.test(typeKey)) {
      const run = toRun(activity);
      if (run) runs.push(run);
      else ignored.push(`${activity.activityId} (${typeKey}, distance ou durée nulle)`);
      continue;
    }

    if (STRENGTH_TYPES.test(typeKey)) {
      let sets = [];
      try {
        const detail = await gc.get(
          // L'API vit sur connectapi.garmin.com ; connect.garmin.com sert le site web
          // et répond 404 sur ces chemins.
          `https://connectapi.garmin.com/activity-service/activity/${activity.activityId}/exerciseSets`
        );
        sets = detail?.exerciseSets ?? [];
      } catch (e) {
        ignored.push(`${activity.activityId} (${typeKey}, séries illisibles : ${cleanErrorMessage(e)})`);
        continue;
      }
      const workout = toWorkout(activity, sets);
      if (workout) workouts.push(workout);
      else ignored.push(`${activity.activityId} (${typeKey}, aucune série enregistrée)`);
      continue;
    }

    ignored.push(`${activity.activityId} (${typeKey || 'type inconnu'}, non pris en charge)`);
  }

  // Données de santé : dans un fichier local ou chiffré, jamais dans un fichier
  // public en clair sans accord explicite.
  const wantDaily = !args.sansSante && (!intoPublic || !!verrou || args.sante);
  let daily = [];
  if (wantDaily && args.joursSante > 0) {
    console.log(`Récupération des pas, du sommeil et du poids des ${args.joursSante} derniers jours...`);
    const result = await fetchDailyMetrics(gc, args.joursSante);
    daily = result.daily;
    result.problems.forEach((line) => console.log(`  (non récupéré) ${line}`));
  }

  const payload = {
    source: 'garmin-sync',
    generatedAt: new Date().toISOString(),
    runs,
    workouts,
    ...(daily.length > 0 ? { daily } : {}),
  };

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  if (verrou) await writeEncrypted(args.out, payload, verrou);
  else fs.writeFileSync(args.out, JSON.stringify(payload, null, 2), 'utf8');

  // Garde la session (renouvelée si besoin pendant le passage) pour le suivant.
  if (args.jetons) {
    sealTokens(args.jetons, gc.exportToken(), credentials.password);
    console.log('Session Garmin gardée, chiffrée, pour le prochain passage.');
  }

  console.log('');
  console.log(`${runs.length} course(s) et ${workouts.length} séance(s) de musculation.`);
  if (daily.length > 0) {
    const counts = {
      steps: daily.filter((d) => d.steps !== undefined).length,
      sleep: daily.filter((d) => d.sleepMinutes !== undefined).length,
      weight: daily.filter((d) => d.weightKg !== undefined).length,
    };
    console.log(
      `Santé : ${counts.steps} jour(s) avec des pas, ${counts.sleep} avec le sommeil, ${counts.weight} avec une pesée.`
    );
  }
  if (verrou) {
    console.log('Fichier chiffré : seule l\'app, avec ton mot de passe, peut le lire.');
  } else if (intoPublic && args.sante && daily.length > 0) {
    console.log('');
    console.log('ATTENTION : pas, sommeil et poids sont dans le fichier publié, en clair.');
    console.log('Le dépôt est public : n\'importe qui connaissant l\'adresse peut les lire.');
  } else if (intoPublic && !args.sansSante) {
    console.log('');
    console.log('Pas, sommeil et poids non publiés : le dépôt est public et aucun mot de passe');
    console.log("n'est encore posé. Choisis-en un dans l'app (onglet Historique) pour les inclure.");
  }
  if (ignored.length > 0 && process.env.CI) {
    // Sur GitHub, le journal d'exécution est public : pas de détail par activité.
    console.log(`${ignored.length} activité(s) ignorée(s).`);
  } else if (ignored.length > 0) {
    console.log(`${ignored.length} activité(s) ignorée(s) :`);
    ignored.slice(0, 10).forEach((line) => console.log(`  - ${line}`));
    if (ignored.length > 10) console.log(`  ... et ${ignored.length - 10} autres`);
  }
  console.log('');
  console.log(`Fichier écrit : ${args.out}`);

  if (args.publish) {
    publishToGitHub(args.out);
  } else if (!process.env.CI) {
    console.log("Importe-le dans l'app, onglet Course, bloc « Importer depuis Garmin ».");
    console.log('Ou relance avec --publish pour que l\'app les reçoive toute seule.');
  }
}

// N'exécute la synchronisation que si le fichier est lancé directement,
// pour pouvoir importer les fonctions de transformation dans les tests.
const executedDirectly =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (executedDirectly) main().catch((error) => {
  console.error('');
  console.error('Échec :', describeFailure(error));
  console.error('');
  if (/\(429\)/.test(String(error?.message ?? error))) {
    console.error('Garmin limite les connexions : identifiants acceptés, mais trop de demandes.');
    console.error('Rien à corriger, il suffit de réessayer plus tard. La synchro automatique');
    console.error('retente toute seule au passage suivant.');
  } else {
    console.error('Pistes : mot de passe incorrect, double authentification activée sur le');
    console.error('compte, ou Garmin a modifié sa procédure de connexion. Supprime le dossier');
    console.error('.garmin-tokens et relance pour forcer une nouvelle connexion.');
  }
  process.exit(1);
});
