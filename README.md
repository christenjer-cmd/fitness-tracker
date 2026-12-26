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
et le build écrit un `404.html` de redirection, seule façon pour GitHub Pages de
servir l'application sur une URL profonde comme `/historique` : il note
l'adresse demandée, renvoie vers l'accueil de la bonne version (d'origine ou
rose), et l'app remet l'adresse avant de démarrer (`src/main.tsx`).

Le workflow publie les deux versions de l'app (voir « Version rose ») et lance
aussi la synchro Garmin automatique plusieurs fois par jour (voir plus bas).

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

## Version rose

Une seconde version de la même app, pensée pour une autre personne, est servie
sous `https://<utilisateur>.github.io/<depot>/rose/` :

- **look clair et doux** : fond rose poudré à petits pois, cartes blanches, rose
  framboise et lilas, police arrondie (Nunito), icône en cœur ;
- **programme doux pour les articulations** (genoux, dos, coudes), en quatre
  séances de 45 à 55 minutes qui tournent : corps entier, genoux et hanches,
  corps entier, dos, gainage et coudes. Prises neutres, amplitude maîtrisée,
  isométrie, gainage sans flexion et travail excentrique du poignet, avec une
  règle de la douleur (gêne acceptable jusqu'à 3 sur 10 si elle a disparu le
  lendemain). Sources dans `src/coach/program.ts` ;
- **suivi du cycle** (onglet Cycle, `src/cycle/cycle.ts`) : règles notées jour
  par jour (flux, ressenti, note), phase du jour, prochaines règles et fenêtre
  fertile estimées par la méthode du calendrier, moyennes calculées dès 2 cycles
  complets, conseils par phase (entraînement, alimentation, bien-être) et repères
  de santé FIGO 2018. Une carte sur l'accueil du coach rappelle la phase. Ces
  données restent sur le téléphone : jamais publiées, seulement incluses dans la
  sauvegarde ;
- **données séparées** : stockage préfixé `rose-` dans le navigateur, pas de
  carnet. Sa synchro Garmin et son mot de passe sont les siens (voir plus bas) :
  `public-rose/verrou.json` et `public-rose/garmin-recent.json`, servis sous
  `/rose/`.

Tout passe par `VITE_VARIANT=rose` (`src/variant.ts`) : les couleurs sont des
variables CSS (`src/index.css`, `tailwind.config.js`), les icônes viennent de
`public-rose/`, et la police n'est embarquée que dans cette version.

Pour activer sa synchro Garmin :

1. dans sa version, onglet Historique, carte « Mot de passe » : elle choisit son
   mot de passe et obtient son code `FTV1.` ;
2. poser son verrou, dans son dossier :
   ```bash
   node scripts/chiffrer-donnees.mjs --public public-rose --verrou "FTV1.…"
   ```
   Le script refuse de remplacer un verrou déjà posé (`--remplacer` pour forcer)
   et de réutiliser le code d'une version dans l'autre ;
3. ajouter ses identifiants Garmin dans les secrets du dépôt :
   `ROSE_GARMIN_EMAIL` et `ROSE_GARMIN_PASSWORD`.

```bash
VITE_VARIANT=rose npm run dev
VITE_VARIANT=rose BASE_PATH=/fitness-tracker/rose/ npx vite build --outDir dist/rose
```

## Les onglets

