import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Backdrop from './Backdrop';
import { EyeIcon, LockIcon } from './icons';
import { useStore } from '../store/useStore';
import { useCoachStore } from '../store/useCoachStore';
import { IS_ROSE, storageName } from '../variant';
import {
  fetchVerrou,
  loadDeviceKey,
  readCachedVerrou,
  saveDeviceKey,
  unlockVerrou,
  type StoredKey,
  type Verrou,
} from '../vault';

/**
 * Porte d'entrée de l'app quand un verrou est publié (public/verrou.json).
 *
 * La vraie protection, ce sont les fichiers chiffrés : sans le mot de passe,
 * personne ne peut les lire, même en fouillant le dépôt. Cet écran demande le
 * mot de passe une fois par appareil, puis la clé reste rangée sur l'appareil.
 */
export type VerrouStatus =
  | { kind: 'chargement' }
  /** Aucun verrou publié : l'app s'ouvre comme avant. */
  | { kind: 'libre'; key: CryptoKey | null }
  | { kind: 'ouvert'; verrou: Verrou; key: CryptoKey }
  | { kind: 'verrouille'; verrou: Verrou }
  /** Mot de passe oublié : l'appareil garde ses propres données, sans celles en ligne. */
  | { kind: 'sans-donnees'; verrou: Verrou };

interface VerrouContextValue {
  status: VerrouStatus;
  /** Clé qui ouvre les fichiers publiés, si cet appareil la connaît. */
  privateKey: CryptoKey | null;
  /** Clé créée sur cet appareil avec un nouveau mot de passe. */
  adoptKey: (stored: StoredKey) => void;
  /** Depuis « sans les données en ligne » : réafficher l'écran du mot de passe. */
  showLock: () => void;
}

const VerrouContext = createContext<VerrouContextValue>({
  status: { kind: 'libre', key: null },
  privateKey: null,
  adoptKey: () => {},
  showLock: () => {},
});

export const useVerrou = () => useContext(VerrouContext);

const SKIP_KEY = storageName('fitness-verrou-ignore');

/** Un appareil qui a déjà ses données peut toujours s'ouvrir, même sans mot de passe. */
function hasLocalData(): boolean {
  return useStore.getState().workouts.length > 0 || !!useCoachStore.getState().profile;
}

function decide(verrou: Verrou | null, stored: StoredKey | null): VerrouStatus {
  if (!verrou) return { kind: 'libre', key: stored?.privateKey ?? null };
  if (stored && stored.publicKey === verrou.publicKey) {
    return { kind: 'ouvert', verrou, key: stored.privateKey };
  }
  if (localStorage.getItem(SKIP_KEY) === verrou.publicKey && hasLocalData()) {
    return { kind: 'sans-donnees', verrou };
  }
  return { kind: 'verrouille', verrou };
}

