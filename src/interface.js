import { BOUTIQUES, PRODUITS, prixFormate } from './produits.js';
import { svgVetement } from './formes.js';
import { creerAccueil } from './accueil.js';

const $ = (selecteur) => document.querySelector(selecteur);
const trouver = (id) => PRODUITS.find((p) => p.id === id);
// Image d'un article : sa photo s'il en a une, sinon un dessin de sa forme.
const visuel = (p) => (p.photo
  ? `<img src="${import.meta.env.BASE_URL}${p.photo}" alt="">`
  : svgVetement(p.forme, p.couleur));
const libelleTaille = (taille) => (taille.startsWith('Taille') ? taille : `Taille ${taille}`);

// Tout ce qui est en HTML par-dessus la 3D : barre, repères, fiche produit, panier, vue classique.
// L'écran d'entrée est à part, dans accueil.js.
export function creerInterface({ surEntrer, surMode, surVoirProduit, surFermetureFiche }) {
  const panier = [];
  let produitOuvert = null;
  let tailleChoisie = null;
  let mode = '3d';
  let minuterieAide = 0;

  const fiche = $('#fiche');
  const panneauPanier = $('#panier');
  const classique = $('#classique');
  const aide = $('#aide');
  const reperes = $('#reperes');
  const tactile = window.matchMedia('(pointer: coarse)').matches;

  // --- Message en bas de l'écran ---
  function annoncer(message, duree = 3200) {
    clearTimeout(minuterieAide);
    aide.textContent = message;
    aide.dataset.visible = '';
    minuterieAide = setTimeout(masquerAide, duree);
  }
  function masquerAide() {
    clearTimeout(minuterieAide);
    delete aide.dataset.visible;
  }

  // --- Écran d'entrée (voir accueil.js) ---
  const accueil = creerAccueil({
    // `detail` vaut { user, avatar, simpleMode, boutique } : le compte, l'avatar et la boutique choisie pour commencer.
    surEntrer: (detail) => {
      document.body.dataset.entre = '';
      surEntrer(detail);
      annoncer(tactile ? 'Touchez le sol pour avancer' : 'Cliquez sur le sol pour avancer · Maj pour courir', 9000);
    },
    surClassique: () => {
      document.body.dataset.entre = '';
      changerMode('classique');
    },
  });

  // --- Modes d'affichage ---
  const boutonsMode = document.querySelectorAll('[data-mode]');
  function changerMode(nouveau) {
    mode = nouveau;
    document.body.dataset.mode = nouveau;
    classique.hidden = nouveau !== 'classique';
    boutonsMode.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === nouveau)));
    if (nouveau === 'classique') masquerAide();
    surMode(nouveau);
  }
  boutonsMode.forEach((bouton) => bouton.addEventListener('click', () => changerMode(bouton.dataset.mode)));

  // --- Vue classique : les mêmes articles, rangés par boutique ---
  $('#rayons').innerHTML = BOUTIQUES.map((boutique) => `
    <section class="rayon" aria-labelledby="rayon-${boutique.id}">
      <header>
        <h2 id="rayon-${boutique.id}">${boutique.nom}</h2>
        <p>${boutique.genre}</p>
      </header>
      <ul class="grille">${boutique.produits.map((p) => `
        <li>
          <button class="carte" data-produit="${p.id}">
            <span class="carte-image">${visuel(p)}</span>
            <span class="carte-nom">${p.nom}</span>
            <span class="carte-prix">${prixFormate(p.prix)}</span>
          </button>
        </li>`).join('')}
      </ul>
    </section>`).join('');
  $('#rayons').addEventListener('click', (event) => {
    const carte = event.target.closest('[data-produit]');
    if (carte) ouvrirFiche(carte.dataset.produit);
  });

  // --- Repères posés sur les articles dans la boutique ---
  const boutonsRepere = {};
  for (const p of PRODUITS) {
    const bouton = document.createElement('button');
    bouton.className = 'repere';
    bouton.hidden = true;
    bouton.innerHTML = `<span class="repere-point" aria-hidden="true"></span><span class="repere-texte"><b>${p.nom}</b> ${prixFormate(p.prix)}</span>`;
    bouton.setAttribute('aria-label', `${p.nom}, ${prixFormate(p.prix)}`);
    bouton.addEventListener('click', () => surVoirProduit(p.id));
    reperes.append(bouton);
    boutonsRepere[p.id] = bouton;
  }

  function placerRepere(id, x, y, visible, proche) {
    const bouton = boutonsRepere[id];
    bouton.hidden = !visible;
    if (!visible) return;
    // Près du bord droit, l'étiquette passe à gauche du point pour rester lisible.
    const aGauche = x > window.innerWidth - 250;
    bouton.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${aGauche ? ' translateX(calc(-100% + 44px))' : ''}`;
    bouton.classList.toggle('gauche', aGauche);
    bouton.classList.toggle('proche', proche);
  }

  // --- Fiche produit ---
  function ouvrirFiche(id) {
    const p = trouver(id);
    produitOuvert = p;
    tailleChoisie = p.tailleParDefaut;
    $('#fiche-image').innerHTML = visuel(p);
    $('#fiche-boutique').textContent = p.nomBoutique;
    $('#fiche-nom').textContent = p.nom;
    $('#fiche-prix').textContent = prixFormate(p.prix);
    $('#fiche-description').textContent = p.description;
    $('#fiche-matiere').textContent = p.matiere ?? '';
    $('#fiche-matiere').parentElement.style.display = p.matiere ? '' : 'none';
    $('#fiche-couleur').textContent = p.nomCouleur;
    $('#fiche-tailles').innerHTML = p.tailles.map((t) =>
      `<button type="button" data-taille="${t}" aria-pressed="${t === tailleChoisie}">${t}</button>`).join('');
    $('#ajouter').textContent = 'Ajouter au panier';
    ouvrir(fiche);
    fermer(panneauPanier);
    masquerAide();
  }
  $('#fiche-tailles').addEventListener('click', (event) => {
    const bouton = event.target.closest('[data-taille]');
    if (!bouton) return;
    tailleChoisie = bouton.dataset.taille;
    $('#fiche-tailles').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === bouton)));
  });
  $('#ajouter').addEventListener('click', () => {
    if (!produitOuvert) return;
    panier.push({ id: produitOuvert.id, taille: tailleChoisie });
    majPanier();
    $('#ajouter').textContent = 'Ajouté au panier';
    setTimeout(() => { $('#ajouter').textContent = 'Ajouter au panier'; }, 1400);
  });

  // --- Panier ---
  function majPanier() {
    const compteur = $('#compteur');
    compteur.textContent = panier.length;
    compteur.dataset.plein = panier.length > 0 ? 'oui' : 'non';
    const liste = $('#panier-liste');
    if (panier.length === 0) {
      liste.innerHTML = '<li class="panier-vide">Votre panier est vide.</li>';
    } else {
      liste.innerHTML = panier.map((ligne, i) => {
        const p = trouver(ligne.id);
        return `<li>
          <span class="panier-image">${visuel(p)}</span>
          <span class="panier-texte"><b>${p.nom}</b><small>${p.nomBoutique} · ${libelleTaille(ligne.taille)} · ${p.nomCouleur}</small></span>
          <span class="panier-prix">${prixFormate(p.prix)}</span>
          <button type="button" class="panier-retirer" data-retirer="${i}" aria-label="Retirer ${p.nom}">Retirer</button>
        </li>`;
      }).join('');
    }
    const total = panier.reduce((somme, ligne) => somme + trouver(ligne.id).prix, 0);
    $('#panier-total').textContent = prixFormate(total);
  }
  $('#panier-liste').addEventListener('click', (event) => {
    const bouton = event.target.closest('[data-retirer]');
    if (!bouton) return;
    panier.splice(Number(bouton.dataset.retirer), 1);
    majPanier();
  });
  $('#ouvrir-panier').addEventListener('click', () => {
    if (panneauPanier.dataset.ouvert !== undefined) {
      fermer(panneauPanier);
    } else {
      fermer(fiche);
      ouvrir(panneauPanier);
    }
  });
  majPanier();

  // --- Ouverture et fermeture des panneaux ---
  function ouvrir(panneau) {
    panneau.dataset.ouvert = '';
    panneau.inert = false;
  }
  function fermer(panneau) {
    const etaitOuvert = panneau.dataset.ouvert !== undefined;
    delete panneau.dataset.ouvert;
    panneau.inert = true;
    if (etaitOuvert && panneau === fiche) surFermetureFiche?.();
  }
  document.querySelectorAll('[data-fermer]').forEach((bouton) =>
    bouton.addEventListener('click', () => fermer(bouton.closest('aside'))));
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    fermer(fiche);
    fermer(panneauPanier);
  });
  fermer(fiche);
  fermer(panneauPanier);

  return {
    ouvrirFiche,
    fermerFiche: () => fermer(fiche),
    placerRepere,
    annoncer,
    masquerAide,
    changerMode,
    accueil,
    get mode() { return mode; },
  };
}
