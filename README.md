# Fitness Tracker

Suivi de séances de musculation et de courses à pied, avec un coach de
recomposition corporelle (perdre du gras en gagnant du muscle) et un journal
alimentaire. PWA React + Vite + Zustand, sans serveur : toutes les données vivent
dans le `localStorage` du téléphone.

## Lancer en local

```bash
npm install
npm run dev
```

Le serveur écoute aussi sur le réseau local (`host: true`), donc l'app est joignable
depuis le téléphone via `http://<ip-du-pc>:5173`. Attention, iOS n'autorise
l'installation en PWA et le service worker qu'en HTTPS : pour une vraie installation
sur l'écran d'accueil, il faut passer par un hébergement.

## Déployer

Trois options sont configurées, aucune n'est obligatoire, elles font toutes du HTTPS
(indispensable pour installer la PWA sur iOS).

### GitHub Pages

Un workflow (`.github/workflows/deploy.yml`) construit et publie à chaque push sur
`master` ou `main`. Il faut l'activer une fois dans le dépôt, sous
`Settings > Pages`, en choisissant la source `GitHub Actions`.

Le site est alors servi depuis `https://<utilisateur>.github.io/<depot>/` et non
depuis la racine du domaine, ce qui demande deux précautions déjà en place :
le workflow passe `BASE_PATH` à Vite pour préfixer les chemins des ressources,
et le build copie `index.html` en `404.html`, seule façon pour GitHub Pages de
servir l'application sur une URL profonde comme `/historique`.

### Netlify ou Vercel

`netlify.toml` et `vercel.json` contiennent la règle de réécriture équivalente.
Il suffit de connecter le dépôt, la commande de build et le dossier de sortie
sont détectés automatiquement. Ces deux plateformes servent depuis la racine
d'un sous-domaine, donc `BASE_PATH` reste inutile.

## Scripts

- `npm run dev` : serveur de développement
- `npm run build` : vérification TypeScript puis build de production dans `dist/`
- `npm run lint` : vérification TypeScript seule (`tsc -b`, le tsconfig racine
  ne contenant aucun fichier, `tsc --noEmit` ne vérifierait rien)
- `npm run preview` : sert le build de production

## Les onglets

- **Coach** (accueil) : le plan du jour, les progrès et les cibles, détaillés plus bas
- **Repas** : journal alimentaire, calories et protéines restantes
- **Séance** : musculation, avec séries, charges, RPE et minuteur de repos
- **Course** : uniquement la course à pied
- **Cardio** : le reste, marche, marche inclinée, tapis, escaliers, elliptique
- **Historique** : séances terminées, progression, import Garmin et sauvegarde

La séparation course / cardio vient du type d'activité renvoyé par Garmin. Les
activités enregistrées avant cette séparation sont reclassées automatiquement
d'après leur libellé, au premier lancement.

## Coach et repas

Les règles viennent du rapport `reports/Recomposition corporelle synthèse scientifique.md`,
une synthèse de la littérature (méta-analyses, essais contrôlés, positions ACSM et ISSN).
La logique est isolée dans `src/coach/` :

- `plan.ts` : calories (Mifflin-St Jeor, facteur d'activité, séances), déficit
  plafonné (300, 500 ou 750 kcal, jamais plus d'un quart de la maintenance),
  protéines (2,2 g/kg en déficit, rapportées au poids visé en surpoids), tendance
  du poids lissée et bilan hebdomadaire qui propose des ajustements de 150 kcal
- `program.ts` : programme corps entier A/B, deux séries par exercice pendant
  les deux semaines de reprise
- `motivation.ts` : cinq piliers par jour (protéines, calories, bouger, sommeil,
  sans alcool), séries de jours réussis à 4 piliers sur 5, jalons
- `tips.ts` : un fait scientifique sourcé par jour

L'onglet Coach a trois volets. **Aujourd'hui** : séance suggérée à lancer en un
geste (préremplie avec les charges de la fois précédente), piliers du jour,
pesée du matin. **Progrès** : bilan de la semaine, courbe de poids avec sa
tendance, tour de taille, jalons. **Plan** : cibles chiffrées et leur calcul,
étapes du plan, programme, profil.

L'onglet Repas s'appuie sur une base d'environ 80 aliments courants (valeurs
moyennes CIQUAL et USDA, dans `src/data/foods.ts`), complétée par les aliments
saisis depuis une étiquette, les repas enregistrés et une saisie rapide. Quand
il manque des protéines, il propose les aliments qui en apportent le plus pour
le moins de calories.

Les données du coach sont stockées sous une clé à part
(`fitness-coach-storage`) et incluses dans la sauvegarde JSON.

## Import Garmin

L'onglet Historique accepte trois formats :

- `.tcx` et `.gpx` pour une activité isolée, exportée depuis sa page sur Garmin Connect
- `.csv` pour un export en masse depuis la liste des activités
- `.json` produit par le script de synchronisation décrit ci-dessous

Les activités déjà importées sont reconnues par leur identifiant d'origine
(`externalId`) et ne sont jamais ajoutées deux fois. Le format `.FIT` natif de
Garmin n'est pas géré côté app : il est binaire, et le script de synchronisation
rend sa lecture inutile.

## Script de synchronisation Garmin

`scripts/garmin-sync.mjs` se connecte à Garmin Connect, récupère les dernières
activités et écrit un fichier JSON à importer dans l'app. Contrairement aux
exports manuels, il rapatrie aussi les **séances de musculation avec leurs
séries, répétitions et charges**, que les formats TCX et CSV ne contiennent pas.

Les identifiants restent sur la machine : ils sont lus dans les variables
d'environnement `GARMIN_EMAIL` et `GARMIN_PASSWORD`, ou dans un fichier
`garmin.local.json` à la racine, ignoré par git au même titre que le jeton de
session mis en cache dans `.garmin-tokens/`.

```bash
node scripts/garmin-sync.mjs --limit 30
```

Options : `--limit` nombre d'activités à examiner, `--days` pour ne garder que
les N derniers jours, `--out` pour choisir le fichier de sortie.

### Récupération automatique par l'app

Avec `--publish`, le script écrit dans `public/garmin-data.json` puis pousse sur
le dépôt. GitHub reconstruit le site, et l'app lit ce fichier à chaque ouverture
pour ajouter les activités qu'elle ne connaît pas encore. Plus aucun fichier à
transférer vers le téléphone.

```bash
node scripts/garmin-sync.mjs --publish
```

L'opération est idempotente : l'ajout se fait par identifiant d'origine, donc
relire le même fichier ne crée jamais de doublon, et la bannière de confirmation
n'apparaît que lorsque quelque chose a réellement été ajouté.

**Ce fichier est public.** Le dépôt doit l'être pour que GitHub Pages fonctionne
gratuitement, donc les données publiées sont lisibles par qui connaît l'adresse.
Elles ne contiennent ni nom, ni trace GPS, uniquement des distances, durées,
fréquences cardiaques et charges. Pour l'éviter, il suffit de ne pas utiliser
`--publish` et de continuer à importer le fichier à la main.

Les exercices sont rapprochés du catalogue par leur nom ; ceux que Garmin nomme
autrement sont créés comme exercices personnalisés à l'import.

## Sauvegarde

Les données ne quittent jamais l'appareil. L'onglet Historique propose un export
et un import JSON, seul moyen de transférer l'historique d'un téléphone à un autre.
