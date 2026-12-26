// Sauvegarde et restauration de toutes les données de l'app.
//
// Tout vit sur le téléphone : sans sauvegarde, changer d'appareil ou vider le
// navigateur efface tout. Safari peut aussi supprimer les données d'un site
// non ajouté à l'écran d'accueil après 7 jours sans visite.

import { useStore } from './store/useStore';
import { COACH_DATA_KEYS, useCoachStore } from './store/useCoachStore';
import { isPhoto, listPhotos, replaceAllPhotos } from './coach/photos';
import { useCycleStore } from './store/useCycleStore';
import { IS_ROSE } from './variant';
import { toLocalISODate } from './utils';

export async function buildBackup(includePhotos: boolean) {
  const state = useStore.getState();
  const coach = useCoachStore.getState();
  return {
    exportedAt: new Date().toISOString(),
    workouts: state.workouts,
    runs: state.runs,
    customExercises: state.customExercises,
    // Profil, pesées, repas, habitudes et mesures de la montre du coach.
    coach: Object.fromEntries(COACH_DATA_KEYS.map((k) => [k, coach[k]])),
    // Suivi du cycle (version rose) : jours notés et réglages.
    ...(IS_ROSE ? { cycle: { days: useCycleStore.getState().days, settings: useCycleStore.getState().settings } } : {}),
    ...(includePhotos ? { photos: await listPhotos() } : {}),
  };
}

export type BackupOutcome = 'partage' | 'telecharge' | 'annule';

/**
 * Sur téléphone, ouvre la feuille de partage (Enregistrer dans Fichiers,
 * iCloud, Drive, e-mail). Ailleurs, ou si le partage de fichiers n'est pas
 * possible, télécharge le fichier.
 */
export async function exportBackup(includePhotos: boolean): Promise<BackupOutcome> {
  const data = await buildBackup(includePhotos);
  const name = `fitness-tracker-${toLocalISODate(new Date())}.json`;
  const json = JSON.stringify(data);
  const touch = window.matchMedia?.('(pointer: coarse)').matches;

  if (touch && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Sauvegarde Fitness Tracker' });
        useCoachStore.getState().markBackup(toLocalISODate(new Date()));
        return 'partage';
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return 'annule';
        // Partage refusé pour une autre raison : on retombe sur le téléchargement.
      }
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  useCoachStore.getState().markBackup(toLocalISODate(new Date()));
  return 'telecharge';
}

/** Remplace les données actuelles par celles du fichier. Lève une erreur si le fichier est invalide. */
export async function restoreBackup(text: string): Promise<{ photos: number }> {
  const data = JSON.parse(text);
  if (!Array.isArray(data.workouts)) throw new Error('format invalide');
  useStore.setState({
    workouts: data.workouts,
    runs: data.runs ?? [],
    customExercises: data.customExercises ?? [],
  });
  // Les sauvegardes antérieures au coach n'ont pas cette clé : on n'y touche pas.
  if (data.coach && typeof data.coach === 'object') {
    const patch = Object.fromEntries(
      COACH_DATA_KEYS.filter((k) => k in data.coach).map((k) => [k, data.coach[k]])
    );
    useCoachStore.setState(patch);
  }
  if (IS_ROSE && data.cycle && typeof data.cycle === 'object' && data.cycle.days && typeof data.cycle.days === 'object') {
    useCycleStore.setState((s) => ({
      days: data.cycle.days,
      settings: { ...s.settings, ...(data.cycle.settings ?? {}) },
    }));
  }
  let photos = 0;
  if (Array.isArray(data.photos)) {
    const valid = data.photos.filter(isPhoto);
    await replaceAllPhotos(valid);
    photos = valid.length;
  }
  return { photos };
}

/**
 * Demande au navigateur de ne jamais effacer les données de l'app pour faire
 * de la place. Accordé d'office aux apps installées sur la plupart des
 * navigateurs ; renvoie undefined si l'API n'existe pas.
 */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persist) return undefined;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return undefined;
  }
}

export async function isStoragePersisted(): Promise<boolean | undefined> {
  try {
    if (!navigator.storage?.persisted) return undefined;
    return await navigator.storage.persisted();
  } catch {
    return undefined;
  }
}
