import './mouvement.css';

// Le mouvement commun aux pages de Boutik : un titre qui arrive mot par mot, et des blocs qui entrent en scène
// quand on y arrive en faisant défiler. Styles : src/boutik/mouvement.css.
// Avec « réduire les animations », ces fonctions ne font rien : la page reste telle qu'elle est écrite.

const calme = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Prépare un titre : chaque mot devient un bloc qui pourra monter à son tour. Les mots restent du texte, lu d'une traite.
 * Renvoie `jouer()`, à appeler quand le titre est à l'écran.
 */
export function titreMotParMot(titre) {
  if (!titre || calme()) return () => {};
  let rang = 0;
  const textes = [];
  const marcheur = document.createTreeWalker(titre, NodeFilter.SHOW_TEXT);
  while (marcheur.nextNode()) textes.push(marcheur.currentNode);
  for (const texte of textes) {
    const morceaux = document.createDocumentFragment();
    for (const partie of texte.data.split(/(\s+)/)) {
      if (!partie) continue;
      if (/^\s+$/.test(partie)) { morceaux.append(partie); continue; }
      const mot = document.createElement('span');
      mot.className = 'mv-mot';
      mot.style.setProperty('--rang', rang++);
      mot.textContent = partie;
      morceaux.append(mot);
    }
    texte.replaceWith(morceaux);
  }
  titre.dataset.mots = 'pret';
  return () => { titre.dataset.mots = 'joue'; };
}

/**
 * Fait entrer en scène chaque élément de `cibles` quand il arrive à l'écran. Ceux qui arrivent ensemble
 * (les cartes d'une même rangée) se suivent à 90 ms. `surVu(element)` est appelé à l'entrée de chacun.
 */
export function entrerEnScene(cibles, { surVu } = {}) {
  const elements = [...cibles];
  if (calme() || !('IntersectionObserver' in window)) {
    elements.forEach((el) => surVu?.(el));
    return;
  }
  const guetteur = new IntersectionObserver((entrees) => {
    let rang = 0;
    for (const entree of entrees) {
      if (!entree.isIntersecting) continue;
      const el = entree.target;
      el.style.setProperty('--delai', `${Math.min(rang++, 5) * 90}ms`);
      el.dataset.vu = '';
      guetteur.unobserve(el);
      surVu?.(el);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  for (const el of elements) {
    el.dataset.entree = '';
    guetteur.observe(el);
  }
}

/** Compte de 0 jusqu'au nombre écrit dans `element` (son texte est ce nombre), en un peu moins d'une seconde. */
export function compter(element, duree = 900) {
  const cible = Number(element.textContent.replace(',', '.'));
  if (calme() || !Number.isFinite(cible)) return;
  // Le nombre garde sa place pendant qu'il compte : ce qui le suit ne bouge pas.
  element.style.display = 'inline-block';
  element.style.minWidth = `${element.getBoundingClientRect().width}px`;
  element.style.textAlign = 'right';
  element.style.fontVariantNumeric = 'tabular-nums';
  const debut = performance.now();
  const pas = (maintenant) => {
    const t = Math.min(1, (maintenant - debut) / duree);
    element.textContent = String(Math.round(cible * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}
