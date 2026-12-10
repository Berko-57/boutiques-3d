import { CATALOGUE, MARQUES, PRODUITS, prixFormate } from './produits.js';
import { CLE_COMMERCE, compterVue, datesPublication, enregistrerCommande, idApercu, idMarqueDemandee } from './commerce.js';
import { svgVetement } from './formes.js';
import { creerAccueil } from './accueil.js';
import { creerCatalogue } from './catalogue.js';
import { creerDiscussion } from './discussion.js';
import { creerGuide } from './guide.js';
import { creerMenu, panierGarde } from './menu.js';
import { conseillerTaille } from './tailles.js';
import { logoBoutik } from './boutik/logo.js';
import { picto, poserPictos } from './pictos.js';

const $ = (selecteur) => document.querySelector(selecteur);
const trouver = (id) => CATALOGUE.find((p) => p.id === id);
// Image d'un article : sa photo s'il en a une, sinon un dessin de sa forme.
// (Une photo ajoutée par un commerçant depuis son Espace boutique est gardée dans le navigateur : elle commence par « data: ».)
const visuel = (p) => (p.photo
  ? `<img src="${p.photo.startsWith('data:') ? p.photo : import.meta.env.BASE_URL + p.photo}" alt="">`
  : svgVetement(p.forme, p.couleur));
