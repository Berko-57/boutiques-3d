// Silhouettes des vêtements, en mètres. Origine en haut au centre (col ou taille), y vers le bas.
// La même forme sert au modèle 3D et à l'image de la vue classique.

// Moitié droite de chaque silhouette, du haut vers le bas. Elle est ensuite recopiée en miroir.
const HAUT_MANCHES_LONGUES = [
  [0, -0.035], [0.05, -0.025], [0.085, 0], [0.25, -0.05], [0.39, -0.6],
  [0.3, -0.63], [0.25, -0.27], [0.255, -0.66], [0, -0.66],
];
const JAMBES = [[0, 0], [0.2, 0], [0.22, -0.2], [0.19, -1.0], [0.04, -1.0], [0, -0.28]];

const DEMI = {
  tshirt: [
    [0, -0.06], [0.05, -0.045], [0.09, 0], [0.24, -0.04], [0.4, -0.16],
    [0.34, -0.27], [0.25, -0.2], [0.24, -0.68], [0, -0.68],
  ],
  debardeur: [
    [0, -0.13], [0.06, -0.1], [0.095, 0], [0.15, 0], [0.16, -0.17],
    [0.23, -0.25], [0.225, -0.66], [0, -0.66],
  ],
  chemise: [
    [0, -0.04], [0.04, -0.03], [0.075, 0], [0.23, -0.045], [0.36, -0.6],
    [0.285, -0.625], [0.235, -0.25], [0.24, -0.72], [0, -0.75],
  ],
  pull: HAUT_MANCHES_LONGUES,
  sweat: HAUT_MANCHES_LONGUES,
  veste: [
    [0, -0.05], [0.045, -0.035], [0.08, 0], [0.25, -0.05], [0.39, -0.62],
    [0.3, -0.645], [0.25, -0.26], [0.265, -0.74], [0, -0.74],
  ],
  manteau: [
    [0, -0.05], [0.045, -0.035], [0.08, 0], [0.26, -0.05], [0.4, -0.66],
    [0.31, -0.685], [0.26, -0.27], [0.29, -1.02], [0, -1.02],
  ],
  robe: [
    [0, -0.07], [0.05, -0.05], [0.085, 0], [0.22, -0.04], [0.31, -0.15],
    [0.25, -0.22], [0.2, -0.17], [0.17, -0.4], [0.33, -1.0], [0, -1.02],
  ],
  pantalon: JAMBES,
  short: [[0, 0], [0.2, 0], [0.24, -0.42], [0.04, -0.42], [0, -0.22]],
  jupe: [[0, 0], [0.17, 0], [0.3, -0.55], [0, -0.57]],
};

const CEINTURE = { poly: [[-0.2, 0], [0.2, 0], [0.205, -0.045], [-0.205, -0.045]] };
const COL_ROND = { poly: [[-0.085, 0], [-0.05, -0.025], [0, -0.035], [0.05, -0.025], [0.085, 0], [0.1, -0.012], [0.058, -0.045], [0, -0.057], [-0.058, -0.045], [-0.1, -0.012]] };
const BORD_COTE = { poly: [[-0.255, -0.615], [0.255, -0.615], [0.255, -0.66], [-0.255, -0.66]] };
const POIGNET = { poly: [[0.378, -0.555], [0.39, -0.6], [0.3, -0.63], [0.292, -0.585]], miroir: true };

