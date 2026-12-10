// Les premiers pas dans la rue : trois consignes, une à la fois, chacune au moment où elle sert.
//   1. avancer : dès l'entrée, jusqu'au premier geste ;
//   2. entrer dans une boutique : une fois qu'on a bougé ;
//   3. regarder un article : une fois dans une boutique.
// Une consigne dont le geste est déjà fait ne s'affiche pas. Une consigne affiche puis s'en va seule : elle ne reste
// pas collée à l'écran de quelqu'un qui préfère se promener. Ce qui est appris est retenu sur l'appareil ;
// « Revoir les consignes », dans le menu, repart du début.
//
// `montrer(texte, duree)` et `masquer()` écrivent dans la bulle du bas de l'écran (voir src/interface.js).
// `libre()` dit si la bulle peut s'afficher : pas par-dessus une fiche, le panier, le menu ou la vue par marques.

const CLE = 'boutik.guide';
const ORDRE = ['avancer', 'entrer', 'article'];

export function creerGuide({ montrer, masquer, libre, tactile }) {
  const TEXTES = {
    avancer: tactile ? 'Poussez le joystick pour avancer' : 'Cliquez sur le sol pour avancer · Maj pour courir',
    entrer: 'Entrez dans une boutique par sa porte ouverte',
    article: tactile ? 'Touchez un article pour le voir de près' : 'Cliquez sur un article pour le voir de près',
  };
  const DUREES = { avancer: 12000, entrer: 8000, article: 8000 };

  let faits = new Set();
  try { faits = new Set(JSON.parse(localStorage.getItem(CLE)) ?? []); } catch { /* navigation privée : on réexplique */ }
  let commence = false;
  let dedans = false;  // le personnage est dans une boutique
  let affichee = null; // la consigne à l'écran
  let minuterie = 0;
  let fin = 0;

  const retenir = () => {
    try { localStorage.setItem(CLE, JSON.stringify([...faits])); } catch { /* tant pis */ }
  };

  // Affiche la consigne `id` dans `delai` millisecondes, si son geste n'a pas été fait entre-temps.
  // Si l'écran est occupé, on réessaie un peu plus tard, quelques fois, puis on laisse tomber.
  function proposer(id, delai, essais = 5) {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      if (!commence || faits.has(id)) return;
      if (!libre()) {
        if (essais > 0) proposer(id, 3000, essais - 1);
        return;
      }
      affichee = id;
      montrer(TEXTES[id], DUREES[id]);
      clearTimeout(fin);
      fin = setTimeout(() => { if (affichee === id) affichee = null; }, DUREES[id]); // elle s'est effacée seule
    }, delai);
  }

  return {
    /** À l'entrée dans la rue. */
    commencer() {
      commence = true;
      if (!faits.has('avancer')) proposer('avancer', 0);
      else if (!faits.has('entrer') && !dedans) proposer('entrer', 2500);
    },
    /** Le geste `id` vient d'être fait : sa consigne s'en va, la suivante se prépare. */
    fait(id) {
      const nouveau = !faits.has(id);
      // Regarder un article, c'est avoir tout compris : on ne réexplique rien.
      for (const etape of id === 'article' ? ORDRE : [id]) faits.add(etape);
      if (nouveau) retenir();
      if (affichee && faits.has(affichee)) {
        affichee = null;
        clearTimeout(minuterie);
        masquer();
      }
      if (!commence || !nouveau) return;
      if (id === 'avancer' && !dedans) proposer('entrer', 1500);
      // Dans la boutique, son nom s'affiche d'abord quelques secondes (voir src/main.js) : la consigne vient après.
      if (id === 'entrer') proposer('article', 5400);
    },
    /** Le personnage entre dans une boutique, ou en sort. */
    lieu(dansUneBoutique) {
      dedans = dansUneBoutique;
      if (dedans) this.fait('entrer');
    },
    /** « Revoir les consignes » : tout repart du début. */
    recommencer() {
      faits.clear();
      retenir();
      commence = true;
      affichee = null;
      if (dedans) faits.add('entrer');
      proposer('avancer', 400);
    },
  };
}
