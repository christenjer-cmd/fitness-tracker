/**
 * Chiffre les fichiers de données publiés avec la clé publique du verrou.
 *
 *   node scripts/chiffrer-donnees.mjs
 *       chiffre les fichiers encore en clair, dans public/ et public-rose/,
 *       là où un verrou.json existe. Sans verrou, ne fait rien : c'est ce que
 *       lance le déploiement, pour que le site ne serve jamais de données en
 *       clair une fois le verrou posé.
 *
 *   node scripts/chiffrer-donnees.mjs --verrou "FTV1.…"
 *       pose le verrou à partir du code affiché par l'app (Historique, carte
 *       « Mot de passe »), puis chiffre. Le code ne contient pas le mot de passe.
 *
 *   --public public-rose
 *       le verrou de la version rose (servie sous /rose/), qui a le sien.
 *
 *   --remplacer
 *       remplace un verrou déjà posé. Sans cette option, le script refuse :
 *       un code collé dans le mauvais dossier verrouillerait des données avec
 *       la clé d'une autre personne.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToVerrou, encryptDataFiles, readVerrou, VERROU_FILE } from './lib/chiffrement.mjs';

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIRS = ['public', 'public-rose'];

async function encryptIn(dirName) {
  const dir = path.join(projectRoot, dirName);
  const verrou = readVerrou(dir);
  if (!verrou) {
    console.log(`${dirName} : pas de verrou, les données restent telles quelles.`);
    return;
  }
  const done = await encryptDataFiles(dir, verrou);
  console.log(
    done.length > 0
      ? `${dirName} : chiffré ${done.join(', ')}.`
      : `${dirName} : toutes les données publiées sont déjà chiffrées.`
  );
}

async function main() {
  const argv = process.argv.slice(2);
  const codeIndex = argv.indexOf('--verrou');
  const dirIndex = argv.indexOf('--public');
  const dirName = dirIndex !== -1 ? argv[dirIndex + 1] : 'public';
  if (!PUBLIC_DIRS.includes(dirName)) {
    console.error(`Dossier inconnu : ${dirName}. Choix possibles : ${PUBLIC_DIRS.join(', ')}.`);
    process.exit(1);
  }

  if (codeIndex === -1) {
    // Filet de sécurité du déploiement : tous les dossiers publiés.
    for (const name of dirIndex !== -1 ? [dirName] : PUBLIC_DIRS) await encryptIn(name);
    return;
  }

  const verrou = codeToVerrou(argv[codeIndex + 1] ?? '');
  if (!verrou) {
    console.error('Code de verrou illisible : il doit commencer par FTV1. et être copié en entier.');
    process.exit(1);
  }
  const dir = path.join(projectRoot, dirName);
  const existing = readVerrou(dir);
  if (existing && existing.publicKey !== verrou.publicKey && !argv.includes('--remplacer')) {
    console.error(`Un autre verrou est déjà posé dans ${dirName}/${VERROU_FILE}.`);
    console.error("Vérifie que le code est le bon et le dossier aussi (--public public-rose pour la version rose).");
    console.error('Pour le remplacer quand même, ajoute --remplacer.');
    process.exit(1);
  }
  // Le même code vaut pour un seul dossier : une clé par personne.
  for (const other of PUBLIC_DIRS.filter((name) => name !== dirName)) {
    if (readVerrou(path.join(projectRoot, other))?.publicKey === verrou.publicKey) {
      console.error(`Ce code est déjà le verrou de ${other}/ : chaque version a le sien.`);
      process.exit(1);
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, VERROU_FILE), JSON.stringify(verrou, null, 2) + '\n', 'utf8');
  console.log(`Verrou posé dans ${dirName}/${VERROU_FILE}.`);
  await encryptIn(dirName);
}

main().catch((error) => {
  console.error('Échec du chiffrement :', error.message);
  process.exit(1);
});