export default function VerrouGate({ children }: { children: ReactNode }) {
  // Chaque version a son propre verrou (verrou.json sous son adresse) et sa
  // propre clé sur l'appareil (voir storageName).
  const [status, setStatus] = useState<VerrouStatus>({ kind: 'chargement' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadDeviceKey();
      const cached = readCachedVerrou();
      // Appareil déjà déverrouillé : on ouvre tout de suite, et on vérifie en
      // arrière-plan que le verrou en ligne n'a pas changé.
      const fastPath = !!cached && !!stored && stored.publicKey === cached.publicKey;
      if (fastPath) setStatus(decide(cached, stored));

      const online = await fetchVerrou();
      if (cancelled) return;
      if (online === 'injoignable') {
        // Hors ligne : la dernière copie connue fait foi.
        if (!fastPath) setStatus(decide(cached, stored));
        return;
      }
      const verrou = online === 'absent' ? null : online;
      if (fastPath && verrou?.publicKey === cached?.publicKey) return;
      setStatus(decide(verrou, stored));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const adoptKey = useCallback((stored: StoredKey) => {
    setStatus((current) => {
      if (current.kind === 'libre') return { kind: 'libre', key: stored.privateKey };
      if ('verrou' in current && current.verrou.publicKey === stored.publicKey) {
        return { kind: 'ouvert', verrou: current.verrou, key: stored.privateKey };
      }
      return current;
    });
  }, []);

  const showLock = useCallback(() => {
    localStorage.removeItem(SKIP_KEY);
    setStatus((current) => (current.kind === 'sans-donnees' ? { kind: 'verrouille', verrou: current.verrou } : current));
  }, []);

  const privateKey = status.kind === 'libre' || status.kind === 'ouvert' ? status.key : null;

  if (status.kind === 'chargement') {
    // Le temps de lire la clé de l'appareil : un écran sombre plutôt qu'un éclair d'interface.
    return <Backdrop />;
  }

  if (status.kind === 'verrouille') {
    return (
      <LockScreen
        verrou={status.verrou}
        onUnlocked={(stored) => setStatus({ kind: 'ouvert', verrou: status.verrou, key: stored.privateKey })}
        onSkip={() => {
          localStorage.setItem(SKIP_KEY, status.verrou.publicKey);
          setStatus({ kind: 'sans-donnees', verrou: status.verrou });
        }}
      />
    );
  }

  return (
    <VerrouContext.Provider value={{ status, privateKey, adoptKey, showLock }}>{children}</VerrouContext.Provider>
  );
}

function LockScreen({
  verrou,
  onUnlocked,
  onSkip,
}: {
  verrou: Verrou;
  onUnlocked: (stored: StoredKey) => void;
  onSkip: () => void;
}) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const canSkip = hasLocalData();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const key = await unlockVerrou(verrou, password);
      if (!key) {
        setError('Mot de passe incorrect.');
        return;
      }
      const stored = { publicKey: verrou.publicKey, privateKey: key };
      if (remember) await saveDeviceKey(stored);
      onUnlocked(stored);
    } catch {
      setError("Ce navigateur n'a pas pu vérifier le mot de passe.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10">
      <Backdrop />
      <div className="w-full max-w-sm animate-fade-up">
        <div className="flex flex-col items-center text-center mb-6">
          <span className="relative w-16 h-16 rounded-2xl grid place-items-center border border-white/10 bg-white/[0.04] mb-4">
            <LockIcon className="w-8 h-8 text-accent" />
            <span className="absolute inset-0 rounded-2xl bg-accent/15 blur-xl -z-10" />
          </span>
          <h1 className="text-xl font-bold tracking-tight">
            {IS_ROSE ? (
              <>
                Ma <span className="text-gradient">forme</span>
              </>
            ) : (
              <>
                Fitness<span className="text-gradient">Tracker</span>
              </>
            )}
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">Cette appli est protégée. Entre ton mot de passe pour l'ouvrir.</p>
        </div>

        <form onSubmit={submit} className="card p-4 space-y-3">
          {/* Aide les gestionnaires de mots de passe à reconnaître le formulaire. */}
          <input type="text" name="username" autoComplete="username" value="fitness-tracker" readOnly hidden />
          <label className="block">
            <span className="label-micro">Mot de passe</span>
            <span className="relative mt-1.5 block">
              <input
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field w-full px-3.5 py-3 pr-11 text-base"
                aria-invalid={!!error}
              />
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                <EyeIcon className="w-5 h-5" off={visible} />
              </button>
            </span>
          </label>

          <label className="flex items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 accent-accent"
            />
            Rester connecté sur cet appareil
          </label>

          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={!password || busy} className="btn-primary w-full py-3">
            {busy ? 'Vérification…' : 'Ouvrir'}
          </button>
        </form>

        <div className="mt-4 text-center space-y-2">
          {canSkip && (
            <button type="button" onClick={onSkip} className="text-sm text-slate-400 underline underline-offset-4">
              Continuer sans les données en ligne
            </button>
          )}
          <div>
            <button
              type="button"
              onClick={() => setForgotOpen((v) => !v)}
              className="text-xs text-slate-500 underline underline-offset-4"
            >
              Mot de passe oublié ?
            </button>
          </div>
          {forgotOpen && (
            <p className="text-xs text-slate-500 leading-relaxed">
              Personne ne peut le retrouver : il n'est enregistré nulle part.
              {canSkip
                ? ' Les données déjà sur cet appareil restent accessibles avec « Continuer sans les données en ligne ».'
                : ''}{' '}
              Les séances en ligne pourront être republiées avec un nouveau mot de passe.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