// Détails posés sur la face avant, dans un ton voisin. `miroir` recopie le détail à gauche.
const DETAILS_BRUTS = {
  tshirt: [
    { poly: [[-0.09, 0], [-0.05, -0.045], [0, -0.06], [0.05, -0.045], [0.09, 0], [0.105, -0.012], [0.058, -0.065], [0, -0.082], [-0.058, -0.065], [-0.105, -0.012]] },
    { poly: [[0.07, -0.22], [0.16, -0.22], [0.16, -0.31], [0.115, -0.33], [0.07, -0.31]] },
  ],
  debardeur: [
    { poly: [[0.095, 0], [0.06, -0.1], [0, -0.13], [-0.06, -0.1], [-0.095, 0], [-0.11, 0], [-0.07, -0.115], [0, -0.148], [0.07, -0.115], [0.11, 0]] },
    { poly: [[-0.225, -0.63], [0.225, -0.63], [0.225, -0.66], [-0.225, -0.66]] },
  ],
  chemise: [
    { poly: [[0.075, 0], [0.006, -0.115], [0.115, -0.09]], miroir: true },
    { poly: [[-0.012, -0.1], [0.012, -0.1], [0.012, -0.75], [-0.012, -0.75]] },
    { poly: [[0.07, -0.2], [0.15, -0.2], [0.15, -0.29], [0.07, -0.29]] },
    { point: [0, -0.17, 0.008] }, { point: [0, -0.29, 0.008] }, { point: [0, -0.41, 0.008] },
    { point: [0, -0.53, 0.008] }, { point: [0, -0.65, 0.008] },
  ],
  pull: [COL_ROND, BORD_COTE, POIGNET],
  sweat: [
    { poly: [[-0.085, 0], [0, -0.035], [0.085, 0], [0.13, -0.03], [0.07, -0.12], [0, -0.15], [-0.07, -0.12], [-0.13, -0.03]] },
    { poly: [[-0.13, -0.4], [0.13, -0.4], [0.18, -0.57], [-0.18, -0.57]] },
    { poly: [[0.03, -0.13], [0.04, -0.13], [0.045, -0.3], [0.035, -0.3]], miroir: true },
    BORD_COTE, POIGNET,
  ],
  veste: [
    { poly: [[0.08, 0], [0.004, -0.25], [0.135, -0.095]], miroir: true },
    { poly: [[-0.004, -0.25], [0.004, -0.25], [0.004, -0.74], [-0.004, -0.74]] },
    { poly: [[0.09, -0.5], [0.21, -0.5], [0.21, -0.53], [0.09, -0.53]], miroir: true },
    { point: [0.03, -0.33, 0.012] }, { point: [0.03, -0.45, 0.012] }, { point: [0.03, -0.57, 0.012] },
  ],
  manteau: [
    { poly: [[0.08, 0], [0.004, -0.36], [0.155, -0.12]], miroir: true },
    { poly: [[-0.004, -0.36], [0.004, -0.36], [0.004, -1.02], [-0.004, -1.02]] },
    { poly: [[0.1, -0.64], [0.235, -0.64], [0.235, -0.675], [0.1, -0.675]], miroir: true },
    { point: [0.035, -0.44, 0.013] }, { point: [0.035, -0.58, 0.013] },
  ],
  robe: [
    { poly: [[-0.085, 0], [-0.05, -0.05], [0, -0.07], [0.05, -0.05], [0.085, 0], [0.1, -0.01], [0.058, -0.07], [0, -0.092], [-0.058, -0.07], [-0.1, -0.01]] },
    { poly: [[-0.172, -0.385], [0.172, -0.385], [0.18, -0.425], [-0.18, -0.425]] },
  ],
  pantalon: [
    CEINTURE,
    { poly: [[-0.003, -0.045], [0.003, -0.045], [0.003, -0.27], [-0.003, -0.27]] },
    { poly: [[0.1, -0.045], [0.112, -0.045], [0.209, -0.15], [0.206, -0.165]], miroir: true },
  ],
  short: [
    CEINTURE,
    { poly: [[-0.003, -0.045], [0.003, -0.045], [0.003, -0.21], [-0.003, -0.21]] },
    { poly: [[0.1, -0.045], [0.112, -0.045], [0.212, -0.15], [0.209, -0.165]], miroir: true },
    { poly: [[0.045, -0.39], [0.237, -0.39], [0.24, -0.42], [0.04, -0.42]], miroir: true },
  ],
  jupe: [
    { poly: [[-0.17, 0], [0.17, 0], [0.18, -0.04], [-0.18, -0.04]] },
    { poly: [[0.07, -0.04], [0.077, -0.04], [0.137, -0.56], [0.127, -0.56]], miroir: true },
    { poly: [[-0.004, -0.04], [0.004, -0.04], [0.004, -0.57], [-0.004, -0.57]] },
  ],
};

const BAS = new Set(['pantalon', 'short', 'jupe']);

// Un bas se suspend par la taille, à un cintre à pinces.
export const estBas = (forme) => BAS.has(forme);

// Longueur du vêtement, du haut jusqu'à l'ourlet.
export const longueur = (forme) => Math.max(...DEMI[forme].map(([, y]) => -y));

export function contour(forme) {
  const demi = DEMI[forme];
  const miroir = demi.filter(([x]) => x !== 0).reverse().map(([x, y]) => [-x, y]);
  return [...demi, ...miroir];
}

export function details(forme) {
  const liste = [];
  for (const d of DETAILS_BRUTS[forme]) {
    liste.push(d);
    if (d.miroir) liste.push({ poly: d.poly.map(([x, y]) => [-x, y]) });
  }
  return liste;
}

// Éclaircit (t > 0) ou assombrit (t < 0) une couleur hexadécimale.
export function ombrer(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const cible = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  const canal = (v) => Math.round(v + (cible - v) * k);
  const r = canal((n >> 16) & 255), g = canal((n >> 8) & 255), b = canal(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

// Ton des détails : plus clair sur un vêtement sombre, plus foncé sur un vêtement clair.
export function tonDetail(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.3 ? ombrer(hex, 0.16) : ombrer(hex, -0.16);
}

// Image du vêtement pour la vue classique et la fiche produit.
export function svgVetement(forme, couleur) {
  const pts = contour(forme);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const marge = 0.06;
  const minX = Math.min(...xs) - marge, maxX = Math.max(...xs) + marge;
  const minY = Math.min(...ys) - marge, maxY = Math.max(...ys) + marge;
  const e = 1000; // échelle : 1 m = 1000 unités
  const px = ([x, y]) => `${((x - minX) * e).toFixed(0)},${((maxY - y) * e).toFixed(0)}`;
  const ton = tonDetail(couleur);
  const formes = details(forme).map((d) => {
    if (d.poly) return `<polygon points="${d.poly.map(px).join(' ')}" fill="${ton}"/>`;
    const [x, y, r] = d.point;
    return `<circle cx="${((x - minX) * e).toFixed(0)}" cy="${((maxY - y) * e).toFixed(0)}" r="${r * e}" fill="${ton}"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${((maxX - minX) * e).toFixed(0)} ${((maxY - minY) * e).toFixed(0)}" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">`
    + `<polygon points="${pts.map(px).join(' ')}" fill="${couleur}" stroke="${couleur}" stroke-width="22" stroke-linejoin="round"/>${formes}</svg>`;
}
