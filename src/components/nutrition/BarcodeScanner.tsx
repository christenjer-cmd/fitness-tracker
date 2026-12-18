import { useEffect, useRef, useState } from 'react';
import { useCoachStore } from '../../store/useCoachStore';
import { fetchProduct, isBarcode, productToFood, type ScannedProduct } from '../../coach/openFoodFacts';
import type { Food } from '../../types/coach';
import { BarcodeIcon } from '../icons';

interface Props {
  onFound: (food: Food) => void;
  /** Ouvre la saisie d'étiquette, avec le code scanné pour le retrouver ensuite. */
  onCreateManual: (code?: string) => void;
}

// BarcodeDetector existe sur Chrome Android mais pas encore dans les types du DOM.
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

type Phase =
  | { kind: 'camera' }
  | { kind: 'loading'; code: string }
  | { kind: 'preview'; product: ScannedProduct }
  | { kind: 'missing'; code: string }
  | { kind: 'offline'; code: string };

const fr = (n: number) => n.toLocaleString('fr-CH');

/**
 * Lit un code-barres avec la caméra arrière : détecteur natif quand le
 * navigateur en a un, sinon la bibliothèque ZXing, chargée seulement à ce
 * moment-là. La saisie au clavier reste toujours possible.
 */
export default function BarcodeScanner({ onFound, onCreateManual }: Props) {
  const customFoods = useCoachStore((s) => s.customFoods);
  const addCustomFood = useCoachStore((s) => s.addCustomFood);
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'camera' });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const handled = useRef(false);
  const stopCamera = useRef<() => void>(() => {});

  async function handle(raw: string) {
    const code = raw.trim();
    if (!isBarcode(code) || handled.current) return;
    handled.current = true;
    stopCamera.current();

    // Déjà scanné : on le retrouve sans réseau.
    const known = customFoods.find((f) => f.barcode === code);
    if (known) {
      onFound(known);
      return;
    }
    setPhase({ kind: 'loading', code });
    try {
      const product = await fetchProduct(code);
      setPhase(product ? { kind: 'preview', product } : { kind: 'missing', code });
    } catch {
      setPhase({ kind: 'offline', code });
    }
  }

  useEffect(() => {
    if (phase.kind !== 'camera') return;
    handled.current = false;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    let zxingControls: { stop: () => void } | null = null;

    const stop = () => {
      cancelled = true;
      window.clearInterval(timer);
      zxingControls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
    stopCamera.current = stop;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Caméra indisponible sur ce navigateur : tape le code ci-dessous.');
        return;
      }
      const constraints: MediaStreamConstraints = {
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      };
      try {
        const Native = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
        if (Native) {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (cancelled || !video.current) return stop();
          video.current.srcObject = stream;
          await video.current.play();
          const detector = new Native({ formats: FORMATS });
          timer = window.setInterval(async () => {
            if (!video.current || video.current.readyState < 2) return;
            try {
              const codes = await detector.detect(video.current);
              if (codes[0]?.rawValue) handle(codes[0].rawValue);
            } catch {
              // Image illisible : on retente au tour suivant.
            }
          }, 250);
        } else {
          const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
            import('@zxing/browser'),
            import('@zxing/library'),
          ]);
          if (cancelled || !video.current) return;
          const hints = new Map();
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.UPC_A,
            BarcodeFormat.UPC_E,
          ]);
          const reader = new BrowserMultiFormatReader(hints);
          zxingControls = await reader.decodeFromConstraints(constraints, video.current, (result) => {
            if (result) handle(result.getText());
          });
          if (cancelled) zxingControls.stop();
        }
      } catch (error) {
        const name = (error as DOMException)?.name;
        setCameraError(
          name === 'NotAllowedError'
            ? 'Accès à la caméra refusé. Autorise-le dans les réglages du navigateur, ou tape le code.'
            : 'Impossible d’ouvrir la caméra. Tape le code imprimé sous les barres.'
        );
      }
    }

    start();
    return stop;
    // handle lit customFoods au moment de l'appel ; relancer la caméra à chaque
    // changement de la liste n'apporterait rien.
  }, [phase.kind]);

  function retry() {
    setCameraError(null);
    setTyped('');
    setPhase({ kind: 'camera' });
  }

  function save(product: ScannedProduct) {
    onFound(addCustomFood(productToFood(product)));
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
      {phase.kind === 'camera' && (
        <>
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] border border-white/10">
            <video ref={video} className="w-full h-full object-cover" playsInline muted autoPlay />
            {!cameraError && (
              <div className="absolute inset-0 grid place-items-center pointer-events-none">
                <div className="w-3/4 h-1/3 rounded-xl border-2 border-accent/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}
            {cameraError && (
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                <p className="text-sm text-slate-300">{cameraError}</p>
              </div>
            )}
          </div>
          {!cameraError && (
            <p className="text-xs text-slate-500 text-center">Centre le code-barres dans le cadre, il se lit tout seul.</p>
          )}
        </>
      )}

      {phase.kind === 'loading' && (
        <div className="card p-6 text-center">
          <BarcodeIcon className="w-8 h-8 text-accent mx-auto animate-pulse" />
          <p className="text-sm text-slate-300 mt-2">Recherche du produit {phase.code}...</p>
        </div>
      )}

      {phase.kind === 'preview' && (
        <div className="card p-4">
          <p className="label-micro">Produit trouvé</p>
          <p className="text-base font-semibold mt-1">{phase.product.name}</p>
          {phase.product.brand && <p className="text-xs text-slate-500">{phase.product.brand}</p>}
          <div className="grid grid-cols-4 gap-2 mt-3 text-center">
            {[
              { label: 'kcal', value: fr(phase.product.kcal) },
              { label: 'prot.', value: `${fr(phase.product.protein)} g` },
              { label: 'gluc.', value: `${fr(phase.product.carbs)} g` },
              { label: 'lip.', value: `${fr(phase.product.fat)} g` },
            ].map((t) => (
              <div key={t.label} className="bg-black/25 border border-white/[0.06] rounded-xl py-2">
                <p className="text-sm font-bold tabular-nums">{t.value}</p>
                <p className="text-[10px] text-slate-500">{t.label}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Pour 100 {phase.product.unit}
            {phase.product.portion ? ` · portion de ${phase.product.portion.grams} ${phase.product.unit}` : ''}. Données
            Open Food Facts, saisies par des bénévoles : un coup d’œil à l’étiquette ne fait pas de mal.
          </p>
          {phase.product.incomplete ? (
            <>
              <p className="text-xs text-amber-300 mt-3">Les calories manquent sur cette fiche.</p>
              <button onClick={() => onCreateManual(phase.product.code)} className="btn-primary w-full py-3 mt-2">
                Saisir l’étiquette
              </button>
            </>
          ) : (
            <button onClick={() => save(phase.product)} className="btn-primary w-full py-3 mt-3">
              Choisir la quantité
            </button>
          )}
          <button onClick={retry} className="btn-soft w-full py-2.5 mt-2 text-sm">
            Scanner un autre produit
          </button>
        </div>
      )}

      {(phase.kind === 'missing' || phase.kind === 'offline') && (
        <div className="card p-4">
          <p className="text-sm font-semibold">
            {phase.kind === 'missing' ? 'Produit inconnu' : 'Pas de connexion'}
          </p>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            {phase.kind === 'missing'
              ? `Le code ${phase.code} n’est pas dans Open Food Facts. Crée l’aliment depuis l’étiquette : il sera retrouvé au prochain scan.`
              : 'La recherche du produit demande Internet. Réessaie plus tard ou saisis l’étiquette.'}
          </p>
          <button onClick={() => onCreateManual(phase.code)} className="btn-primary w-full py-3 mt-3">
            Saisir l’étiquette
          </button>
          <button onClick={retry} className="btn-soft w-full py-2.5 mt-2 text-sm">
            Réessayer
          </button>
        </div>
      )}

      {(phase.kind === 'camera' || phase.kind === 'missing' || phase.kind === 'offline') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handled.current = false;
            handle(typed);
          }}
          className="flex gap-2"
        >
          <input
            inputMode="numeric"
            value={typed}
            onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))}
            placeholder="Ou tape le code (8 à 14 chiffres)"
            className="field flex-1 min-w-0 px-3 py-2.5 text-sm"
            aria-label="Code-barres"
          />
          <button type="submit" disabled={!isBarcode(typed)} className="btn-accent-soft px-4 text-sm shrink-0">
            Chercher
          </button>
        </form>
      )}
    </div>
  );
}
