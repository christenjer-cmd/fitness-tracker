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
  et peut suggérer une pause diète (faim forte ou énergie basse toute la semaine,
  force en baisse) ; la pause diète remet les calories à maintenance pour une ou
  deux semaines
- `program.ts` : programme corps entier A/B, deux séries par exercice pendant
  les deux semaines de reprise
- `strength.ts` : double progression (répétitions puis charge, +2,5 kg ou +2 kg
  aux haltères dès que le haut de la fourchette est atteint partout), force
  estimée par la formule d'Epley et tendance sur 14 jours des exercices de base
- `motivation.ts` : cinq piliers par jour (protéines, calories, bouger, sommeil,
  sans alcool), séries de jours réussis à 4 piliers sur 5, jalons ; les pas
  (8 000) et le sommeil (7 h) de la montre valident « Bouger » et « Sommeil »
- `monthly.ts` : bilan toutes les 4 semaines (poids, taille, force, séances,
  jours réussis, protéines)
- `dayPlans.ts` : quatre journées types recalculées sur les cibles de calories
  et de protéines
- `photos.ts` : photos de progression dans IndexedDB, réduites à 1080 pixels
- `calendar.ts` : fichier agenda `.ics` des séances (alarme 30 min avant), de la
  pesée, du bilan mensuel et de la sauvegarde
- `openFoodFacts.ts` : fiche produit à partir d'un code-barres ; seul le code
  part sur le réseau
- `tips.ts` : un fait scientifique sourcé par jour

L'onglet Coach a trois volets. **Aujourd'hui** : séance suggérée à lancer en un
geste (charges et répétitions préremplies selon la progression), piliers du
jour, ressenti (faim et énergie de 1 à 5), créatine en option, pesée du matin,
bilan du mois, rappel de sauvegarde. **Progrès** : bilan de la semaine, bilan
mensuel, courbe de poids avec sa tendance, tour de taille, force, photos avec
comparaison côte à côte, jalons. **Plan** : cibles chiffrées et leur calcul,
pause diète, étapes du plan, programme, rappels agenda, créatine, profil.

L'onglet Repas s'appuie sur une base d'environ 80 aliments courants (valeurs
moyennes CIQUAL et USDA, dans `src/data/foods.ts`), complétée par les aliments
saisis depuis une étiquette, les produits scannés (Open Food Facts, lecteur
natif du navigateur ou ZXing chargé à la demande), les repas enregistrés, une
saisie rapide et quatre journées types. Quand il manque des protéines, il
propose les aliments qui en apportent le plus pour le moins de calories.

Les données du coach sont stockées sous une clé à part
(`fitness-coach-storage`), les photos dans IndexedDB (`fitness-photos`) ; tout
est inclus dans la sauvegarde JSON, photos comprises si on le souhaite.

## Import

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

Le fichier contient aussi les **pas, la durée de sommeil et le poids** des 14
derniers jours (`--jours-sante` pour changer la durée, `--sans-sante` pour s'en
passer). À l'import, ils valident les piliers « Bouger » et « Sommeil » de
l'onglet Coach, et les pesées de la balance Garmin s'ajoutent à la courbe (une
pesée saisie à la main le même jour reste prioritaire).

### Récupération automatique par l'app

Avec `--publish`, le script écrit dans `public/garmin-data.json` puis pousse sur
le dépôt. GitHub reconstruit le site, et l'app lit ce fichier à chaque ouverture
pour ajouter les activités qu'elle ne connaît pas encore. Plus aucun fichier à
transférer vers le téléphone. Le carnet repris du téléphone emprunte le même
chemin, dans son propre fichier (`public/carnet-notes.json`), que ce script ne
touche pas.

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

Pas, sommeil et poids sont des données de santé : avec `--publish`, ils ne sont
**pas** ajoutés au fichier public, sauf si `--sante` est demandé explicitement.
Sans `--sante`, lance le script sans `--publish` et importe le fichier
`garmin-export.json` dans l'onglet Historique.

Les exercices sont rapprochés du catalogue par leur nom ; ceux que Garmin nomme
autrement sont créés comme exercices personnalisés à l'import.

## Reprise des notes prises au téléphone

Avant l'app, les séances étaient notées à la main dans l'application Notes.
`scripts/import/notes-to-json.mjs` convertit ce carnet en fichier de
synchronisation `.json`, importable depuis l'onglet Historique :

```bash
node scripts/import/notes-to-json.mjs
```

Il attend le carnet dans `scripts/import/notes-telephone.txt` (ignoré par git :
le texte brut reste sur la machine), au format d'origine :
une ligne `jj.mm` éventuellement suivie du thème de la séance, puis une alternance
nom d'exercice / séries (`8-7-6-6 52kg`, les échauffements notés `12 30kg` en tête).
L'année avance toute seule à chaque fois que le mois recule.

Le script ne devine rien en silence : une charge sans unité, des répétitions entre
parenthèses ou une mention libre sont recopiées dans la note de l'exercice et
listées dans `rapport-conversion.txt`, qui reste hors du dépôt.

La sortie est écrite dans `public/carnet-notes.json`, à côté du fichier Garmin,
et l'app la récupère seule à l'ouverture : aucun import manuel. Une fois le
carnet repris, elle cesse de le télécharger. Comme pour les données Garmin,
**ce fichier est public** puisque le dépôt l'est.

## Sauvegarde

Les données ne quittent jamais l'appareil. L'onglet Historique propose un export
et un import JSON, seul moyen de transférer l'historique d'un téléphone à un autre.
Sur téléphone, l'export ouvre la feuille de partage (Fichiers, iCloud, Drive) ;
ailleurs, il télécharge le fichier. Les photos de progression peuvent y être
incluses.

Au démarrage, l'app demande au navigateur un stockage persistant
(`navigator.storage.persist()`), pour qu'il ne vide pas les données quand
l'espace manque ; l'état s'affiche dans l'onglet Historique. L'accueil rappelle
de sauvegarder quand la dernière sauvegarde date de plus de 7 jours. Sur iPhone,
Safari peut effacer les données d'un site non ajouté à l'écran d'accueil après
7 jours sans visite : l'ajouter à l'écran d'accueil l'évite.
