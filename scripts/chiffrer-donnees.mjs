/**
 * Chiffre les fichiers de données publiés (public/garmin-data.json,
 * public/carnet-notes.json) avec la clé publique du verrou.
 *
 *   node scripts/chiffrer-donnees.mjs
 *       chiffre les fichiers encore en clair, si public/verrou.json existe.
 *       Sans verrou, ne fait rien : c'est ce que lance le déploiement, pour que
 *       le site ne serve jamais de données en clair une fois le verrou posé.
 *
 *   node scripts/chiffrer-donnees.mjs --verrou "FTV1.…"
 *       pose le verrou à partir du code affiché par l'app (Historique, carte
 *       « Mot de passe »), puis chiffre. Le code ne contient pas le mot de passe.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToVerrou, encryptDataFiles, readVerrou, VERROU_FILE } from './lib/chiffrement.mjs';

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(projectRoot, 'public');

async function main() {
  const argv = process.argv.slice(2);
  const codeIndex = argv.indexOf('--verrou');

  if (codeIndex !== -1) {
    const verrou = codeToVerrou(argv[codeIndex + 1] ?? '');
    if (!verrou) {
      console.error('Code de verrou illisible : il doit commencer par FTV1. et être copié en entier.');
      process.exit(1);
    }
    fs.writeFileSync(path.join(publicDir, VERROU_FILE), JSON.stringify(verrou, null, 2) + '\n', 'utf8');
    console.log(`Verrou posé dans public/${VERROU_FILE}.`);
  }

  const verrou = readVerrou(publicDir);
  if (!verrou) {
    console.log('Pas de verrou : les données restent telles quelles.');
    return;
  }
  const done = await encryptDataFiles(publicDir, verrou);
  console.log(done.length > 0 ? `Chiffré : ${done.join(', ')}.` : 'Toutes les données publiées sont déjà chiffrées.');
}

main().catch((error) => {
  console.error('Échec du chiffrement :', error.message);
  process.exit(1);
});
