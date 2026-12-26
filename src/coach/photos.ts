import { storageName } from '../variant';
// Photos de progression, rangées dans IndexedDB : elles ne quittent jamais le
// téléphone, sauf dans une sauvegarde exportée à la main.
//
// Le rapport recommande des photos mensuelles standardisées (même lumière,
// même pose) : en recomposition, le miroir change souvent avant la balance.

export type Pose = 'face' | 'profil' | 'dos';

export const POSE_LABELS: Record<Pose, string> = {
  face: 'Face',
  profil: 'Profil',
  dos: 'Dos',
};

export interface ProgressPhoto {
  id: string;
  date: string;
  pose: Pose;
  /** Image JPEG redimensionnée, encodée en data URL. */
  dataUrl: string;
  width: number;
  height: number;
}

const DB_NAME = storageName('fitness-photos');
const STORE = 'photos';
const CHANGED = 'fitness-photos-changed';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = run(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(request ? request.result : undefined);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function notify() {
  window.dispatchEvent(new Event(CHANGED));
}

/** Prévient quand une photo est ajoutée, supprimée ou restaurée. */
export function onPhotosChanged(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  return () => window.removeEventListener(CHANGED, listener);
}

export async function listPhotos(): Promise<ProgressPhoto[]> {
  if (typeof indexedDB === 'undefined') return [];
  const all = (await withStore<ProgressPhoto[]>('readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
}

export async function savePhoto(photo: ProgressPhoto): Promise<void> {
  await withStore('readwrite', (s) => s.put(photo));
  notify();
}

export async function deletePhoto(id: string): Promise<void> {
  await withStore('readwrite', (s) => s.delete(id));
  notify();
}

/** Remplace toutes les photos, pour la restauration d'une sauvegarde. */
export async function replaceAllPhotos(photos: ProgressPhoto[]): Promise<void> {
  await withStore('readwrite', (s) => {
    s.clear();
    for (const p of photos) s.put(p);
  });
  notify();
}

/**
 * Réduit la photo à 1080 pixels sur son plus grand côté, en JPEG. Une photo de
 * téléphone passe ainsi de plusieurs mégaoctets à environ 200 ko.
 */
export function resizeImage(file: File, maxSide = 1080): Promise<Omit<ProgressPhoto, 'id' | 'date' | 'pose'>> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const width = Math.round(img.naturalWidth * scale);
      const height = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) {
        reject(new Error('canvas indisponible'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.82), width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image illisible'));
    };
    img.src = url;
  });
}

export function isPhoto(value: unknown): value is ProgressPhoto {
  const p = value as ProgressPhoto;
  return (
    !!p &&
    typeof p.id === 'string' &&
    typeof p.date === 'string' &&
    typeof p.dataUrl === 'string' &&
    p.dataUrl.startsWith('data:image/') &&
    (p.pose === 'face' || p.pose === 'profil' || p.pose === 'dos')
  );
}
