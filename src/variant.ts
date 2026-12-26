/**
 * Deux versions de l'app sortent du même code :
 * - « neon » : la version d'origine, sombre et verte, avec le carnet ;
 * - « rose » : une version claire et rose, avec son propre programme ménageant
 *   les articulations.
 * Chacune a sa synchro Garmin (son compte) et son mot de passe (son verrou).
 *
 * La version est fixée à la construction (VITE_VARIANT), chacune a son adresse.
 * Les deux partagent le même domaine, donc le même stockage navigateur : les
 * clés de stockage de la version rose portent un préfixe pour ne jamais se mêler.
 */
export type Variant = 'neon' | 'rose';

export const VARIANT: Variant = import.meta.env.VITE_VARIANT === 'rose' ? 'rose' : 'neon';
export const IS_ROSE = VARIANT === 'rose';

/** Nom de stockage propre à la version : inchangé pour la version d'origine. */
export function storageName(name: string): string {
  return IS_ROSE ? `rose-${name}` : name;
}