- **Coach** (accueil) : le plan du jour, les progrès et les cibles, détaillés plus bas
- **Repas** : journal alimentaire, calories et protéines restantes
- **Séance** : musculation, avec séries, charges, RPE et minuteur de repos
- **Course** : uniquement la course à pied
- **Cardio** : le reste, marche, marche inclinée, tapis, escaliers, elliptique
- **Cycle** (version rose seulement) : suivi du cycle menstruel
- **Historique** : statistiques (s'ouvre dessus), séances terminées, progression,
  import Garmin, sauvegarde et mot de passe

## Statistiques

Premier volet de l'onglet Historique, sur 30 jours, 3 mois, 1 an ou depuis le
début (il s'ouvre sur la période la plus courte qui contient de l'activité) :

- **totaux** : séances, charge soulevée, kilomètres courus, jours actifs, avec
  l'écart par rapport à la période précédente de même durée ;
- **records de la période** : charge, force estimée (formule d'Epley) ou
  répétitions battues, et records de course ;
- **régularité** : série de semaines actives, calendrier des 18 dernières
  semaines et jours de la semaine les plus fréquents ;
- **records de course** : meilleurs temps sur 1 km, 5 km, 10 km et semi
  (mesurés par la montre, ou estimés d'après l'allure moyenne d'une sortie,
  marqués « env. »), meilleure allure, plus longues course et marche ;
- **records par exercice** et **évolution sur 12 mois** (séances de
  musculation et kilomètres par mois), séries par groupe musculaire.

Les calculs sont dans `src/stats.ts`, sans dépendance à l'affichage.

## Mot de passe

Le dépôt est public, donc les fichiers de données publiés aussi. Un mot de passe
les rend illisibles pour quiconque tombe dessus.

1. Dans l'app, onglet Historique, carte « Mot de passe » : choisir un mot de
   passe (10 caractères au moins). L'app affiche un code qui commence par `FTV1.`
2. Poser le verrou avec ce code, puis pousser :
   ```bash
   node scripts/chiffrer-donnees.mjs --verrou "FTV1.…"
   ```
   Le script écrit `public/verrou.json` et chiffre `garmin-data.json` et
   `carnet-notes.json`. Le déploiement relance ce script à chaque build : une
   fois le verrou posé, aucun fichier de données ne part plus en clair.

Sur un nouvel appareil, l'app demande le mot de passe avant de lire quoi que ce
soit. L'appareil qui a créé le verrou garde sa clé et ne le demande jamais.

**Comment c'est fait.** L'app crée une paire de clés (ECDH P-256). La clé privée
est chiffrée par le mot de passe (PBKDF2-SHA256, 600 000 itérations, AES-GCM)
et publiée sous cette forme dans `verrou.json` ; la clé publique sert aux
scripts pour chiffrer, sans jamais connaître le mot de passe. Chaque fichier est
chiffré avec une clé éphémère (ECDH, HKDF-SHA256, AES-256-GCM). Le code `FTV1.`
contient le verrou, pas le mot de passe. Sur l'appareil, la clé déverrouillée
est rangée dans IndexedDB, non exportable. Code : `src/vault.ts`,
`scripts/lib/chiffrement.mjs`, `src/components/VerrouGate.tsx`.

Limites : un mot de passe oublié ne se retrouve pas (il n'est enregistré nulle
part), mais les données déjà sur un appareil restent accessibles. Les versions
en clair publiées avant le verrou restent dans l'historique git.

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
gratuitement. Une fois le mot de passe posé (voir « Mot de passe »), le script
le chiffre et il devient illisible sans le mot de passe. Sans verrou, il est
lisible par qui connaît l'adresse : ni nom, ni trace GPS, uniquement des
distances, durées, fréquences cardiaques et charges.

Pas, sommeil et poids sont des données de santé : sans verrou, ils ne sont
**pas** ajoutés au fichier public, sauf si `--sante` est demandé explicitement.
Avec un verrou, ils y sont, chiffrés.

### Synchro automatique (sans le PC)

Le workflow de déploiement tourne aussi tout seul cinq fois par jour (de 6 h 41
à 22 h 41, heure suisse en hiver). Il lance le script, chiffre le résultat et
le publie avec le site, dans un fichier à part (`garmin-recent.json`, les 60
dernières activités) : rien n'est enregistré dans le dépôt, et l'archive
`garmin-data.json` reste intacte, la synchro ne pouvant pas la relire pour la
compléter. L'app lit les deux fichiers.

Il faut :

1. un mot de passe posé (sans verrou, la synchro ne publie rien, par sécurité) ;
2. les identifiants Garmin dans les secrets du dépôt : `Settings > Secrets and
   variables > Actions > New repository secret`, un secret `GARMIN_EMAIL` et un
   secret `GARMIN_PASSWORD`.

La synchro ne peut pas fonctionner avec la validation en deux étapes de Garmin
activée, et Garmin limite les connexions venant des serveurs de GitHub (réponse
429, « trop de demandes »). Pour s'en protéger, le script retente une fois après
2 minutes, puis garde la session Garmin d'un passage à l'autre dans le cache
d'Actions (`--jetons`) : une fois connecté, il ne se reconnecte plus. Le dépôt
étant public, cette session est chiffrée (AES-256-GCM, clé tirée du secret
`GARMIN_PASSWORD`, voir `scripts/lib/jetons.mjs`) : un workflow lancé depuis un
fork n'a pas accès aux secrets, il ne peut donc pas la lire.
Un échec n'empêche pas la publication du site. L'onglet Historique affiche la
date des dernières données reçues, en orange si elle date de plus de 36 heures.
En cas de refus, le message indique l'étape bloquée (adresse sans paramètres) :
connexion (`.../oauth/preauthorized`) ou renouvellement de session
(`.../oauth/exchange/user/2.0`).

#### Clé Garmin créée depuis la maison

Si Garmin refuse durablement les connexions venant de GitHub, la session peut
être ouverte une fois depuis un PC, puis confiée à GitHub :

1. sur le PC (Windows) : télécharger le dépôt (bouton « Code », « Download
   ZIP »), le décompresser, puis double-cliquer sur
   `3 - Creer une cle Garmin.bat`. Il installe le nécessaire la première fois
   (Node.js requis), demande pour qui (toi ou la version rose), l'adresse et le
   mot de passe Garmin (masqué à l'écran), se connecte et copie la clé dans le
   presse-papiers (`scripts/garmin-cle.mjs`) ;
2. la coller dans un secret du dépôt : `GARMIN_SESSION`, ou
   `ROSE_GARMIN_SESSION` pour la version rose.

La clé est chiffrée avec le mot de passe Garmin : le secret `GARMIN_PASSWORD`
(ou `ROSE_GARMIN_PASSWORD`) doit être identique à celui tapé sur le PC. La
synchro essaie dans l'ordre la session gardée au passage précédent, la clé,
puis une connexion complète. Une session dure environ un an ; si Garmin la
révoque (mot de passe changé, déconnexion de tous les appareils), refaire une
clé.

Pour publier le site sans contacter Garmin : onglet Actions, « Déploiement
GitHub Pages », « Run workflow », case « Synchro Garmin » décochée.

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
