// Le défilement adouci des pages (bibliothèque Lenis) : à la molette, la page glisse jusqu'à sa place au lieu d'y sauter.
// Lenis garde le vrai défilement du navigateur : les blocs collants (les piles d'étapes), le clavier et les lecteurs
// d'écran marchent comme avant. Au doigt, rien ne change. Si le système demande moins d'animations, Lenis ne lisse rien.
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

/**
 * `page` : l'élément qui défile, et `contenu` ce qu'il contient ; sans eux, c'est la fenêtre.
 * Les fenêtres de dialogue et tout ce qui défile à l'intérieur de la page gardent leur défilement à eux.
 */
export function adoucirDefilement(page, contenu) {
  return new Lenis({
    ...(page ? { wrapper: page, content: contenu } : {}),
    autoRaf: true,
    anchors: true,
    allowNestedScroll: true,
    prevent: (element) => element.nodeName === 'DIALOG',
  });
}
