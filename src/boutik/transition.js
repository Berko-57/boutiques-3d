import { creerMotif } from './formes.js';
import { logoBoutik } from './logo.js';

// Les rideaux de carrés de Boutik : l'écran se couvre de carrés du motif, puis ils se retournent
// et s'effacent en vague, en diagonale.
//
// accueillir : l'écran de chargement. Les carrés couvrent tout, le logo au centre, pendant que la 3D se prépare.
// voiler     : l'entrée dans la rue. Le même écran que le chargement revient : les carrés se posent en vague,
//              le logo au centre ; derrière, l'écran titre laisse place à la rue ; puis les carrés s'ouvrent sur elle.
//
// Avec « réduire les animations », il n'y a pas de carrés : tout change d'un coup doux.
// Tout se fait avec l'API Web Animations : rien à installer.

const reduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fini = (animation) => animation.finished.catch(() => {});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function remplir(rideau, { graine, logo }) {
  const cote = Math.max(96, Math.min(window.innerWidth, window.innerHeight) / 4.2);
  const colonnes = Math.ceil(window.innerWidth / cote);
  const lignes = Math.ceil(window.innerHeight / (window.innerWidth / colonnes));
  rideau.innerHTML = `${creerMotif({ colonnes, lignes, graine })}
    ${logo ? `<div class="bk-tuiles-logo">${logoBoutik({ hauteur: Math.round(Math.min(92, window.innerWidth / 6)), marge: false })}</div>` : ''}`;
  return { colonnes, lignes };
}

async function ouvrir(rideau, { colonnes }) {
  const cases = [...rideau.querySelectorAll('.bk-case')];
  const sorties = cases.map((cas, i) => cas.animate(
    [{ transform: 'none' }, { transform: 'scale(0) rotate(90deg)' }],
    { duration: 560, delay: ((i % colonnes) + Math.floor(i / colonnes)) * 55, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)', fill: 'forwards' },
  ));
  const logo = rideau.querySelector('.bk-tuiles-logo');
  if (logo) {
    sorties.push(logo.animate(
      [{ transform: 'none', clipPath: 'inset(0 0 0 0)' }, { transform: 'scale(0.6)', clipPath: 'inset(50% 50% 50% 50%)' }],
      { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' },
    ));
  }
  await Promise.all(sorties.map(fini));
  rideau.remove();
}

export async function accueillir({ ecran, tuiles, duree = 1400, quandPret }) {
  if (reduit()) {
    tuiles.remove();
    ecran.dataset.pret = '';
    quandPret?.();
    return;
  }
  const grille = remplir(tuiles, { graine: 23, logo: true });
  await pause(duree);
  setTimeout(() => {
    ecran.dataset.pret = '';
    quandPret?.();
  }, 380);
  await ouvrir(tuiles, grille);
}

/** Couvre l'écran de carrés et du logo, comme au chargement. Renvoie `lever()`, qui les ouvre sur ce qu'il y a derrière. */
export async function voiler() {
  if (reduit()) return { lever: async () => {} };
  const rideau = document.createElement('div');
  rideau.className = 'bk-tuiles bk-voile';
  rideau.setAttribute('aria-hidden', 'true');
  document.body.append(rideau);
  const grille = remplir(rideau, { graine: 23, logo: true });
  // Les carrés se posent en vague (animation CSS bk-case, décalée en diagonale par creerMotif), puis le logo.
  await pause(Math.max(900, (grille.colonnes + grille.lignes) * 70 + 400));
  return { lever: () => ouvrir(rideau, grille) };
}
