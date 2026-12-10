import { MARQUES, CATALOGUE, RAYONS, prixFormate } from './produits.js';
import { picto } from './pictos.js';
import { etoile, etoiles, noteDe, noter } from './notes.js';
import { logoMarque } from './logo-marque.js';

// La vue simple : les marques de la rue, en liste, comme sur un site marchand. Trois écrans :
//
//   « marques »   (l'arrivée) : chaque marque avec sa note en étoiles et trois de ses articles.
//                 « Tout voir » ouvre le catalogue de la marque, « Découvrir » mélange toutes les marques.
//   « marque »    : la présentation d'une marque, sa note (on peut donner la sienne), tous ses articles.
//   « decouvrir » : les articles de toutes les marques, mélangés. C'est aussi là qu'arrive une recherche.
//
// Sur les deux derniers écrans, le bouton « Filtrer » range les articles par rayon et les trie.
//
// Son HTML est le bloc « catalogue » de index.html, ses styles sont dans style.css (partie « Catalogue »).
// Le reste du site lui donne : `visuel(produit)` (l'image d'un article), `surOuvrir(id)` (ouvrir la fiche)
// et `surVisiter(idBoutique)` (aller à la boutique dans le monde 3D).

// « Écru », « ecru » et « ÉCRU » se cherchent de la même façon.
const simplifier = (texte) => String(texte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const APERCU = 3; // articles montrés par marque sur l'écran d'arrivée

const TRIS = {
  defaut: { nom: { marque: 'Sélection de la marque', decouvrir: 'Mélangé' }, comparer: null },
  croissant: { nom: 'Prix croissant', comparer: (a, b) => a.prix - b.prix },
  decroissant: { nom: 'Prix décroissant', comparer: (a, b) => b.prix - a.prix },
  notes: { nom: 'Marques les mieux notées', seulement: 'decouvrir', comparer: (a, b) => (noteDe(b.boutique).moyenne ?? 0) - (noteDe(a.boutique).moyenne ?? 0) },
};

// Toutes les marques mélangées : un article de chacune à tour de rôle, dans un ordre tiré au sort à chaque visite.
function melanger() {
  const auHasard = (liste) => {
    const copie = [...liste];
    for (let i = copie.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
  };
  const piles = auHasard(MARQUES).map((b) => auHasard(CATALOGUE.filter((p) => p.boutique === b.id)));
  const suite = [];
  for (let rang = 0; piles.some((pile) => rang < pile.length); rang += 1) {
    for (const pile of piles) if (rang < pile.length) suite.push(pile[rang]);
  }
  return suite;
}

export function creerCatalogue({ visuel, surOuvrir, surVisiter }) {
  const racine = document.querySelector('#catalogue');
  const $ = (selecteur) => racine.querySelector(selecteur);
  const etat = { vue: 'marques', recherche: '', boutique: '', rayon: '', tri: 'defaut', parRecherche: false };
  const melange = melanger();

  // Ce qu'on peut chercher pour chaque article : son nom, sa marque, son rayon, sa couleur, sa matière.
  const index = new Map(CATALOGUE.map((p) => [p.id, simplifier([p.nom, p.nomBoutique, p.categorie, p.nomCouleur, p.matiere].join(' '))]));
  const rayonsPresents = RAYONS.filter((rayon) => CATALOGUE.some((p) => p.categorie === rayon));

  const logo = logoMarque;

  const carte = (p, { avecMarque = true } = {}) => `
    <li>
      <button type="button" class="carte" data-produit="${p.id}">
        <span class="carte-image">${visuel(p)}</span>
        ${avecMarque ? `<span class="carte-boutique">${echapper(p.nomBoutique)}</span>` : ''}
        <span class="carte-nom">${echapper(p.nom)}</span>
        <span class="carte-prix">${prixFormate(p.prix)}</span>
      </button>
    </li>`;

  // --- Les filtres, posés une fois ---
  $('#catalogue-boutiques').innerHTML = [{ id: '', nom: 'Toutes' }, ...MARQUES]
    .map((b, i) => `
      <label class="catalogue-boutique">
        <input type="radio" name="catalogue-boutique" value="${b.id}" ${i === 0 ? 'checked' : ''}>
        ${echapper(b.nom)}
      </label>`).join('');

  $('#catalogue-rayons').innerHTML = ['', ...rayonsPresents].map((rayon, i) => `
    <label><input type="radio" name="catalogue-rayon" value="${rayon}" ${i === 0 ? 'checked' : ''}>${rayon || 'Tous les rayons'}</label>`).join('');

  // --- Écran « marques » ---
  // Le nombre de boutiques s'écrit en lettres ; il change quand un commerçant ouvre la sienne depuis l'Espace boutique.
  const EN_LETTRES = ['Aucune', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
  $('#catalogue-nombre-marques').textContent = `${EN_LETTRES[MARQUES.length] ?? MARQUES.length} ${MARQUES.length > 1 ? 'boutiques' : 'boutique'}`;

  function afficherMarques() {
    $('#catalogue-liste-marques').innerHTML = MARQUES.map((b) => {
      const siens = CATALOGUE.filter((p) => p.boutique === b.id);
      return `
        <article class="marque" aria-labelledby="marque-${b.id}">
          <div class="marque-tete">
            <div class="marque-nom">
              ${logo(b)}
              <h3 id="marque-${b.id}">${echapper(b.nom)}</h3>
              <p class="marque-genre">${echapper(b.genre)}</p>
              ${etoiles(b.id)}
            </div>
            <button type="button" class="bk-bouton marque-tout" data-marque="${b.id}" aria-label="Tout voir : ${echapper(b.nom)}, ${siens.length} articles">Tout voir${picto('fleche-droite')}</button>
          </div>
          <ul class="grille grille-apercu">${siens.slice(0, APERCU).map((p) => carte(p, { avecMarque: false })).join('')}</ul>
        </article>`;
    }).join('');
  }

  // --- Écrans « marque » et « decouvrir » ---
  function articles() {
    const mots = simplifier(etat.recherche).split(/\s+/).filter(Boolean);
    const source = etat.vue === 'decouvrir' ? melange : CATALOGUE;
    const liste = source.filter((p) =>
      (!etat.boutique || p.boutique === etat.boutique)
      && (!etat.rayon || p.categorie === etat.rayon)
      && mots.every((mot) => index.get(p.id).includes(mot)));
    const { comparer } = TRIS[etat.tri];
    return comparer ? liste.sort(comparer) : liste;
  }

  function presenter(boutique) {
    const { mienne } = noteDe(boutique.id);
    $('#catalogue-presentation').innerHTML = `
      <div class="catalogue-presentation-texte">
        ${logo(boutique)}
        <h2 id="catalogue-titre-marque" tabindex="-1">${echapper(boutique.nom)}</h2>
        <p class="catalogue-presentation-genre">${echapper(boutique.genre)}</p>
        ${etoiles(boutique.id, { taille: 22 })}
        ${boutique.histoire ? `<p>${echapper(boutique.histoire)}</p>` : ''}
        <fieldset class="noter">
          <legend>${mienne ? 'Votre note' : 'Donnez votre note'}</legend>
          <div class="noter-etoiles">
            ${[1, 2, 3, 4, 5].map((n) => `
              <label class="${n <= mienne ? 'pleine' : ''}">
                <input type="radio" name="noter" value="${n}" ${n === mienne ? 'checked' : ''}>
                ${etoile({ taille: 30 })}
                <span class="bk-masque">${n} ${n > 1 ? 'étoiles' : 'étoile'} sur 5</span>
              </label>`).join('')}
          </div>
          <p class="noter-merci" role="status">${mienne ? `Merci. Vous avez donné ${mienne} sur 5.` : ''}</p>
        </fieldset>
      </div>
      ${boutique.sansLocal
    ? '<p class="catalogue-bientot">Cette boutique vient d’ouvrir sur Boutik. Tous les locaux du village sont pris : elle s’y installera dès qu’une place se libère.</p>'
    : `<button type="button" class="bk-bouton fonce catalogue-visiter" data-visiter="${boutique.id}">${picto('cube')}Visiter en 3D</button>`}`;
  }

  function afficherArticles() {
    const liste = articles();
    const boutique = etat.vue === 'marque' ? MARQUES.find((b) => b.id === etat.boutique) : null;

    $('#catalogue-presentation').hidden = !boutique;
    if (boutique) presenter(boutique);
    $('#catalogue-decouvrir').hidden = Boolean(boutique);
    $('#catalogue-titre').textContent = etat.recherche.trim() ? 'Résultats' : 'Découvrir';

    // Le tri : ses choix dépendent de l'écran.
    $('#catalogue-tri').innerHTML = Object.entries(TRIS)
      .filter(([, tri]) => !tri.seulement || tri.seulement === etat.vue)
      .map(([valeur, tri]) => `<option value="${valeur}" ${valeur === etat.tri ? 'selected' : ''}>${typeof tri.nom === 'string' ? tri.nom : tri.nom[etat.vue]}</option>`).join('');

    const total = boutique ? CATALOGUE.filter((p) => p.boutique === boutique.id).length : CATALOGUE.length;
    const filtre = Boolean(etat.recherche.trim() || etat.rayon || (!boutique && etat.boutique));
    $('#catalogue-compte').textContent = liste.length === 0
      ? 'Aucun article ne correspond.'
      : `${liste.length} ${liste.length > 1 ? 'articles' : 'article'}${filtre ? ` sur ${total}` : ''}`;
    $('#catalogue-effacer').hidden = !filtre;
    // Le bouton « Filtrer » dit combien de réglages sont en place derrière lui.
    const reglages = Number(Boolean(etat.rayon)) + Number(etat.tri !== 'defaut');
    $('#catalogue-filtres-actifs').hidden = reglages === 0;
    $('#catalogue-filtres-actifs').textContent = reglages;
    $('#catalogue-vide').hidden = liste.length > 0;

    $('#catalogue-grille').innerHTML = liste.map((p) => carte(p, { avecMarque: !boutique })).join('');
  }

  function afficher() {
    const arrivee = etat.vue === 'marques';
    $('#catalogue-marques').hidden = !arrivee;
    $('#catalogue-articles').hidden = arrivee;
    // Un seul écran est rempli à la fois : un article n'est jamais deux fois dans la page.
    if (arrivee) {
      $('#catalogue-grille').innerHTML = '';
      afficherMarques();
    } else {
      $('#catalogue-liste-marques').innerHTML = '';
      afficherArticles();
    }
  }

  function choisirBoutique(id) {
    etat.boutique = id;
    const bouton = racine.querySelector(`input[name="catalogue-boutique"][value="${id}"]`);
    if (bouton) bouton.checked = true;
  }

  // Remet les réglages à zéro (rayon, tri, et la recherche si on le demande).
  function remettre({ recherche = true } = {}) {
    etat.rayon = '';
    etat.tri = 'defaut';
    racine.querySelector('input[name="catalogue-rayon"][value=""]').checked = true;
    if (recherche) {
      etat.recherche = '';
      $('#catalogue-champ').value = '';
    }
  }

  // Change d'écran. `viser` : remonte en haut de la liste et pose le curseur du clavier sur le titre du nouvel écran.
  function aller(vue, idBoutique = '', { viser = true } = {}) {
    etat.vue = vue;
    etat.parRecherche = false;
    remettre();
    // Chaque écran s'ouvre rangé : les rayons et le tri repliés.
    $('#catalogue-outils').hidden = true;
    $('#catalogue-filtrer').setAttribute('aria-expanded', 'false');
    choisirBoutique(vue === 'marques' ? '' : idBoutique);
    afficher();
    racine.scrollTo(0, 0);
    if (!viser) return;
    const titre = { marques: '#catalogue-titre-marques', marque: '#catalogue-titre-marque', decouvrir: '#catalogue-titre' }[vue];
    $(titre)?.focus({ preventScroll: true });
  }

  // --- Gestes ---
  $('#catalogue-recherche').addEventListener('submit', (event) => event.preventDefault());
  $('#catalogue-champ').addEventListener('input', (event) => {
    etat.recherche = event.target.value;
    // Une recherche se fait dans toutes les marques : elle mène à l'écran « decouvrir ». Vidée, elle ramène à l'arrivée.
    if (etat.recherche.trim() && etat.vue === 'marques') {
      etat.vue = 'decouvrir';
      etat.parRecherche = true;
      choisirBoutique('');
    } else if (!etat.recherche.trim() && etat.vue === 'decouvrir' && etat.parRecherche) {
      etat.vue = 'marques';
      etat.parRecherche = false;
    }
    afficher();
  });
  racine.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'noter') {
      noter(etat.boutique, Number(value));
      afficherArticles();
      racine.querySelector(`input[name="noter"][value="${value}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (name === 'catalogue-boutique') etat.boutique = value;
    else if (name === 'catalogue-rayon') etat.rayon = value;
    else if (event.target.id === 'catalogue-tri') etat.tri = value;
    else return;
    afficherArticles();
  });
  racine.addEventListener('click', (event) => {
    const produit = event.target.closest('[data-produit]');
    if (produit) return surOuvrir(produit.dataset.produit);
    const visiter = event.target.closest('[data-visiter]');
    if (visiter) return surVisiter(visiter.dataset.visiter);
    const marque = event.target.closest('[data-marque]');
    if (marque) return aller('marque', marque.dataset.marque);
    if (event.target.closest('[data-decouvrir]')) return aller('decouvrir');
    if (event.target.closest('[data-retour]')) return aller('marques');
    if (event.target.closest('[data-effacer]')) {
      // « Tout afficher » : on garde l'écran, on enlève ce qui le restreint.
      remettre();
      if (etat.vue === 'decouvrir') choisirBoutique('');
      afficher();
    }
    const filtrer = event.target.closest('#catalogue-filtrer');
    if (filtrer) {
      const outils = $('#catalogue-outils');
      outils.hidden = !outils.hidden;
      filtrer.setAttribute('aria-expanded', String(!outils.hidden));
    }
    return undefined;
  });

  afficher();

  return {
    /** Ouvre le catalogue d'une marque ; sans argument, revient à l'écran des marques. */
    montrerBoutique(id = '') {
      aller(id ? 'marque' : 'marques', id, { viser: false });
    },
  };
}
