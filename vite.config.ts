import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Sur GitHub Pages le site est servi depuis /<nom-du-depot>/, pas depuis la racine.
// Le workflow de déploiement renseigne BASE_PATH ; en local et sur Netlify il reste à '/'.
const base = process.env.BASE_PATH ?? '/';

// Deux versions de la même app (voir src/variant.ts) :
// - d'origine : sombre et verte, avec Garmin, le carnet et le mot de passe ;
// - rose (VITE_VARIANT=rose) : claire, programme doux pour les articulations,
//   servie sous /rose/ avec ses propres icônes et sans aucune donnée publiée.
const rose = process.env.VITE_VARIANT === 'rose';

const look = rose
  ? {
      name: 'Ma forme',
      shortName: 'Ma forme',
      description: 'Mes séances, mes repas et mes progrès, en douceur pour les articulations',
      theme: '#FFF6F9',
      background: '#FFF6F9',
      manifestTheme: '#EC4899',
    }
  : {
      name: 'Fitness Tracker',
      shortName: 'Fitness',
      description: 'Suivi de mes séances de fitness et de course',
      theme: '#0A0E13',
      background: '#0f172a',
      manifestTheme: '#16a34a',
    };

/** Applique la version à index.html : thème sans flash, titre et couleur de barre. */
function variantHtml(): Plugin {
  return {
    name: 'variante-html',
    transformIndexHtml(html) {
      let out = html
        .replace(/<title>[^<]*<\/title>/, `<title>${look.name}</title>`)
        .replace(/<meta name="theme-color" content="[^"]*" \/>/, `<meta name="theme-color" content="${look.theme}" />`);
      if (rose) out = out.replace('<html lang="fr">', '<html lang="fr" data-theme="rose">');
      return out;
    },
  };
}

export default defineConfig({
  base,
  publicDir: rose ? 'public-rose' : 'public',
  resolve: {
    alias: {
      // Police arrondie de la version rose. Résolue ici plutôt que par un import
      // conditionnel : la version d'origine n'embarque ainsi aucun fichier de police.
      'police-de-la-version.css': rose
        ? '@fontsource-variable/nunito/index.css'
        : fileURLToPath(new URL('./src/fonts/systeme.css', import.meta.url)),
    },
  },
  plugins: [
    react(),
    variantHtml(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        // Identifiant distinct : sur un même téléphone, les deux versions
        // s'installent comme deux apps séparées.
        id: base,
        name: look.name,
        short_name: look.shortName,
        description: look.description,
        theme_color: look.manifestTheme,
        background_color: look.background,
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // La version rose vit sous /rose/ avec son propre service worker : celui
        // de la version d'origine ne doit pas lui servir sa propre page.
        navigateFallbackDenylist: rose ? [] : [/\/rose(\/|$)/],
      },
    }),
  ],
  server: {
    host: true,
  },
});
