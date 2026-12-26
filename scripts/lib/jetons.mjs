/**
 * Conserve la session Garmin d'un passage à l'autre de la synchro automatique.
 *
 * Garmin limite les connexions complètes venant des serveurs de GitHub
 * (réponse 429). Une fois connecté, le jeton de session (OAuth1, valable
 * environ un an, et OAuth2, renouvelé à partir du premier) suffit : on le garde
 * dans le cache de GitHub Actions pour ne plus se reconnecter à chaque passage.
 *
 * Le dépôt est public : le fichier est chiffré (AES-256-GCM) avec une clé tirée
 * d'un secret du dépôt (scrypt). Un secret n'est jamais transmis aux workflows
 * lancés depuis un fork, donc même lisible, le cache reste inexploitable.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const FORMAT = 'garmin-jetons';

function keyFrom(secret, salt) {
  return crypto.scryptSync(secret, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

/** Chiffre `{ oauth1, oauth2 }` dans `file`. */
export function sealTokens(file, tokens, secret) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFrom(secret, salt), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
  const sealed = {
    format: FORMAT,
    version: 1,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(sealed), { encoding: 'utf8', mode: 0o600 });
}

/**
 * Relit les jetons. Renvoie null si le fichier manque, s'il est abîmé ou s'il a
 * été chiffré avec un autre secret (mot de passe Garmin changé) : on refait
 * alors simplement une connexion complète.
 */
export function openTokens(file, secret) {
  if (!fs.existsSync(file)) return null;
  try {
    const sealed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (sealed?.format !== FORMAT || sealed.version !== 1) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      keyFrom(secret, Buffer.from(sealed.salt, 'base64')),
      Buffer.from(sealed.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'));
    const text = Buffer.concat([decipher.update(Buffer.from(sealed.data, 'base64')), decipher.final()]).toString('utf8');
    const tokens = JSON.parse(text);
    return tokens?.oauth1 && tokens?.oauth2 ? tokens : null;
  } catch {
    return null;
  }
}
