#!/usr/bin/env node
/**
 * Crée la « clé Garmin » depuis la maison, pour la synchro automatique.
 *
 * Garmin refuse les connexions complètes venant des serveurs de GitHub (429).
 * Ce script se connecte une fois depuis ton PC, où Garmin ne bloque pas, puis
 * copie la session obtenue, chiffrée avec le mot de passe Garmin, dans le
 * presse-papiers. Collée dans un secret du dépôt (GARMIN_SESSION pour la
 * version d'origine, ROSE_GARMIN_SESSION pour la version rose), elle permet à
 * GitHub de lire les activités sans jamais se connecter lui-même.
 *
 * Usage : double-clic sur « 3 - Creer une cle Garmin.bat », ou
 *   node scripts/garmin-cle.mjs [--pour moi|femme]
 * Les identifiants sont demandés à l'écran (le mot de passe reste masqué) ; ils
 * peuvent aussi venir de GARMIN_EMAIL et GARMIN_PASSWORD.
 */
import { execFileSync } from 'node:child_process';
import readline from 'node:readline';
import garminConnect from 'garmin-connect';
import { sealKey } from './lib/jetons.mjs';
import { cleanErrorMessage, loginWithRetry, watchSteps } from './garmin-sync.mjs';

const { GarminConnect } = garminConnect;

const PEOPLE = {
  moi: { secret: 'GARMIN_SESSION', password: 'GARMIN_PASSWORD', whose: 'C’est ta clé à toi.' },
  femme: { secret: 'ROSE_GARMIN_SESSION', password: 'ROSE_GARMIN_PASSWORD', whose: 'C’est la clé de ta femme (version rose).' },
};

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    })
  );
}

/** Saisie masquée : une étoile par caractère, sans jamais afficher le mot de passe. */
function askHidden(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((resolve) => {
    process.stdout.write(question);
    const input = process.stdin;
    let value = '';
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          input.setRawMode(false);
          input.pause();
          input.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') {
          process.stdout.write('\n');
          process.exit(1);
        }
        if (char === '\u0008' || char === '\u007f') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (char < ' ') continue;
        value += char;
        process.stdout.write('*');
      }
    };
    input.on('data', onData);
  });
}

/** Copie dans le presse-papiers (Windows, Mac ou Linux). Renvoie false si impossible. */
function copyToClipboard(text) {
  const tries =
    process.platform === 'win32'
      ? [['clip', []]]
      : process.platform === 'darwin'
        ? [['pbcopy', []]]
        : [
            ['wl-copy', []],
            ['xclip', ['-selection', 'clipboard']],
          ];
  for (const [command, args] of tries) {
    try {
      execFileSync(command, args, { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
      return true;
    } catch {
      /* outil absent : on essaie le suivant */
    }
  }
  return false;
}

async function main() {
  console.log('');
  console.log('Création de la clé Garmin');
  console.log('-------------------------');
  console.log('La connexion se fait depuis ce PC, où Garmin ne bloque pas.');
  console.log('');

  let pour = argValue('--pour');
  while (!PEOPLE[pour]) {
    const answer = await ask('Pour qui ?  1 = moi   2 = ma femme  : ');
    pour = answer === '1' ? 'moi' : answer === '2' ? 'femme' : undefined;
  }
  const person = PEOPLE[pour];

  const username = process.env.GARMIN_EMAIL || (await ask('Adresse e-mail du compte Garmin : '));
  const password = process.env.GARMIN_PASSWORD || (await askHidden('Mot de passe Garmin : '));
  if (!username || !password) {
    console.log('Adresse ou mot de passe vide : rien n’a été fait.');
    process.exit(1);
  }

  const gc = new GarminConnect({ username, password });
  const steps = watchSteps(gc);
  console.log('');
  console.log('Connexion à Garmin Connect...');
  try {
    await loginWithRetry(gc, { pauseMs: 60_000, tracker: steps });
    // Vérifie que la session ouvre bien le compte, sans rien afficher de ses activités.
    await gc.getActivities(0, 1);
  } catch (error) {
    console.log('');
    console.log(`Échec : ${cleanErrorMessage(error)}${steps.last ? `, étape ${steps.last}` : ''}`);
    console.log('');
    console.log('Vérifie l’adresse et le mot de passe, puis relance ce fichier.');
    console.log('Si la double authentification est activée sur ce compte Garmin, la clé ne peut pas être créée.');
    process.exit(1);
  }

  const key = sealKey(gc.exportToken(), password);
  const copied = copyToClipboard(key);

  console.log('Connecté. La clé est prête.');
  console.log('');
  if (copied) {
    console.log('Elle est copiée : tu n’as plus qu’à la coller.');
  } else {
    console.log('Copie-la (tout le texte entre les deux lignes) :');
    console.log('');
    console.log('----------');
    console.log(key);
    console.log('----------');
  }
  console.log('');
  console.log('Sur github.com, dans ton projet fitness-tracker :');
  console.log('  Settings, puis Secrets and variables, puis Actions, puis New repository secret');
  console.log(`  Name   : ${person.secret}`);
  console.log('  Secret : colle la clé (Ctrl+V), puis Add secret');
  console.log('');
  console.log(`${person.whose} Elle est chiffrée avec ce mot de passe Garmin :`);
  console.log(`le secret ${person.password} doit contenir exactement le même.`);
  console.log('Ne la colle nulle part ailleurs que dans ce secret.');
}

main().catch((error) => {
  console.error('');
  console.error('Échec :', cleanErrorMessage(error));
  process.exit(1);
});
