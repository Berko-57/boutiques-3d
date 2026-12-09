import { CATALOGUE, PRODUITS, prixFormate } from './produits.js';
import { svgVetement } from './formes.js';
import { creerAccueil } from './accueil.js';
import { creerCatalogue } from './catalogue.js';
import { creerDiscussion } from './discussion.js';
import { creerMenu, panierGarde } from './menu.js';
import { conseillerTaille } from './tailles.js';
import { logoBoutik } from './boutik/logo.js';
import { picto, poserPictos } from './pictos.js';

const $ = (selecteur) => document.querySelector(selecteur);
const trouver = (id) => CATALOGUE.find((p) => p.id === id);
// Image d'un article : sa photo s'il en a une, sinon un dessin de sa forme.
const visuel = (p) => (p.photo
  ? `<img src="${import.meta.env.BASE_URL}${p.photo}" alt="">`
  : svgVetement(p.forme, p.couleur));
const libelleTaille = (taille) => (taille.startsWith('Taille') ? taille : `Taille ${taille}`);
const enMetres = (cm) => `${(cm / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;

// Tout ce qui est en HTML par-dessus la 3D : barre, repères, fiche produit, panier.
// Le catalogue est dans catalogue.js, le menu dans menu.js, la discussion avec les vendeurs dans discussion.js,
// la page d'arrivée dans accueil.js.
// L'habillage suit la charte Boutik (boutik/charte.css), comme la page d'arrivée.
export function creerInterface({ surEntrer, surMode, surVoirProduit, surParler, surFermetureFiche, surVisiterBoutique, surPause }) {
  const panier = panierGarde.lire().filter((ligne) => trouver(ligne.id));
  let produitOuvert = null;
  let tailleChoisie = null;
  let mode = '3d';
  let minuterieAide = 0;

  const fiche = $('#fiche');
  const panneauPanier = $('#panier');
  const panneaux = [fiche, panneauPanier, $('#discussion')];
  const catalogue = $('#catalogue');
  const aide = $('#aide');
  const reperes = $('#reperes');
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  const estEntre = () => document.body.dataset.entre !== undefined;
  const sans3d = () => document.body.dataset.sans3d !== undefined;

  poserPictos();
  $('#retour-accueil').innerHTML = `<span class="logo-complet">${logoBoutik({ hauteur: 26, marge: false })}</span><span class="logo-court">${logoBoutik({ variante: 'b', hauteur: 28, marge: false })}</span>`;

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

  // --- Menu du monde (voir menu.js) ---
  const menu = creerMenu({
    surPause: (oui) => surPause?.(oui),
    // Connexion, déconnexion ou nouvel avatar : la taille conseillée de la fiche ouverte change avec lui.
    surCompte: () => { if (produitOuvert && fiche.dataset.ouvert !== undefined) conseiller(produitOuvert); },
  });
  $('#ouvrir-menu').addEventListener('click', () => menu.ouvrir());
  $('#retour-accueil').addEventListener('click', () => menu.quitter());

  // --- Page d'arrivée (voir accueil.js) ---
  const accueil = creerAccueil({
    // `detail` vaut { user, avatar, simpleMode, boutique } : le compte, l'avatar et la boutique choisie pour commencer.
    surEntrer: (detail) => {
      document.body.dataset.entre = '';
      if (sans3d()) {
        // Pas de 3D sur cet appareil : on ouvre le catalogue à la place.
        changerMode('catalogue');
        return;
      }
      surEntrer(detail);
      annoncer(tactile ? 'Touchez le sol pour avancer' : 'Cliquez sur le sol pour avancer · Maj pour courir', 9000);
    },
    surClassique: () => {
      document.body.dataset.entre = '';
      changerMode('catalogue');
    },
  });

  // --- Les deux façons de visiter : le monde 3D et le catalogue ---
  const boutonsMode = document.querySelectorAll('.modes [data-mode]');
  function changerMode(nouveau) {
    mode = nouveau;
    document.body.dataset.mode = nouveau;
    catalogue.hidden = nouveau !== 'catalogue';
    boutonsMode.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === nouveau)));
    if (nouveau === 'catalogue') masquerAide();
    surMode(nouveau);
  }
  boutonsMode.forEach((bouton) => bouton.addEventListener('click', () => changerMode(bouton.dataset.mode)));

  // --- Catalogue (voir catalogue.js) ---
  const vueCatalogue = creerCatalogue({
    visuel,
    surOuvrir: (id) => ouvrirFiche(id),
    surVisiter: (idBoutique) => {
      panneaux.forEach(fermer);
      changerMode('3d');
      surVisiterBoutique?.(idBoutique);
    },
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

  // Les vendeurs ont le même genre de repère, avec « Parler à … » : main.js les annonce quand la 3D est prête.
  function ajouterRepereVendeur({ id, appel }) {
    const bouton = document.createElement('button');
    bouton.className = 'repere repere-vendeur';
    bouton.hidden = true;
    bouton.innerHTML = `<span class="repere-point" aria-hidden="true"></span><span class="repere-texte"><b>Parler ${appel}</b></span>`;
    bouton.setAttribute('aria-label', `Parler ${appel}`);
    bouton.addEventListener('click', () => surParler?.(id));
    reperes.append(bouton);
    boutonsRepere[`vendeur-${id}`] = bouton;
  }

  function placerRepere(id, x, y, visible, proche) {
    const bouton = boutonsRepere[id];
    bouton.hidden = !visible;
    if (!visible) return;
    // Près du bord droit, l'étiquette passe à gauche du point pour rester lisible.
    const aGauche = x > window.innerWidth - 270;
    bouton.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${aGauche ? ' translateX(calc(-100% + 48px))' : ''}`;
    bouton.classList.toggle('gauche', aGauche);
    bouton.classList.toggle('proche', proche);
  }

  // --- Fiche produit ---
  // Taille conseillée d'après l'avatar (voir tailles.js). Sans compte, on propose d'en créer un.
  function conseiller(p) {
    const bloc = $('#fiche-conseil');
    const conseil = conseillerTaille(p, menu.avatar);
    bloc.hidden = !conseil;
    if (!conseil) return;
    if (!menu.connecte) {
      bloc.innerHTML = `${picto('regle')}<p><b>Quelle taille choisir ?</b> Créez votre avatar : nous vous conseillerons une taille.
        <button type="button" class="bk-lien" data-compte="creation">Créer mon avatar</button></p>`;
      return;
    }
    const { taille, poids } = menu.avatar;
    bloc.innerHTML = `${picto('regle')}<p><b>Taille conseillée pour votre avatar : ${conseil.taille}</b>
      ${conseil.exacte ? '' : `Cet article n'existe pas en ${conseil.ideale} : ${conseil.taille} est la taille la plus proche. `}
      Estimation d'après votre avatar (${enMetres(taille)}, ${poids} kg), à titre indicatif.</p>`;
    choisirTaille(conseil.taille);
  }

  function choisirTaille(taille) {
    tailleChoisie = taille;
    $('#fiche-tailles').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.taille === taille)));
  }

  function ouvrirFiche(id) {
    const p = trouver(id);
    produitOuvert = p;
    $('#fiche-image').innerHTML = visuel(p);
    $('#fiche-boutique').textContent = p.nomBoutique;
    $('#fiche-nom').textContent = p.nom;
    $('#fiche-prix').textContent = prixFormate(p.prix);
    $('#fiche-description').textContent = p.description;
    $('#fiche-matiere').textContent = p.matiere ?? '';
    $('#fiche-matiere').parentElement.style.display = p.matiere ? '' : 'none';
    $('#fiche-couleur').textContent = p.nomCouleur;
    $('#fiche-tailles').innerHTML = p.tailles.map((t) => `<button type="button" data-taille="${t}">${t}</button>`).join('');
    choisirTaille(p.tailleParDefaut);
    conseiller(p);
    $('#ajouter-texte').textContent = 'Ajouter au panier';
    ouvrirSeul(fiche);
    masquerAide();
  }
  $('#fiche-tailles').addEventListener('click', (event) => {
    const bouton = event.target.closest('[data-taille]');
    if (bouton) choisirTaille(bouton.dataset.taille);
  });
  $('#fiche-conseil').addEventListener('click', (event) => {
    const bouton = event.target.closest('[data-compte]');
    if (bouton) menu.ouvrirCompte(bouton.dataset.compte);
  });
  $('#ajouter').addEventListener('click', () => {
    if (!produitOuvert) return;
    panier.push({ id: produitOuvert.id, taille: tailleChoisie });
    majPanier();
    $('#ajouter-texte').textContent = 'Ajouté au panier';
    setTimeout(() => { $('#ajouter-texte').textContent = 'Ajouter au panier'; }, 1400);
  });

  // --- Panier ---
  function majPanier() {
    panierGarde.ecrire(panier);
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
          <button type="button" class="bk-lien panier-retirer" data-retirer="${i}" aria-label="Retirer ${p.nom}">Retirer</button>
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
    if (panneauPanier.dataset.ouvert !== undefined) fermer(panneauPanier);
    else ouvrirSeul(panneauPanier);
  });
  majPanier();

  // --- Discussion avec la personne qui tient une boutique (voir discussion.js) ---
  const discussion = creerDiscussion({
    surVoirProduit: (id) => surVoirProduit(id),
    surCatalogue: (idBoutique) => {
      fermer(discussion.panneau);
      vueCatalogue.montrerBoutique(idBoutique);
      changerMode('catalogue');
    },
  });
  function ouvrirDiscussion(idBoutique) {
    discussion.commencer(idBoutique);
    ouvrirSeul(discussion.panneau);
    masquerAide();
  }

  // --- Ouverture et fermeture des panneaux ---
  function ouvrir(panneau) {
    panneau.dataset.ouvert = '';
    panneau.inert = false;
  }
  function fermer(panneau) {
    const etaitOuvert = panneau.dataset.ouvert !== undefined;
    delete panneau.dataset.ouvert;
    panneau.inert = true;
    // La fiche et la discussion cadrent la caméra de près : en les fermant, elle reprend sa place.
    if (etaitOuvert && panneau !== panneauPanier && !panneaux.some((autre) => autre !== panneauPanier && autre.dataset.ouvert !== undefined)) surFermetureFiche?.();
    return etaitOuvert;
  }
  // Un seul panneau à la fois.
  function ouvrirSeul(panneau) {
    ouvrir(panneau);
    for (const autre of panneaux) if (autre !== panneau) fermer(autre);
  }
  document.querySelectorAll('[data-fermer]').forEach((bouton) =>
    bouton.addEventListener('click', () => fermer(bouton.closest('aside'))));

  // Échap : ferme la fiche ou le panier s'il y en a un d'ouvert, sinon ouvre le menu.
  // (Quand le menu ou une fenêtre de compte est ouvert, c'est le navigateur qui le ferme.)
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !estEntre() || document.querySelector('dialog[open]')) return;
    const fermes = panneaux.map(fermer);
    if (fermes.some(Boolean)) return;
    event.preventDefault();
    setTimeout(() => menu.ouvrir(), 0);
  });
  panneaux.forEach(fermer);

  return {
    ouvrirFiche,
    ouvrirDiscussion,
    ajouterRepereVendeur,
    fermerFiche: () => fermer(fiche),
    placerRepere,
    annoncer,
    masquerAide,
    changerMode,
    montrerBoutique: (id) => vueCatalogue.montrerBoutique(id),
    accueil,
    get mode() { return mode; },
  };
}