const libelleTaille = (taille) => (taille.startsWith('Taille') ? taille : `Taille ${taille}`);
const enMetres = (cm) => `${(cm / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;

// Tout ce qui est en HTML par-dessus la 3D : barre, repères, fiche produit, panier.
// Règle de l'interface : une chose à la fois, le moins de mots possible, un seul bouton vert par écran.
// Le catalogue est dans catalogue.js, le menu dans menu.js, la discussion avec les vendeurs dans discussion.js,
// la page d'arrivée dans accueil.js.
// L'habillage suit la charte Boutik (boutik/charte.css), comme la page d'arrivée.
// `sons` : les sons du monde (src/sons.js) ; `surParole(idBoutique, texte)` : une personne de boutique vient de répondre.
export function creerInterface({ surEntrer, surMode, surVoirProduit, surParler, surFermetureFiche, surVisiterBoutique, surPause, sons, surParole }) {
  const panier = panierGarde.lire().filter((ligne) => trouver(ligne.id));
  let produitOuvert = null;
  let tailleChoisie = null;
  let mode = '3d';
  let minuterieAide = 0;
  const apercu = MARQUES.find((b) => b.id === idApercu()) ?? null;
  // La marque sur laquelle le site s'ouvre directement : celle de l'aperçu, ou celle de l'adresse (?marque=).
  let marqueDirecte = apercu ?? MARQUES.find((b) => b.id === idMarqueDemandee()) ?? null;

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

  // --- Les premiers pas dans la rue : trois consignes, une à la fois (voir guide.js) ---
  const guide = creerGuide({
    montrer: annoncer,
    masquer: masquerAide,
    tactile,
    libre: () => mode === '3d' && estEntre() && !document.querySelector('dialog[open]') && !panneaux.some((p) => p.dataset.ouvert !== undefined),
  });

  // --- Menu du monde (voir menu.js) ---
  const menu = creerMenu({
    surPause: (oui) => surPause?.(oui),
    surGuide: () => guide.recommencer(),
    // Connexion, déconnexion ou nouvel avatar : la taille conseillée de la fiche ouverte change avec lui.
    surCompte: () => {
      if (produitOuvert && fiche.dataset.ouvert !== undefined) conseiller(produitOuvert);
      $('#panier-compte').hidden = menu.connecte; // l'offre de compte de la confirmation n'a plus lieu d'être
    },
    annoncer: (message) => annoncer(message, 5000),
    // Retour à la page d'arrivée : tout se range, la page revient par-dessus, et le monde 3D attend derrière, à l'arrêt.
    surQuitter: (message) => {
      panneaux.forEach(fermer);
      masquerAide();
      delete document.body.dataset.entre;
      marqueDirecte = null; // l'adresse ne demande plus de marque : la version simple rouvre sur la liste
      accueil.rouvrir(message);
      changerMode('3d'); // la page d'arrivée est revenue : `surMode` coupe les commandes et le son du monde
    },
  });
  $('#ouvrir-menu').addEventListener('click', () => enchainer(() => menu.ouvrir()));
  // L'avatar se règle sans compte. La fiche reste dessous : sa taille conseillée change avec lui.
  $('#ouvrir-avatar').addEventListener('click', () => enchainer(() => menu.ouvrirCompte('avatar'), fiche));

  // --- Le son du monde : un bouton pour tout couper ou tout remettre (voir src/sons.js) ---
  const boutonSon = $('#ouvrir-son');
  function majSon() {
    const coupe = Boolean(sons?.coupe);
    boutonSon.innerHTML = `${picto(coupe ? 'son-coupe' : 'son')}<span class="barre-mot">${coupe ? 'Muet' : 'Son'}</span>`;
    boutonSon.setAttribute('aria-label', coupe ? 'Le son est coupé. Remettre le son' : 'Le son est activé. Couper le son');
    boutonSon.title = coupe ? 'Remettre le son' : 'Couper le son';
  }
  boutonSon.addEventListener('click', () => {
    sons?.couper(!sons.coupe);
    majSon();
    annoncer(sons?.coupe ? 'Son coupé' : 'Son activé', 1800);
  });
  majSon();
  $('#retour-accueil').addEventListener('click', () => menu.quitter());

  // --- Page d'arrivée (voir accueil.js) ---
  const accueil = creerAccueil({
    sons,
    // `detail` vaut { user, avatar, simpleMode, boutique } : le compte, l'avatar et la boutique choisie pour commencer.
    surEntrer: (detail) => {
      document.body.dataset.entre = '';
      menu.rafraichir();
      if (sans3d()) {
        // Pas de 3D sur cet appareil : on ouvre le catalogue à la place.
        changerMode('catalogue');
        return;
      }
      surEntrer(detail);
      guide.commencer();
    },
    surClassique: () => {
      document.body.dataset.entre = '';
      menu.rafraichir();
      changerMode('catalogue');
      if (marqueDirecte) vueCatalogue.montrerBoutique(marqueDirecte.id);
    },
  });

  // --- Les deux façons de visiter : le monde 3D et le catalogue ---
  // Un seul bouton dans la barre : il dit où l'on va (« Marques » depuis le monde, « Monde 3D » depuis la liste).
  const bascule = $('#bascule');
  function majBascule() {
    const versListe = mode === '3d';
    bascule.innerHTML = versListe ? `${picto('boutique')}<span>Marques</span>` : `${picto('cube')}<span>Monde 3D</span>`;
    bascule.title = versListe ? 'Les marques et leurs articles, en liste' : 'Revenir au monde 3D';
    bascule.setAttribute('aria-label', bascule.title);
  }
  function changerMode(nouveau) {
    mode = nouveau;
    document.body.dataset.mode = nouveau;
    catalogue.hidden = nouveau !== 'catalogue';
    majBascule();
    if (nouveau === 'catalogue') masquerAide();
    surMode(nouveau);
  }
  bascule.addEventListener('click', () => changerMode(mode === '3d' ? 'catalogue' : '3d'));
  majBascule();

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
  // Taille conseillée d'après l'avatar (voir tailles.js), en une ligne sous les tailles.
  // Tant que l'avatar n'a pas ses mesures, la ligne propose de le régler (pas besoin de compte).
  function conseiller(p) {
    const bloc = $('#fiche-conseil');
    const conseil = conseillerTaille(p, menu.avatar);
    bloc.hidden = !conseil;
    $('#fiche-tailles').querySelectorAll('button').forEach((b) => b.toggleAttribute('data-conseillee', Boolean(conseil && menu.avatarPret && b.dataset.taille === conseil.taille)));
    if (!conseil) return;
    if (!menu.avatarPret) {
      bloc.innerHTML = `<button type="button" class="bk-lien" data-compte="avatar">${picto('regle', { taille: 20 })}Quelle taille choisir ? Régler mon avatar</button>`;
      return;
    }
    const { taille, poids } = menu.avatar;
    bloc.innerHTML = `${picto('regle', { taille: 20 })}<p><b>Taille conseillée : ${conseil.taille}</b>
      ${conseil.exacte ? '' : `(pas de ${conseil.ideale} pour cet article) `}
      <span>d'après votre avatar, ${enMetres(taille)} et ${poids} kg</span></p>`;
    choisirTaille(conseil.taille);
  }

  function choisirTaille(taille) {
    tailleChoisie = taille;
    $('#fiche-tailles').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.taille === taille)));
  }

  function ouvrirFiche(id) {
    const p = trouver(id);
    produitOuvert = p;
    guide.fait('article');
    compterVue(id); // pour le tableau de bord du commerçant (sur cet appareil)
    $('#fiche-image').innerHTML = visuel(p);
    $('#fiche-boutique').textContent = p.nomBoutique;
    $('#fiche-nom').textContent = p.nom;
    $('#fiche-prix').textContent = prixFormate(p.prix);
    $('#fiche-description').textContent = p.description;
    $('#fiche-details').textContent = [p.matiere, p.nomCouleur].filter(Boolean).join(' · ');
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
    demande = '';
    majPanier();
    sons?.pop();
    $('#ajouter-texte').textContent = 'Ajouté au panier';
    setTimeout(() => { $('#ajouter-texte').textContent = 'Ajouter au panier'; }, 1400);
  });

  // --- Panier ---
  // Il est à la personne connectée : il se vide quand elle se déconnecte.
  window.addEventListener('boutik:deconnexion', () => {
    panier.length = 0;
    majPanier();
  });
  function majPanier() {
    panierGarde.ecrire(panier);
    const compteur = $('#compteur');
    compteur.textContent = panier.length;
    compteur.hidden = panier.length === 0; // un panier vide ne montre pas de zéro
    $('#ouvrir-panier').setAttribute('aria-label', panier.length === 0 ? 'Panier, vide' : `Panier, ${panier.length} ${panier.length > 1 ? 'articles' : 'article'}`);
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
    // Le choix du retrait ou de la livraison n'a de sens qu'avec un article dans le panier.
    $('#panier-reception').hidden = $('#panier-valider').hidden = panier.length === 0;
    montrerConfirmation(false);
  }

  // Le choix validé : une confirmation claire, qui redit ce qui a été choisi. Rien n'est payé (démo).
  // La demande est gardée sur cet appareil : chaque commerçant la retrouve dans son Espace boutique.
  let demande = ''; // le numéro de la demande en cours ; un panier modifié en ouvre une autre
  function montrerConfirmation(oui) {
    $('#panier-contenu').hidden = oui;
    $('#panier-confirmation').hidden = !oui;
    if (!oui) return;
    sons?.effet('commande');
    const retrait = document.querySelector('input[name="reception"]:checked').value === 'retrait';
    const boutiques = [...new Set(panier.map((ligne) => trouver(ligne.id).nomBoutique))];
    const lieux = new Intl.ListFormat('fr', { type: 'conjunction' }).format(boutiques);
    const nombre = `${panier.length} ${panier.length > 1 ? 'articles' : 'article'}`;
    $('#panier-confirmation-titre').textContent = retrait ? 'C’est noté : retrait en boutique' : 'C’est noté : livraison à domicile';
    $('#panier-confirmation-texte').textContent = retrait
      ? `Vous passerez chercher ${nombre} chez ${lieux}.`
      : `Vous recevrez ${nombre} de chez ${lieux} à votre adresse.`;
    demande = enregistrerCommande({
      reception: retrait ? 'retrait' : 'livraison',
      prenom: menu.connecte ? menu.prenom : '',
      lignes: panier.map((ligne) => { const p = trouver(ligne.id); return { id: p.id, nom: p.nom, boutique: p.boutique, taille: ligne.taille, prix: p.prix }; }),
    }, demande);
    $('#panier-compte').hidden = menu.connecte;
    $('#panier-confirmation-titre').focus();
  }
  $('#panier-creer-compte').addEventListener('click', () => menu.ouvrirCompte('compte'));
  $('#panier-valider').addEventListener('click', () => montrerConfirmation(true));
  $('#panier-retour').addEventListener('click', () => montrerConfirmation(false));
  $('#panier-liste').addEventListener('click', (event) => {
    const bouton = event.target.closest('[data-retirer]');
    if (!bouton) return;
    panier.splice(Number(bouton.dataset.retirer), 1);
    demande = '';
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
    surParole: (idBoutique, texte) => surParole?.(idBoutique, texte),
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
  // `cadre` : ce qui s'ouvre ensuite cadre aussi la caméra de près, elle n'a pas à reprendre sa place entre les deux.
  function fermer(panneau, cadre = false) {
    const etaitOuvert = panneau.dataset.ouvert !== undefined;
    delete panneau.dataset.ouvert;
    panneau.inert = true;
    // La fiche et la discussion cadrent la caméra de près : en les fermant, elle reprend sa place.
    if (etaitOuvert && cadre !== true && panneau !== panneauPanier && !panneaux.some((autre) => autre !== panneauPanier && autre.dataset.ouvert !== undefined)) surFermetureFiche?.();
    return etaitOuvert;
  }
  // Un seul à la fois, panneaux et menu : ce qui est ouvert se ferme d'abord, la suite s'ouvre une fois la place libre.
  // `sauf` : le panneau qui reste ouvert. Un nouveau geste pendant l'attente annule la suite prévue.
  const SORTIE = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220; // la sortie d'un panneau (style.css)
  let tour = 0;
  function enchainer(suite, sauf = null, cadre = false) {
    const moi = ++tour;
    const fermes = panneaux.filter((panneau) => panneau !== sauf).map((panneau) => fermer(panneau, cadre));
    if (!fermes.some(Boolean)) { delete document.body.dataset.enchaine; suite(); return; }
    document.body.dataset.enchaine = ''; // pendant l'attente, le joystick et les étiquettes ne reviennent pas
    setTimeout(() => {
      if (moi !== tour) return;
      delete document.body.dataset.enchaine;
      suite();
    }, SORTIE);
  }
  function ouvrirSeul(panneau) {
    enchainer(() => ouvrir(panneau), panneau, panneau !== panneauPanier);
  }
  document.querySelectorAll('[data-fermer]').forEach((bouton) =>
    bouton.addEventListener('click', () => fermer(bouton.closest('aside'))));

  // Échap : ferme la fiche ou le panier s'il y en a un d'ouvert, sinon ouvre le menu.
  // (Quand le menu ou une fenêtre de compte est ouvert, c'est le navigateur qui le ferme.)
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !estEntre() || document.querySelector('dialog[open]')) return;
    tour += 1; // rien n'attend plus de s'ouvrir
    delete document.body.dataset.enchaine;
    const fermes = panneaux.map((panneau) => fermer(panneau));
    if (fermes.some(Boolean)) return;
    event.preventDefault();
    setTimeout(() => menu.ouvrir(), 0);
  });
  panneaux.forEach(fermer);

  // --- Aperçu d'un commerçant : son brouillon, tel que les visiteurs le verront (voir src/commerce.js) ---
  // On saute la page d'arrivée pour ouvrir directement sa marque dans la vue simple.
  if (apercu) {
    $('#apercu-nom').textContent = apercu.nom;
    $('#apercu').hidden = false;
  }
  if (marqueDirecte) $('#entrer-classique').click();

  // --- Un commerçant vient de publier dans un autre onglet : on le dit, et un bouton montre sa boutique à jour ---
  // (Le site lit les boutiques à son ouverture : il faut recharger la page pour voir ce qui a été publié.)
  let publications = datesPublication();
  window.addEventListener('storage', (event) => {
    if (event.key !== CLE_COMMERCE) return;
    const maintenant = datesPublication();
    const change = Object.keys(maintenant).find((id) => maintenant[id] !== publications[id]);
    publications = maintenant;
    if (!change) return; // un brouillon enregistré : rien de nouveau pour les visiteurs
    $('#maj-voir').href = `?marque=${change}`;
    $('#maj').hidden = false;
  });

  return {
    ouvrirFiche,
    ouvrirDiscussion,
    ajouterRepereVendeur,
    fermerFiche: () => fermer(fiche),
    placerRepere,
    annoncer,
    masquerAide,
    guide,
    changerMode,
    montrerBoutique: (id) => vueCatalogue.montrerBoutique(id),
    accueil,
    get mode() { return mode; },
  };
}
