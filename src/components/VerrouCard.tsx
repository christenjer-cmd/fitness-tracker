import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useVerrou } from './VerrouGate';
import { EyeIcon, LockIcon, ShieldIcon } from './icons';
import { IS_ROSE } from '../variant';
import {
  createVerrou,
  forgetDeviceKey,
  MIN_PASSWORD_LENGTH,
  readPendingVerrou,
  saveDeviceKey,
  verrouToCode,
  writePendingVerrou,
  type Verrou,
} from '../vault';

/**
 * Choix du mot de passe qui verrouille les données publiées sur GitHub.
 *
 * L'app crée le verrou et affiche un code à déposer sur le dépôt
 * (public/verrou.json). Le code ne contient pas le mot de passe : la clé qu'il
 * renferme est elle-même chiffrée par ce mot de passe.
 */
export default function VerrouCard() {
  const { status, adoptKey, showLock } = useVerrou();
  const [pending, setPending] = useState<Verrou | null>(() => readPendingVerrou());
  const [formOpen, setFormOpen] = useState(false);

  const published = status.kind === 'ouvert' || status.kind === 'verrouille' || status.kind === 'sans-donnees';

  // Une fois le verrou publié, le code en attente n'a plus d'utilité.
  useEffect(() => {
    if (status.kind === 'ouvert' && pending?.publicKey === status.verrou.publicKey) {
      writePendingVerrou(null);
      setPending(null);
    }
  }, [status, pending]);

  return (
    <div className="card p-4 space-y-3" id="mot-de-passe">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl grid place-items-center bg-accent/10 border border-accent/20 shrink-0">
          {published ? <ShieldIcon className="w-5 h-5 text-accent" /> : <LockIcon className="w-5 h-5 text-accent" />}
        </span>
        <div className="min-w-0">
          <p className="label-micro">Mot de passe</p>
          <p className="text-sm font-semibold">
            {status.kind === 'ouvert'
              ? 'Protection active'
              : status.kind === 'sans-donnees'
                ? 'Données en ligne verrouillées'
                : pending
                  ? 'Plus qu’une étape'
                  : 'Protéger mes données en ligne'}
          </p>
        </div>
      </div>

      {status.kind === 'ouvert' && (
        <p className="text-xs text-slate-400 leading-relaxed">
          {IS_ROSE
            ? 'Tes activités Garmin arrivent chiffrées : sans ton mot de passe, personne ne peut les lire. Sur un nouvel appareil, l’appli le demandera une fois.'
            : "Tes séances publiées sur GitHub sont chiffrées : sans ton mot de passe, personne ne peut les lire. Sur un nouvel appareil, l'appli le demandera une fois."}
        </p>
      )}

      {status.kind === 'sans-donnees' && (
        <>
          <p className="text-xs text-slate-400 leading-relaxed">
            Cet appareil s'est ouvert sans mot de passe : tes données locales sont là, mais les nouvelles séances en
            ligne ne sont pas récupérées.
          </p>
          <button onClick={showLock} className="btn-accent-soft w-full py-2.5 text-sm">
            Entrer mon mot de passe
          </button>
        </>
      )}

      {status.kind === 'libre' && pending && !formOpen && (
        <PendingCode
          verrou={pending}
          onRestart={async () => {
            writePendingVerrou(null);
            await forgetDeviceKey();
            setPending(null);
            setFormOpen(true);
          }}
        />
      )}

      {status.kind === 'libre' && !pending && !formOpen && (
        <>
          <p className="text-xs text-slate-400 leading-relaxed">
            {IS_ROSE
              ? "Pour recevoir tes activités Garmin toute seule, choisis un mot de passe. Elles passent par GitHub, chiffrées : sans lui, impossible de les lire, et l'appli le demande sur tout nouvel appareil."
              : "Tes séances Garmin et ton carnet sont publiés sur GitHub, lisibles par tous. Avec un mot de passe, ils sont chiffrés : sans lui, impossible de les lire, et l'appli le demande sur tout nouvel appareil."}
          </p>
          <button onClick={() => setFormOpen(true)} className="btn-accent-soft w-full py-2.5 text-sm">
            Choisir un mot de passe
          </button>
        </>
      )}

      {status.kind === 'libre' && formOpen && (
        <PasswordForm
          onCancel={() => setFormOpen(false)}
          onCreated={async (verrou, privateKey) => {
            const stored = { publicKey: verrou.publicKey, privateKey };
            await saveDeviceKey(stored);
            writePendingVerrou(verrou);
            adoptKey(stored);
            setPending(verrou);
            setFormOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PasswordForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (verrou: Verrou, privateKey: CryptoKey) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const ready = password.length >= MIN_PASSWORD_LENGTH && confirm === password;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { verrou, privateKey } = await createVerrou(password);
      await onCreated(verrou, privateKey);
    } catch {
      setError("Ce navigateur n'a pas pu créer le verrou.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input type="text" name="username" autoComplete="username" value="fitness-tracker" readOnly hidden />
      <label className="block">
        <span className="text-xs text-slate-400">Nouveau mot de passe</span>
        <span className="relative mt-1 block">
          <input
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field w-full px-3 py-2.5 pr-10 text-base"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500"
            aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            <EyeIcon className="w-5 h-5" off={visible} />
          </button>
        </span>
      </label>
      <label className="block">
        <span className="text-xs text-slate-400">Encore une fois</span>
        <input
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="field w-full mt-1 px-3 py-2.5 text-base"
        />
      </label>

      <p className={`text-xs ${tooShort ? 'text-amber-300' : 'text-slate-500'}`}>
        Au moins {MIN_PASSWORD_LENGTH} caractères. Une phrase de 3 ou 4 mots est facile à retenir et difficile à
        deviner.
      </p>
      {mismatch && <p className="text-xs text-amber-300">Les deux mots de passe ne sont pas identiques.</p>}
      <p className="text-xs text-slate-500 leading-relaxed">
        Note-le bien : il n'est enregistré nulle part, personne ne pourra le retrouver. Les données de ce téléphone,
        elles, restent toujours accessibles.
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn-soft flex-1 py-2.5 text-sm">
          Annuler
        </button>
        <button type="submit" disabled={!ready || busy} className="btn-primary flex-[2] py-2.5 text-sm">
          {busy ? 'Création…' : 'Créer le verrou'}
        </button>
      </div>
    </form>
  );
}

function PendingCode({ verrou, onRestart }: { verrou: Verrou; onRestart: () => void }) {
  const code = verrouToCode(verrou);
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Presse-papiers refusé : on sélectionne le texte pour une copie à la main.
      area.current?.select();
    }
  }

  return (
    <>
      <p className="text-xs text-slate-400 leading-relaxed">
        Ton mot de passe est enregistré sur cet appareil. Dernière étape : ce code doit être déposé sur GitHub.
        {IS_ROSE
          ? ' Envoie-le à ton mari, qui le transmettra à Claude. Le code ne contient pas ton mot de passe.'
          : ' Envoie-le à Claude dans votre conversation : il le dépose et chiffre tes données.'}
      </p>
      <textarea
        ref={area}
        readOnly
        value={code}
        rows={3}
        onFocus={(e) => e.currentTarget.select()}
        className="field w-full px-3 py-2 text-[11px] font-mono leading-snug break-all resize-none"
        aria-label="Code du verrou"
      />
      <button onClick={copy} className="btn-primary w-full py-2.5 text-sm">
        {copied ? 'Code copié' : 'Copier le code'}
      </button>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Le code ne contient pas ton mot de passe : sans lui, il ne permet de rien ouvrir.
      </p>
      <button onClick={onRestart} className="text-xs text-slate-500 underline underline-offset-4">
        Recommencer avec un autre mot de passe
      </button>
    </>
  );
}
