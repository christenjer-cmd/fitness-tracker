/**
 * Verrou des données publiées sur GitHub.
 *
 * Le dépôt est public : les fichiers de données (séances Garmin, carnet) y sont
 * donc chiffrés, et seul le mot de passe permet de les relire.
 *
 * Fonctionnement, à clé publique pour que personne d'autre n'ait besoin du mot
 * de passe :
 * - à la création, l'app tire une paire de clés (ECDH P-256). La clé privée est
 *   chiffrée avec une clé tirée du mot de passe (PBKDF2, 600 000 tours) ;
 * - le « verrou » (public/verrou.json) contient la clé publique et la clé privée
 *   chiffrée. Il peut être publié : sans le mot de passe, il ne sert à rien ;
 * - les scripts (synchro Garmin, déploiement) chiffrent avec la seule clé
 *   publique, sans jamais connaître le mot de passe ;
 * - l'app déchiffre avec la clé privée, retrouvée grâce au mot de passe, puis
 *   gardée sur l'appareil sous une forme non exportable.
 *
 * Le format est partagé avec scripts/lib/chiffrement.mjs : les deux doivent
 * rester identiques.
 */

import { storageName } from './variant';

export const VERROU_FILE = 'verrou.json';
export const MIN_PASSWORD_LENGTH = 10;

const PBKDF2_ITERATIONS = 600_000;
const CODE_PREFIX = 'FTV1.';
const HKDF_INFO = 'fitness-tracker chiffre v1';
const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const;

export interface Verrou {
  format: 'fitness-verrou';
  version: 1;
  /** Clé publique brute (65 octets), en base64. */
  publicKey: string;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  iv: string;
  /** Clé privée PKCS#8 chiffrée en AES-GCM, liée à la clé publique. */
  wrappedKey: string;
}

export interface EncryptedFile {
  format: 'fitness-chiffre';
  version: 1;
  /** Clé publique du destinataire, pour repérer un fichier chiffré pour un autre verrou. */
  publicKey: string;
  /** Clé éphémère de l'expéditeur. */
  ephemeral: string;
  iv: string;
  data: string;
}

/* ---------- base64 ---------- */

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  // Par paquets : String.fromCharCode(...tableau) déborde sur les gros fichiers.
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const utf8 = new TextEncoder();

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

/* ---------- reconnaissance ---------- */

export function isVerrou(value: unknown): value is Verrou {
  const v = value as Verrou | null;
  return (
    !!v &&
    v.format === 'fitness-verrou' &&
    v.version === 1 &&
    typeof v.publicKey === 'string' &&
    typeof v.wrappedKey === 'string' &&
    typeof v.iv === 'string' &&
    v.kdf?.name === 'PBKDF2' &&
    typeof v.kdf.salt === 'string' &&
    Number.isFinite(v.kdf.iterations)
  );
}

export function isEncryptedFile(value: unknown): value is EncryptedFile {
  const v = value as EncryptedFile | null;
  return (
    !!v &&
    v.format === 'fitness-chiffre' &&
    v.version === 1 &&
    typeof v.ephemeral === 'string' &&
    typeof v.iv === 'string' &&
    typeof v.data === 'string'
  );
}

/* ---------- mot de passe ---------- */

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** Crée un verrou neuf. La clé privée est renvoyée pour être gardée sur l'appareil. */
export async function createVerrou(
  password: string
): Promise<{ verrou: Verrou; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await passwordKey(password, salt, PBKDF2_ITERATIONS);
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: publicRaw }, key, pkcs8);

  const verrou: Verrou = {
    format: 'fitness-verrou',
    version: 1,
    publicKey: toBase64(publicRaw),
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: PBKDF2_ITERATIONS, salt: toBase64(salt) },
    iv: toBase64(iv),
    wrappedKey: toBase64(wrapped),
  };
  // Sur l'appareil, la clé ne doit plus pouvoir être exportée.
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, CURVE, false, ['deriveBits']);
  return { verrou, privateKey };
}

/** Rend la clé privée si le mot de passe est le bon, sinon null. */
export async function unlockVerrou(verrou: Verrou, password: string): Promise<CryptoKey | null> {
  const key = await passwordKey(password, fromBase64(verrou.kdf.salt), verrou.kdf.iterations);
  let pkcs8: ArrayBuffer;
  try {
    pkcs8 = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(verrou.iv), additionalData: fromBase64(verrou.publicKey) },
      key,
      fromBase64(verrou.wrappedKey)
    );
  } catch {
    // AES-GCM refuse de déchiffrer avec une mauvaise clé : mauvais mot de passe.
    return null;
  }
  return crypto.subtle.importKey('pkcs8', pkcs8, CURVE, false, ['deriveBits']);
}

/* ---------- fichiers ---------- */

