import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  deletePhoto,
  listPhotos,
  onPhotosChanged,
  POSE_LABELS,
  resizeImage,
  savePhoto,
  type Pose,
  type ProgressPhoto,
} from '../../coach/photos';
import { daysBetween, formatKg, formatShort, weightTrend } from '../../coach/plan';
import { useCoachStore } from '../../store/useCoachStore';
import { CameraIcon, CloseIcon, TrashIcon } from '../icons';

/** Liste des photos, tenue à jour quand une autre carte en ajoute ou en supprime. */
export function usePhotos() {
  const [photos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      listPhotos()
        .then((list) => alive && setPhotos(list))
        .catch(() => alive && setPhotos([]));
    load();
    const off = onPhotosChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return photos;
}

function trendAt(points: { date: string; trend: number }[], date: string): number | undefined {
  let found: number | undefined;
  for (const p of points) if (p.date <= date) found = p.trend;
  return found ?? points[0]?.trend;
}

function Viewer({ photo, onClose }: { photo: ProgressPhoto; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 bg-ink/95 backdrop-blur-md z-40 flex flex-col" role="dialog" aria-modal="true">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-sm font-semibold">
          {POSE_LABELS[photo.pose]} · {formatShort(photo.date)}
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              if (!window.confirm('Supprimer cette photo ?')) return;
              await deletePhoto(photo.id);
              onClose();
            }}
            className="btn-soft px-3 py-2 text-xs flex items-center gap-1.5"
          >
            <TrashIcon className="w-3.5 h-3.5" />
            Supprimer
          </button>
          <button onClick={onClose} className="p-2 text-slate-400" aria-label="Fermer">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 grid place-items-center p-3">
        <img src={photo.dataUrl} alt={`Photo ${POSE_LABELS[photo.pose]} du ${formatShort(photo.date)}`} className="max-w-full max-h-full rounded-2xl object-contain" />
      </div>
    </div>,
    document.body
  );
}

export default function PhotosSection({ today }: { today: string }) {
  const photos = usePhotos();
  const weights = useCoachStore((s) => s.weights);
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const [pose, setPose] = useState<Pose>('face');
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null);
  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const input = useRef<HTMLInputElement>(null);

  const ofPose = useMemo(() => (photos ?? []).filter((p) => p.pose === pose), [photos, pose]);
  const left = ofPose.find((p) => p.id === leftId) ?? ofPose[0];
  const right = ofPose.find((p) => p.id === rightId) ?? ofPose[ofPose.length - 1];
  const last = photos && photos.length > 0 ? photos[photos.length - 1] : undefined;
  const sinceLast = last ? daysBetween(last.date, today) : undefined;

  async function add(file: File) {
    setBusy(true);
    setError(null);
    try {
      const image = await resizeImage(file);
      await savePhoto({ id: crypto.randomUUID(), date, pose, ...image });
      setRightId('');
    } catch {
      setError('Impossible de lire cette image.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-4" id="photos">
      <div className="flex items-center gap-2 mb-1">
        <CameraIcon className="w-4 h-4 text-slate-500" />
        <p className="label-micro">Photos de progression</p>
      </div>
      <p className="text-xs text-slate-500 leading-relaxed">
        Une fois par mois, même lumière, même pose, le matin. En recomposition, le miroir change souvent
        avant la balance. Les photos restent sur ce téléphone.
      </p>
      {sinceLast !== undefined && sinceLast >= 28 && (
        <p className="text-xs text-amber-300 mt-2">Dernière photo il y a {sinceLast} jours : c’est le moment.</p>
      )}

      <div className="flex gap-1 mt-3">
        {(Object.keys(POSE_LABELS) as Pose[]).map((p) => (
          <button
            key={p}
            onClick={() => {
              setPose(p);
              setLeftId('');
              setRightId('');
            }}
            className={pose === p ? 'chip-on' : 'chip-off'}
          >
            {POSE_LABELS[p]}
          </button>
        ))}
      </div>

      {left && right && left.id !== right.id ? (
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-2">
            {[left, right].map((p, i) => {
              const kg = trendAt(trend, p.date);
              return (
                <figure key={i} className="min-w-0">
                  <button onClick={() => setViewing(p)} className="block w-full">
                    <img
                      src={p.dataUrl}
                      alt={`${POSE_LABELS[p.pose]} du ${formatShort(p.date)}`}
                      className="w-full aspect-[3/4] object-cover rounded-xl border border-white/10"
                    />
                  </button>
                  <select
                    value={p.id}
                    onChange={(e) => (i === 0 ? setLeftId(e.target.value) : setRightId(e.target.value))}
                    className="field w-full mt-1.5 px-2 py-1.5 text-xs"
                    aria-label={i === 0 ? 'Photo de gauche' : 'Photo de droite'}
                  >
                    {ofPose.map((o) => (
                      <option key={o.id} value={o.id}>
                        {formatShort(o.date)}
                      </option>
                    ))}
                  </select>
                  {kg !== undefined && (
                    <figcaption className="text-[11px] text-slate-500 mt-1 text-center">
                      Tendance {formatKg(kg)} kg
                    </figcaption>
                  )}
                </figure>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-600 mt-2 text-center">
            {daysBetween(left.date, right.date)} jours d’écart
          </p>
        </div>
      ) : ofPose.length === 1 ? (
        <button onClick={() => setViewing(ofPose[0])} className="mt-3 block w-1/2 mx-auto">
          <img
            src={ofPose[0].dataUrl}
            alt={`${POSE_LABELS[pose]} du ${formatShort(ofPose[0].date)}`}
            className="w-full aspect-[3/4] object-cover rounded-xl border border-white/10"
          />
          <span className="block text-[11px] text-slate-500 mt-1">
            {formatShort(ofPose[0].date)} · la comparaison apparaîtra avec la deuxième photo
          </span>
        </button>
      ) : (
        photos !== null && (
          <p className="text-sm text-slate-400 mt-3">
            Aucune photo de {POSE_LABELS[pose].toLowerCase()} pour l’instant. La photo du jour 1 est la plus
            précieuse : c’est elle qui montrera le chemin parcouru.
          </p>
        )
      )}

      {ofPose.length > 2 && (
        <div className="flex gap-1.5 overflow-x-auto mt-3 pb-1">
          {ofPose.map((p) => (
            <button key={p.id} onClick={() => setViewing(p)} className="shrink-0">
              <img
                src={p.dataUrl}
                alt={`${POSE_LABELS[p.pose]} du ${formatShort(p.date)}`}
                className="w-14 h-[4.6rem] object-cover rounded-lg border border-white/10"
              />
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-2 mt-3">
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value || today)}
          className="field px-2 py-2 text-sm min-w-0 flex-1"
          aria-label="Date de la photo"
        />
        <button
          onClick={() => input.current?.click()}
          disabled={busy}
          className="btn-accent-soft px-4 text-sm shrink-0 flex items-center gap-1.5"
        >
          <CameraIcon className="w-4 h-4" />
          {busy ? 'Ajout...' : `Ajouter (${POSE_LABELS[pose].toLowerCase()})`}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) add(f);
            e.target.value = '';
          }}
        />
      </div>
      {error && <p className="text-xs text-amber-400 mt-2">{error}</p>}

      {viewing && <Viewer photo={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
