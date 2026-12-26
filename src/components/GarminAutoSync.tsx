import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { useCoachStore } from '../store/useCoachStore';
import { parseGarminFile } from '../garmin';
import { decryptFile, isEncryptedFile } from '../vault';
import { useVerrou } from './VerrouGate';
import { CloseIcon, UploadIcon } from './icons';
import { IS_ROSE, storageName } from '../variant';

/** Archive : déposée depuis le PC par le script de synchronisation. */
const GARMIN = { file: 'garmin-data.json', label: 'Garmin' };
/**
 * Dernières activités, réécrites plusieurs fois par jour par la synchro
 * automatique (GitHub Actions). Fichier à part : la synchro ne peut pas relire
 * l'archive chiffrée pour la compléter, elle ne doit donc pas l'écraser.
 */
const GARMIN_RECENT = { file: 'garmin-recent.json', label: 'Garmin' };
/** Les séances reprises du carnet du téléphone : figées une fois pour toutes. */
const CARNET = { file: 'carnet-notes.json', label: 'Carnet' };

/**
 * Rend le contenu lisible d'un fichier publié. Chiffré, il faut la clé de
 * l'appareil ; sans elle, ou pour un autre verrou, on ne lit rien.
 */
async function readable(text: string, key: CryptoKey | null): Promise<string | null> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return text;
  }
  if (!isEncryptedFile(value)) return text;
  if (!key) return null;
  try {
    return await decryptFile(value, key);
  } catch {
    return null;
  }
}

/** Date du dernier fichier Garmin lu, affichée pour savoir si la synchro suit. */
const LAST_SYNC_KEY = storageName('fitness-garmin-derniere-synchro');

function markGarminSync(generatedAt: string) {
  const previous = localStorage.getItem(LAST_SYNC_KEY);
  // Garde la plus récente des deux sources (archive ou synchro automatique).
  if (!previous || Date.parse(generatedAt) > Date.parse(previous)) localStorage.setItem(LAST_SYNC_KEY, generatedAt);
}

export function lastGarminSync(): string | null {
  return localStorage.getItem(LAST_SYNC_KEY);
}

/** Le carnet ne bouge plus : une fois repris, inutile de le retélécharger. */
function carnetDejaRepris(): boolean {
  return useStore.getState().workouts.some((w) => w.externalId?.startsWith('notes:'));
}

/**
 * Récupère au démarrage les fichiers déposés sur le dépôt, et ajoute les
 * activités encore inconnues.
 *
 * L'opération est sans risque de doublon : l'ajout se fait par identifiant
 * d'origine, donc relire le même fichier vingt fois ne change rien.
 */
export default function GarminAutoSync() {
  const addRuns = useStore((s) => s.addRuns);
  const addWorkouts = useStore((s) => s.addWorkouts);
  const ingestDaily = useCoachStore((s) => s.ingestDaily);
  const { privateKey } = useVerrou();
  const [summary, setSummary] = useState<{ sources: string; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    const nothing = { runs: 0, workouts: 0, days: 0 };

    async function load(file: string) {
      try {
        // BASE_URL vaut '/' en local et '/fitness-tracker/' en ligne.
        const url = `${import.meta.env.BASE_URL}${file}`;
        const response = await fetch(url, { cache: 'no-store' });
        // Pas encore de fichier publié : rien à faire.
        if (!response.ok) return nothing;

        const content = await readable(await response.text(), privateKey);
        if (cancelled || content === null) return nothing;
        const result = parseGarminFile(file, content);

        const addedRuns = addRuns(
          result.runs.map((r) => ({
            date: r.date,
            distanceKm: r.distanceKm,
            durationMin: r.durationMin,
            avgPaceMinPerKm: r.distanceKm > 0 ? r.durationMin / r.distanceKm : undefined,
            avgHeartRate: r.avgHeartRate,
            notes: r.notes,
            sport: r.sport,
            source: 'garmin' as const,
            externalId: r.externalId,
            bestEfforts: r.bestEfforts,
          }))
        );
        if (file !== CARNET.file && result.generatedAt) markGarminSync(result.generatedAt);
        // Pas, sommeil et poids de la montre, pour l'onglet Coach.
        const daily = ingestDaily(result.daily ?? []);
        return { runs: addedRuns, workouts: addWorkouts(result.workouts), days: daily.days };
      } catch {
        // Hors ligne ou fichier illisible : on reste silencieux, l'app fonctionne
        // parfaitement sans, et la prochaine ouverture retentera.
        return nothing;
      }
    }

    async function sync() {
      // Version rose : seulement la synchro automatique, servie sous /rose/
      // (ni archive déposée depuis le PC, ni carnet).
      const sources = IS_ROSE
        ? [GARMIN_RECENT]
        : carnetDejaRepris()
          ? [GARMIN, GARMIN_RECENT]
          : [GARMIN, GARMIN_RECENT, CARNET];
      const contributors: string[] = [];
      let runs = 0;
      let workouts = 0;
      let days = 0;

      for (const { file, label } of sources) {
        const added = await load(file);
        if (cancelled) return;
        runs += added.runs;
        workouts += added.workouts;
        days += added.days;
        if (added.runs + added.workouts + added.days > 0 && !contributors.includes(label)) contributors.push(label);
      }

      if (runs + workouts === 0 && days === 0) return;

      const parts: string[] = [];
      if (workouts > 0) parts.push(`${workouts} séance${workouts > 1 ? 's' : ''}`);
      if (runs > 0) parts.push(`${runs} activité${runs > 1 ? 's' : ''}`);
      const activities =
        parts.length > 0 ? `${parts.join(' et ')} récupérée${runs + workouts > 1 ? 's' : ''}` : '';
      setSummary({
        sources: contributors.join(' et '),
        text: [activities, days > 0 ? 'pas et sommeil à jour' : ''].filter(Boolean).join(' · '),
      });
    }

    sync();
    return () => {
      cancelled = true;
    };
  }, [addRuns, addWorkouts, ingestDaily, privateKey]);

  if (!summary) return null;

  return (
    <div className="mb-4 card-glow px-3.5 py-2.5 flex items-center gap-2.5 animate-fade-up">
      <span className="w-8 h-8 rounded-xl bg-accent/10 border border-accent/20 grid place-items-center shrink-0">
        <UploadIcon className="w-4 h-4 text-accent" />
      </span>
      <span className="text-sm min-w-0 flex-1">
        <span className="font-semibold text-accent">{summary.sources}</span>
        <span className="text-slate-300"> · {summary.text}</span>
      </span>
      <button
        onClick={() => setSummary(null)}
        className="text-slate-500 p-1 shrink-0"
        aria-label="Fermer"
      >
        <CloseIcon className="w-4 h-4" />
      </button>
    </div>
  );
}