async function fileKey(privateKey: CryptoKey, ephemeralRaw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const publicKey = await crypto.subtle.importKey('raw', ephemeralRaw, CURVE, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const hkdf = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: ephemeralRaw, info: utf8.encode(HKDF_INFO) },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

/** Déchiffre un fichier publié. Lève une erreur si la clé ne correspond pas. */
export async function decryptFile(file: EncryptedFile, privateKey: CryptoKey): Promise<string> {
  const key = await fileKey(privateKey, fromBase64(file.ephemeral));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(file.iv), additionalData: fromBase64(file.publicKey) },
    key,
    fromBase64(file.data)
  );
  return new TextDecoder().decode(plain);
}

/**
 * Chiffre un texte pour la clé publique d'un verrou. Les scripts Node ont leur
 * propre version : celle-ci sert aux tests et garde le format lisible ici.
 */
export async function encryptFor(publicKeyB64: string, text: string): Promise<EncryptedFile> {
  const recipientRaw = fromBase64(publicKeyB64);
  const recipient = await crypto.subtle.importKey('raw', recipientRaw, CURVE, false, []);
  const ephemeral = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const ephemeralRaw = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: recipient }, ephemeral.privateKey, 256);
  const hkdf = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: ephemeralRaw, info: utf8.encode(HKDF_INFO) },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = randomBytes(12);
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: recipientRaw },
    key,
    utf8.encode(text)
  );
  return {
    format: 'fitness-chiffre',
    version: 1,
    publicKey: publicKeyB64,
    ephemeral: toBase64(ephemeralRaw),
    iv: toBase64(iv),
    data: toBase64(data),
  };
}

/* ---------- code à transmettre ---------- */

/** Le verrou en une seule ligne, facile à copier sans abîmer les guillemets. */
export function verrouToCode(verrou: Verrou): string {
  const b64 = toBase64(utf8.encode(JSON.stringify(verrou)));
  return CODE_PREFIX + b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function codeToVerrou(code: string): Verrou | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith(CODE_PREFIX)) return null;
  try {
    const b64 = trimmed.slice(CODE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(fromBase64(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    const value = JSON.parse(json);
    return isVerrou(value) ? value : null;
  } catch {
    return null;
  }
}

/* ---------- clé gardée sur l'appareil ---------- */

const DB_NAME = storageName('fitness-verrou');
const STORE = 'cles';
const DEVICE_KEY = 'appareil';

export interface StoredKey {
  publicKey: string;
  privateKey: CryptoKey;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** La clé est rangée telle quelle : le navigateur la garde sans jamais l'exposer. */
export async function saveDeviceKey(key: StoredKey): Promise<boolean> {
  try {
    await withStore('readwrite', (store) => store.put(key, DEVICE_KEY));
    return true;
  } catch {
    return false;
  }
}

export async function loadDeviceKey(): Promise<StoredKey | null> {
  try {
    const value = await withStore<StoredKey | undefined>('readonly', (store) => store.get(DEVICE_KEY));
    return value && typeof value.publicKey === 'string' && value.privateKey ? value : null;
  } catch {
    return null;
  }
}

export async function forgetDeviceKey(): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(DEVICE_KEY));
  } catch {
    // Rien à oublier.
  }
}

/* ---------- verrou en ligne ---------- */

const CACHE_KEY = storageName('fitness-verrou-cache');

export function readCachedVerrou(): Verrou | null {
  try {
    const value = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return isVerrou(value) ? value : null;
  } catch {
    return null;
  }
}

function writeCachedVerrou(verrou: Verrou | null) {
  if (verrou) localStorage.setItem(CACHE_KEY, JSON.stringify(verrou));
  else localStorage.removeItem(CACHE_KEY);
}

/**
 * Lit le verrou publié. 'absent' : le site n'est pas protégé. 'injoignable' :
 * hors ligne, on se rabat alors sur la dernière copie connue.
 */
export async function fetchVerrou(timeoutMs = 4000): Promise<Verrou | 'absent' | 'injoignable'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${VERROU_FILE}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.status === 404) {
      writeCachedVerrou(null);
      return 'absent';
    }
    if (!response.ok) return 'injoignable';
    const value = await response.json().catch(() => null);
    if (!isVerrou(value)) {
      // Une page d'erreur servie à la place du fichier : pas de verrou publié.
      writeCachedVerrou(null);
      return 'absent';
    }
    writeCachedVerrou(value);
    return value;
  } catch {
    return 'injoignable';
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- verrou créé, pas encore publié ---------- */

const PENDING_KEY = storageName('fitness-verrou-attente');

export function readPendingVerrou(): Verrou | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null');
    return isVerrou(value) ? value : null;
  } catch {
    return null;
  }
}

export function writePendingVerrou(verrou: Verrou | null) {
  if (verrou) localStorage.setItem(PENDING_KEY, JSON.stringify(verrou));
  else localStorage.removeItem(PENDING_KEY);
}
