import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import VerrouGate from './components/VerrouGate';
import { requestPersistentStorage } from './backup';
import { IS_ROSE } from './variant';
import 'police-de-la-version.css';
import './index.css';

// GitHub Pages ne connaît pas les routes de l'app : un accès direct à
// /historique tombe sur 404.html, qui note l'adresse demandée et renvoie vers
// la bonne version (voir scripts/copy-404.cjs). On la remet ici, avant que le
// routeur ne lise l'URL.
const REDIRECT_KEY = 'spa-redirect';
const redirect = sessionStorage.getItem(REDIRECT_KEY);
if (redirect) {
  sessionStorage.removeItem(REDIRECT_KEY);
  const base = import.meta.env.BASE_URL;
  const belongsHere = redirect.startsWith(base) && (IS_ROSE || !redirect.startsWith(`${base}rose/`));
  if (belongsHere) window.history.replaceState(null, '', redirect);
}

// Toutes les données vivent dans le navigateur : on lui demande de ne pas les
// effacer pour faire de la place. Sans effet si l'API n'existe pas.
requestPersistentStorage();

// Une PWA installée sert d'abord la version en cache. Sans ceci, après une mise
// à jour il fallait ouvrir l'app deux fois : la première installait la nouvelle
// version, la seconde seulement l'affichait. Le service worker prend la main dès
// son activation, on recharge donc une seule fois pour basculer immédiatement.
if ('serviceWorker' in navigator) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* BASE_URL vaut '/' en local et '/<nom-du-depot>/' sur GitHub Pages. */}
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      {/* Demande le mot de passe sur un nouvel appareil, si un verrou est publié. */}
      <VerrouGate>
        <App />
      </VerrouGate>
    </BrowserRouter>
  </React.StrictMode>
);
