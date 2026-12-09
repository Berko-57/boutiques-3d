import { BOUTIQUES, CATALOGUE, RAYONS, prixFormate } from './produits.js';
import { picto } from './pictos.js';

// Le catalogue : toutes les boutiques en liste, comme sur un site marchand.
// On cherche une marque ou un article, on filtre par boutique et par rayon, on trie par prix.
// Choisir une boutique affiche sa présentation et un bouton pour aller la visiter en 3D.
//
// Son HTML est le bloc « catalogue » de index.html, ses styles sont dans style.css (partie « Catalogue »).
// Le reste du site lui donne : `visuel(produit)` (l'image d'un article), `surOuvrir(id)` (ouvrir la fiche)
// et `surVisiter(idBoutique)` (aller à la boutique dans le monde 3D).

// « Écru », « ecru » et « ÉCRU » se cherchent de la même façon.
const simplifier = (texte) => String(texte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TRIS = {
  boutique: { nom: 'Par boutique', comparer: null },
  croissant: { nom: 'Prix croissant', comparer: (a, b) => a.prix - b.prix },
  decroissant: { nom: 'Prix décroissant', comparer: (a, b) => b.prix - a.prix },
};

export function creerCatalogue({ visuel, surOuvrir, surVisiter }) {
  const racine = document.querySelector('#catalogue');
  const $ = (selecteur) => racine.querySelector(selecteur);
  const etat = { recherche: '', boutique: '', rayon: '', tri: 'boutique' };

  // Ce qu'on peut chercher pour chaque article : son nom, sa marque, son rayon, sa couleur, sa matière.
  const index = new Map(CATALOGUE.map((p) => [p.id, simplifier([p.nom, p.nomBoutique, p.categorie, p.nomCouleur, p.matiere].join(' '))]));
  const rayonsPresents = RAYONS.filter((rayon) => CATALOGUE.some((p) => p.categorie === rayon));

  // --- Les filtres, posés une fois ---
  $('#catalogue-boutiques').innerHTML = [{ id: '', nom: 'Toutes les boutiques', genre: `${CATALOGUE.length} articles` },
    ...BOUTIQUES.map((b) => ({ id: b.id, nom: b.nom, genre: b.genre.split('·')[0].trim() }))]
    .map((b, i) => `
      <label class="catalogue-boutique">
        <input type="radio" name="catalogue-boutique" value="${b.id}" ${i === 0 ? 'checked' : ''}>
        <span class="catalogue-boutique-nom">${echapper(b.nom)}</span>
        <span class="catalogue-boutique-genre">${echapper(b.genre)}</span>
      </label>`).join('');

  $('#catalogue-rayons').innerHTML = ['', ...rayonsPresents].map((rayon, i) => `
    <label><input type="radio" name="catalogue-rayon" value="${rayon}" ${i === 0 ? 'checked' : ''}>${rayon || 'Tous les rayons'}</label>`).join('');

  $('#catalogue-tri').innerHTML = Object.entries(TRIS).map(([valeur, tri]) => `<option value="${valeur}">${tri.nom}</option>`).join('');

  // --- Affichage ---
  function articles() {
    const mots = simplifier(etat.recherche).split(/\s+/).filter(Boolean);
    const liste = CATALOGUE.filter((p) =>
      (!etat.boutique || p.boutique === etat.boutique)
      && (!etat.rayon || p.categorie === etat.rayon)
      && mots.every((mot) => index.get(p.id).includes(mot)));
    const { comparer } = TRIS[etat.tri];
    return comparer ? liste.sort(comparer) : liste;
  }

  function afficher() {
    const liste = articles();
    const boutique = BOUTIQUES.find((b) => b.id === etat.boutique);

    // Présentation de la boutique choisie.
    const presentation = $('#catalogue-presentation');
    presentation.hidden = !boutique;
    if (boutique) {
      presentation.innerHTML = `
        <div class="catalogue-presentation-texte">
          <h2>${echapper(boutique.nom)}</h2>
          <p class="catalogue-presentation-genre">${echapper(boutique.genre)}</p>
          ${boutique.histoire ? `<p>${echapper(boutique.histoire)}</p>` : ''}
        </div>
        <button type="button" class="bk-bouton fonce catalogue-visiter" data-visiter="${boutique.id}">${picto('cube')}Visiter la boutique en 3D</button>`;
    }

    const filtre = Boolean(etat.recherche.trim() || etat.boutique || etat.rayon);
    $('#catalogue-compte').textContent = liste.length === 0
      ? 'Aucun article ne correspond.'
      : `${liste.length} ${liste.length > 1 ? 'articles' : 'article'}${filtre ? ` sur ${CATALOGUE.length}` : ''}`;
    $('#catalogue-effacer').hidden = !filtre;
    $('#catalogue-vide').hidden = liste.length > 0;

    $('#catalogue-grille').innerHTML = liste.map((p) => `
      <li>
        <button type="button" class="carte" data-produit="${p.id}">
          <span class="carte-image">${visuel(p)}</span>
          <span class="carte-boutique">${echapper(p.nomBoutique)}</span>
          <span class="carte-nom">${echapper(p.nom)}</span>
          <span class="carte-prix">${prixFormate(p.prix)}</span>
        </button>
      </li>`).join('');
  }

  function choisirBoutique(id) {
    etat.boutique = id;
    const bouton = racine.querySelector(`input[name="catalogue-boutique"][value="${id}"]`);
    if (bouton) bouton.checked = true;
  }

  function effacer() {
    etat.recherche = '';
    etat.rayon = '';
    $('#catalogue-champ').value = '';
    racine.querySelector('input[name="catalogue-rayon"][value=""]').checked = true;
    choisirBoutique('');
    afficher();
  }

  // --- Gestes ---
  $('#catalogue-recherche').addEventListener('submit', (event) => event.preventDefault());
  $('#catalogue-champ').addEventListener('input', (event) => {
    etat.recherche = event.target.value;
    afficher();
  });
  racine.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'catalogue-boutique') etat.boutique = value;
    else if (name === 'catalogue-rayon') etat.rayon = value;
    else if (event.target.id === 'catalogue-tri') etat.tri = value;
    else return;
    afficher();
  });
  racine.addEventListener('click', (event) => {
    const carte = event.target.closest('[data-produit]');
    if (carte) return surOuvrir(carte.dataset.produit);
    const visiter = event.target.closest('[data-visiter]');
    if (visiter) return surVisiter(visiter.dataset.visiter);
    if (event.target.closest('[data-effacer]')) effacer();
    return undefined;
  });

  afficher();

  return {
    /** Affiche le catalogue d'une seule boutique (ou de toutes, sans argument). */
    montrerBoutique(id = '') {
      choisirBoutique(id);
      afficher();
    },
  };
}
