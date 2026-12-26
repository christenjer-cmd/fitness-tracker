/**
 * Chiffrement des fichiers publiés, côté scripts (synchro Garmin, déploiement).
 *
 * Même format que src/vault.ts, qui fait foi : les scripts n'ont besoin que de
 * la clé publique du verrou (public/verrou.json) et ne voient jamais le mot de
 * passe. Seule l'app, avec le mot de passe, peut relire les fichiers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';

const { subtle } = webcrypto;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const HKDF_INFO = 'fitness-tracker chiffre v1';
const CODE_PREFIX = 'FTV1.';

/** Fichiers de données publiés dans public/, à ne jamais laisser en clair. */
export const DATA_FILES = ['garmin-data.json', 'garmin-recent.json', 'carnet-notes.json'];
export const VERROU_FILE = 'verrou.json';

export function isVerrou(value) {
  return (
    !!value &&
    value.format === 'fitness-verrou' &&
    value.version === 1 &&
    typeof value.publicKey === 'string' &&
    typeof value.wrappedKey === 'string' &&
    typeof value.iv === 'string' &&
    value.kdf?.name === 'PBKDF2' &&
    typeof value.kdf.salt === 'string' &&
    Number.isFinite(value.kdf.iterations)
  );
}

export function isEncryptedFile(value) {
  return !!value && value.format === 'fitness-chiffre' && value.version === 1;
}

/** Lit public/verrou.json. Renvoie null si le site n'est pas protégé. */
export function readVerrou(publicDir) {
  const file = path.join(publicDir, VERROU_FILE);
  if (!fs.existsSync(file)) return null;
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!isVerrou(value)) throw new Error(`${VERROU_FILE} est illisible ou d'un format inconnu.`);
  return value;
}

/** Décode le code affiché par l'app (« FTV1.… »). */
export function codeToVerrou(code) {
  const trimmed = String(code).trim();
  if (!trimmed.startsWith(CODE_PREFIX)) return null;
  try {
    const json = Buffer.from(trimmed.slice(CODE_PREFIX.length), 'base64url').toString('utf8');
    const value = JSON.parse(json);
    return isVerrou(value) ? value : null;
  } catch {
    return null;
  }
}

/** Chiffre un texte pour la clé publique du verrou. */
export async function encryptFor(publicKeyB64, text) {
  const recipientRaw = Buffer.from(publicKeyB64, 'base64');
  const recipient = await subtle.importKey('raw', recipientRaw, CURVE, false, []);
  const ephemeral = await subtle.generateKey(CURVE, true, ['deriveBits']);
  const ephemeralRaw = Buffer.from(await subtle.exportKey('raw', ephemeral.publicKey));
  const shared = await subtle.deriveBits({ name: 'ECDH', public: recipient }, ephemeral.privateKey, 256);
  const hkdf = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: ephemeralRaw, info: Buffer.from(HKDF_INFO, 'utf8') },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const data = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: recipientRaw },
    key,
    Buffer.from(text, 'utf8')
  );
  return {
    format: 'fitness-chiffre',
    version: 1,
    publicKey: publicKeyB64,
    ephemeral: ephemeralRaw.toString('base64'),
    iv: Buffer.from(iv).toString('base64'),
    data: Buffer.from(data).toString('base64'),
  };
}

/** Écrit un objet chiffré pour le verrou, à la place du fichier en clair. */
export async function writeEncrypted(file, value, verrou) {
  const encrypted = await encryptFor(verrou.publicKey, JSON.stringify(value));
  fs.writeFileSync(file, JSON.stringify(encrypted) + '\n', 'utf8');
}

/**
 * Chiffre sur place les fichiers de données encore en clair.
 * Renvoie la liste des fichiers chiffrés.
 */
export async function encryptDataFiles(publicDir, verrou) {
  const done = [];
  for (const name of DATA_FILES) {
    const file = path.join(publicDir, name);
    if (!fs.existsSync(file)) continue;
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (isEncryptedFile(value)) {
      if (value.publicKey !== verrou.publicKey) {
        // Chiffré pour un ancien verrou : impossible à rouvrir sans l'ancienne clé.
        console.warn(`${name} est chiffré pour un autre verrou, il ne pourra pas être lu.`);
      }
      continue;
    }
    await writeEncrypted(file, value, verrou);
    done.push(name);
  }
  return done;
}
