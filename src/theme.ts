/**
 * Couleur du thème pour les SVG et les styles en ligne : lue dans les variables
 * CSS de src/index.css, elle suit la version (sombre ou rose).
 * Toujours passée par `style` : un attribut SVG comme fill="var(...)" n'est pas
 * compris partout.
 */
export function themeColor(name: string, alpha = 1): string {
  return alpha === 1 ? `rgb(var(--c-${name}))` : `rgb(var(--c-${name}) / ${alpha})`;
}
