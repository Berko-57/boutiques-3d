// Logo Boutik.
//
// ⚠️ PROVISOIRE. La charte demande de toujours placer le fichier officiel, jamais de retaper le mot.
// Ces tracés redessinent le logotype d'après la page « La construction » de la charte, pour que l'écran
// fonctionne en attendant. Pour la mise en ligne, remplacer TRACE_B et TRACE_RESTE par le contenu des
// fichiers du dossier 3-logos (boutik-bleu-nuit.svg, boutik-violet-et-bleu-nuit.svg, boutik-blanc.svg…),
// sans rien modifier d'autre.
//
// Variantes autorisées par la charte, selon le fond :
//   fond violet, vert ou orange → tout en bleu nuit
//   fond blanc ou très clair    → bleu nuit, ou B violet et lettres bleu nuit (à partir de 160 px de large)
//   fond bleu nuit              → blanc cassé, ou B vert et lettres blanches
// Jamais de B seul à côté du logotype complet.

export const TRACE_B =
  'M206 97H484V182L421 278C480 282 515 330 515 388C515 447 472 493 420 493H206Z' +
  'M302 182V409H390A26.5 26.5 0 0 0 390 356H327V280L386 182Z';

const TRACE_RESTE = [
  // o
  'M688 210A148 148 0 1 1 687.9 210ZM688 297A63 63 0 1 0 688.1 297Z',
  // u
  'M860 222H945V372A48 48 0 0 0 1041 372V222H1126V493H1044L1038 478C1015 498 990 505 968 505C905 505 860 460 860 395Z',
  // t
  'M1205 148H1290V222H1343V288C1280 288 1238 325 1238 372C1238 400 1255 420 1280 420C1305 420 1323 400 1325 370H1408C1408 450 1355 505 1280 505C1205 505 1152 450 1152 385C1152 345 1168 312 1190 288H1150V222H1205Z',
  // i (le point du i donne la marge de protection)
  'M1477 117A43 43 0 1 1 1476.9 117ZM1434 222H1521V493H1434Z',
  // k
  'M1546 122H1632V350L1725 222H1822L1740 335C1795 345 1830 392 1830 450V493H1725V458A46.5 46.5 0 0 0 1632 458V493H1546Z',
].join('');

// Diamètre du point du i, rapporté à la hauteur du logotype : c'est la marge vide sur les quatre côtés.
export const MARGE_LOGO = 86 / 408;

/**
 * @param {object} options
 * @param {'complet' | 'b'} [options.variante] logotype entier, ou B seul (quand la place manque)
 * @param {string} [options.lettres] couleur des lettres
 * @param {string} [options.b] couleur du B (par défaut celle des lettres)
 * @param {number} [options.hauteur] hauteur du dessin en pixels, hors marge
 * @param {boolean} [options.marge] ajoute la marge de protection autour
 */
export function logoBoutik({ variante = 'complet', lettres = 'var(--bk-bleu-nuit)', b = lettres, hauteur = 40, marge = true } = {}) {
  const complet = variante === 'complet';
  const boite = complet ? '206 97 1624 408' : '206 97 309 396';
  const ratio = complet ? 1624 / 408 : 309 / 396;
  const espace = marge ? Math.round(hauteur * MARGE_LOGO) : 0;
  return `<span class="bk-logo" style="display:inline-block;padding:${espace}px;line-height:0">
    <svg viewBox="${boite}" width="${Math.round(hauteur * ratio)}" height="${hauteur}" role="img" aria-label="Boutik">
      <path fill="${b}" fill-rule="evenodd" d="${TRACE_B}"/>
      ${complet ? `<path fill="${lettres}" fill-rule="evenodd" d="${TRACE_RESTE}"/>` : ''}
    </svg>
  </span>`;
}
