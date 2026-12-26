// GitHub Pages ne sait pas réécrire les URL vers index.html : un accès direct à
// /historique, ou un rechargement sur cette page, tombe sur 404.html.
// Ce 404.html est une petite page de redirection : elle note l'adresse demandée,
// puis renvoie vers l'accueil de la bonne version (d'origine, ou rose sous
// /rose/). L'app remet ensuite l'adresse notée (voir src/main.tsx).
// GitHub Pages ne sert que le 404.html de la racine, d'où une seule page pour
// les deux versions. Netlify et Vercel utilisent leurs propres règles.
const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const source = path.join(dist, 'index.html');
const target = path.join(dist, '404.html');

if (!fs.existsSync(source)) {
  console.error('copy-404 : dist/index.html est introuvable, build incomplet.');
  process.exit(1);
}

const base = process.env.BASE_PATH ?? '/';

const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <title>Redirection</title>
    <script>
      (function () {
        var base = ${JSON.stringify(base)};
        var asked = location.pathname + location.search + location.hash;
        var rose = base + 'rose';
        var target = location.pathname === rose || location.pathname.indexOf(rose + '/') === 0 ? rose + '/' : base;
        // Déjà sur l'accueil : la version demandée n'est pas en ligne, on
        // s'arrête là plutôt que de tourner en rond.
        if (location.pathname === target) return;
        try {
          sessionStorage.setItem('spa-redirect', asked);
        } catch (e) {}
        location.replace(target);
      })();
    </script>
  </head>
  <body></body>
</html>
`;

fs.writeFileSync(target, html);
console.log('copy-404 : dist/404.html généré (redirection vers ' + base + ').');
