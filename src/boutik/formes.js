import { TRACE_B } from './logo.js';

// Les cinq formes tirées du logo (charte, page 20). Chacune remplit un carré de 100 × 100, bord à bord.
// Règles : quarts de tour seulement (0, 90, 180, 270), une couleur sur un fond, sans contour ni dégradé ni ombre.
export const FORMES = {
  boucle: 'M0 0H50A50 50 0 0 1 50 100H0Z', // le bas du B
  pas: 'M50 0H100L50 100H0Z', // la diagonale du B et du k
  point: 'M50 0A50 50 0 1 1 49.99 0Z', // le point du i
  arche: 'M0 100V50A50 50 0 0 1 100 50V100H68V52A18 18 0 0 0 32 52V100Z', // le pied du k, une porte ouverte
  creux: 'M0 0H40V55H100V70A30 30 0 0 1 70 100H0Z', // le vide à l'intérieur du B
};

const NOMS = Object.keys(FORMES);
const QUARTS = [0, 90, 180, 270];

// Couples fond / forme autorisés sur cet écran : violet, bleu nuit et blanc cassé.
// Pas de vert ni d'orange dans le motif : le vert est réservé au bouton principal,
// et la charte limite l'écran à deux couleurs vives.
const COUPLES = [
  ['var(--bk-violet)', 'var(--bk-bleu-nuit)'],
  ['var(--bk-bleu-nuit)', 'var(--bk-violet)'],
  ['var(--bk-blanc-casse)', 'var(--bk-bleu-nuit)'],
  ['var(--bk-bleu-nuit)', 'var(--bk-blanc-casse)'],
  ['var(--bk-blanc-casse)', 'var(--bk-violet)'],
  ['var(--bk-violet)', 'var(--bk-blanc-casse)'],
];
const B_COULEURS = [
  ['var(--bk-violet)', 'var(--bk-bleu-nuit)'], // B bleu nuit sur violet
  ['var(--bk-bleu-nuit)', 'var(--bk-blanc-casse)'], // B blanc sur bleu nuit
];
const CALMES = ['var(--bk-blanc-casse)', 'var(--bk-bleu-nuit)'];

// Générateur pseudo-aléatoire à graine fixe : le motif est le même à chaque visite.
function hasard(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dessinForme(nom, couleur, rotation = 0) {
  if (nom === 'b') {
    return `<svg x="14" y="10" width="72" height="80" viewBox="206 97 309 396"><path fill="${couleur}" fill-rule="evenodd" d="${TRACE_B}"/></svg>`;
  }
  return `<path fill="${couleur}" d="${FORMES[nom]}"${rotation ? ` transform="rotate(${rotation} 50 50)"` : ''}/>`;
}

/**
 * Le motif : une grille de carrés égaux (charte, page 21).
 * - jamais deux fois la même forme côte à côte,
 * - un B pour huit carrés environ,
 * - un carré sur quatre reste calme (blanc cassé ou bleu nuit),
 * - aucun texte posé dessus.
 */
export function creerMotif({ colonnes, lignes, graine = 7 }) {
  const alea = hasard(graine);
  const choisir = (liste) => liste[Math.floor(alea() * liste.length)];
  const cases = [];
  for (let l = 0; l < lignes; l++) {
    for (let c = 0; c < colonnes; c++) {
      const gauche = c > 0 ? cases[cases.length - 1] : null;
      const dessus = l > 0 ? cases[cases.length - colonnes] : null;
      const voisins = [gauche, dessus].filter(Boolean);
      const tirage = alea();
      let cas;
      const bVoisin = voisins.some((v) => v.forme === 'b');
      if (tirage < 0.25) {
        const fonds = CALMES.filter((f) => !voisins.some((v) => v.calme && v.fond === f));
        cas = { calme: true, fond: choisir(fonds.length ? fonds : CALMES) };
      } else if (tirage < 0.375 && !bVoisin) {
        const [fond, couleur] = choisir(B_COULEURS);
        cas = { forme: 'b', fond, couleur, rotation: 0 };
      } else {
        const formes = NOMS.filter((n) => !voisins.some((v) => v.forme === n));
        const couples = COUPLES.filter(([f]) => !voisins.some((v) => v.fond === f));
        const [fond, couleur] = choisir(couples.length ? couples : COUPLES);
        cas = { forme: choisir(formes), fond, couleur, rotation: choisir(QUARTS) };
      }
      cas.delai = (l + c) * 70 + Math.floor(alea() * 60);
      cases.push(cas);
    }
  }

  const html = cases.map((cas) => `
    <div class="bk-case" style="--fond:${cas.fond};--delai:${cas.delai}ms" ${cas.calme ? 'data-calme' : ''}>
      ${cas.calme ? '' : `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <g class="bk-case-forme" style="--rotation:${cas.rotation}deg">${dessinForme(cas.forme, cas.couleur)}</g>
      </svg>`}
    </div>`).join('');

  return `<div class="bk-motif" style="--colonnes:${colonnes}" aria-hidden="true">${html}</div>`;
}

// Une forme du motif tourne d'un quart de tour de temps en temps : le motif vit sans clignoter.
export function animerMotif(racine) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const formes = [...racine.querySelectorAll('.bk-case-forme')];
  if (formes.length === 0) return () => {};
  let derniere = null;
  const minuterie = setInterval(() => {
    if (document.hidden) return;
    let forme;
    do forme = formes[Math.floor(Math.random() * formes.length)]; while (forme === derniere && formes.length > 1);
    derniere = forme;
    const actuelle = parseFloat(forme.style.getPropertyValue('--rotation')) || 0;
    forme.style.setProperty('--rotation', `${actuelle + 90}deg`);
  }, 2600);
  return () => clearInterval(minuterie);
}
