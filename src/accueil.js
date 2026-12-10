import './boutik/charte.css';
import './boutik/sections.css';
import './accueil.css';
import { BOUTIQUES, BOUTIQUES_DE_BASE, CATALOGUE, PRODUITS } from './produits.js';
import { creerBureau } from './commerce.js';
import { logoBoutik } from './boutik/logo.js';
import { icone } from './boutik/icones.js';
import { apercuAvatar } from './boutik/avatar.js';
import { creerCompte } from './boutik/compte.js';
import { voiler } from './boutik/transition.js';
import { titreMotParMot, entrerEnScene, glisserAuDefilement } from './boutik/mouvement.js';
import { adoucirDefilement } from './boutik/defilement.js';
import { logoMarque } from './logo-marque.js';
import { poserPictos } from './pictos.js';
import { svgVetement } from './formes.js';
import { conseillerTaille } from './tailles.js';

// Page d'arrivée de Boutik. Elle dit d'abord à quoi sert Boutik : essayer les vêtements sur un personnage à sa
// morphologie, pour ne plus se tromper de taille.
// Premier écran : le titre, le bouton vert (« Créer mon personnage », ou « Découvrir les boutiques » quand il est déjà créé),
// et à côté l'essai : le personnage en 3D (celui de la rue, src/avatar-3d.js), un vêtement et sa taille conseillée.
// Plus bas, quand on fait défiler : le problème, les trois étapes montrées par des captures du site, les devantures
// des boutiques (on peut entrer directement dans l'une d'elles), les questions fréquentes, la rue en grand.
// Les commerçants ont leur page à part (commercants/).
// Son HTML est le bloc « accueil » à la fin de index.html, ses styles sont dans accueil.css et boutik/sections.css.
// La charte (couleurs, polices, boutons, champs) est dans boutik/charte.css.
//
// Les chiffres affichés viennent de produits.js : ils changent tout seuls quand on ajoute une boutique ou un article.
// La taille conseillée de l'essai est calculée pour de bon (src/tailles.js), avec le personnage du visiteur.
//
// Le reste du site ne lui demande que deux choses :
// - appeler `surEntrer(detail)` quand le visiteur entre dans la 3D,
// - appeler `surClassique(detail)` quand il choisit la version simple.
// `detail` vaut { user, avatar, simpleMode, boutique } : c'est le `onEnterWorld` du cahier des charges,
// avec en plus la boutique choisie pour commencer (ou null pour l'entrée de la rue).
// Quand on entre : l'écran de transition (les carrés et le logo) couvre la page, puis s'ouvre sur la rue.
// Chaque changement d'avatar est aussi annoncé par l'évènement `boutik:avatar`, pour l'habiller dans la rue.
//
// La planète en 3D (boutik/scene-titre.js) ne sert plus que d'écran de chargement, à la toute première visite.

// Les vêtements que le personnage essaie sur la page : trois hauts des boutiques d'exemple (jamais Sity, vraie marque).
const A_ESSAYER = ['colette-pull', 'minuit-sweat', 'air-coupe-vent'];
// Les boutiques dont la devanture a été photographiée dans la rue (public/arrivee/devanture-<id>.jpg).
const DEVANTURES = new Set(['sity', 'maison-colette', 'bleu-minuit', 'grand-air']);
const CLE_VU = 'boutik.vu'; // « oui » : ce navigateur a déjà vu l'écran de chargement à la planète

// `sons` : les sons du site (src/sons.js). Ici, seulement un « tic » sur les boutons et l'envol vers la rue.
export function creerAccueil({ surEntrer, surClassique, sons }) {
  const accueil = document.querySelector('#accueil');
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel) => accueil.querySelector(sel);

  $('#bk-logo').innerHTML = logoBoutik({ hauteur: 36 });
  accueil.querySelectorAll('[data-icone]').forEach((el) => { el.outerHTML = icone(el.dataset.icone); });
  poserPictos(accueil);
  $('#consigne').textContent = tactile
    ? 'Dans le village, touchez le sol pour avancer.'
    : 'Dans le village, cliquez sur le sol pour avancer.';

  // Tant que la page d'arrivée est là, la rue 3D derrière ne se dessine pas (voir main.js) : une seule scène à la fois.
  document.body.dataset.titre = '';

  // --- Le mouvement de la page (src/boutik/mouvement.js) ---
  // Le titre arrive mot par mot quand la page se montre (voir `montrer`, plus bas).
  const jouerTitre = titreMotParMot($('#bk-titre'));
  const infos = $('#bk-infos');

  // --- Les boutiques : chacune est un bouton, qui fait entrer directement chez elle ---
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  $('#bk-chiffres').textContent = `${pluriel(BOUTIQUES.length, 'boutique')} dans le village, ${pluriel(PRODUITS.length, 'article')}.`;
  // Sa devanture, telle qu'on la voit dans la rue. Une boutique ouverte ou modifiée par son commerçant n'a pas été
  // photographiée : elle montre son logo sur sa couleur.
  const vue = (b) => (DEVANTURES.has(b.id) && BOUTIQUES_DE_BASE.includes(b)
    ? `<img class="bk-boutique-vue" src="${import.meta.env.BASE_URL}arrivee/devanture-${b.id}.jpg" width="720" height="900" loading="lazy" alt="">`
    : `<span class="bk-boutique-vue bk-boutique-plaque" style="background:${b.plaque ?? 'var(--bk-bleu-nuit)'}">${logoMarque(b)}</span>`);
  $('#bk-boutiques').innerHTML = BOUTIQUES.map((b) => `
    <li><button type="button" class="bk-boutique" data-boutique="${b.id}">
      ${vue(b)}
      <span class="bk-boutique-texte"><span class="bk-boutique-nom">${echapper(b.nom)}</span><span class="bk-boutique-genre">${echapper(b.genre.split('·')[0].trim())}</span></span>
      <span class="bk-boutique-entrer">Entrer${icone('fleche-droite', { taille: 20 })}</span>
    </button></li>`).join('');

  // Plus bas, les titres, les lignes et les devantures entrent en scène quand on y arrive ; ceux d'une même rangée se suivent.
  // Les trois étapes, elles, s'empilent au défilement (classe bk-pile, src/boutik/sections.css) : rien à animer ici.
  entrerEnScene(infos.querySelectorAll('.bk-h2, .bk-lignes > li, .bk-reponse, #bk-boutiques > li, .bk-questions > details, .bk-fin-carton'));
  glisserAuDefilement($('#bk-avis'), accueil); // les avis glissent sur le côté pendant que la page défile

  // --- La page s'ouvre toujours tout en haut ---
  // Sans cela, un retour depuis la rue (« Quitter le monde », déconnexion) peut rouvrir la page là où on l'avait
  // laissée : le navigateur se souvient du défilement, et d'une ancre restée dans l'adresse.
  try { history.scrollRestoration = 'manual'; } catch { /* vieux navigateur : tant pis */ }
  const defilement = adoucirDefilement(accueil, $('#bk-ecran')); // la molette fait glisser la page (Lenis)
  const enHaut = () => defilement.scrollTo(0, { immediate: true, force: true });
  if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
  enHaut();
  window.addEventListener('pageshow', () => { if (accueil.dataset.ferme === undefined) enHaut(); });

  // --- Les messages de la page : une phrase sous l'en-tête, qui s'efface toute seule ---
  const zoneEtat = $('#bk-etat');
  let minuterieEtat = 0;
  function annoncer(message) {
    clearTimeout(minuterieEtat);
    zoneEtat.innerHTML = `${icone('valide', { taille: 20 })}<span>${echapper(message)}</span>`;
    zoneEtat.hidden = false;
    minuterieEtat = setTimeout(() => { zoneEtat.hidden = true; }, 7000);
  }
  // Déconnexion depuis cette page : on y reste, en haut, avec le message.
  window.addEventListener('boutik:deconnexion', () => {
    if (accueil.dataset.ferme !== undefined) return; // dans la rue : c'est le menu qui ramène ici (src/menu.js)
    enHaut();
    annoncer('Vous êtes déconnecté.');
  });

  // --- Le commerçant déjà connecté (dans son Espace boutique, sur cet appareil) : la page le sait et le lui dit ---
  const bureau = creerBureau(BOUTIQUES_DE_BASE);
  const maBoutique = bureau.session;
  if (maBoutique) {
    const nom = bureau.brouillon(maBoutique)?.nom ?? '';
    $('#bk-porte-commercant').textContent = 'Mon Espace boutique';
    $('#bk-lien-commercant').href = 'espace-boutique/';
    $('#bk-commercant-texte').textContent = nom ? `Votre boutique : ${nom}.` : 'Votre boutique.';
    $('#bk-commercant-bouton').textContent = 'Ouvrir mon Espace boutique';
    $('#bk-commercant-lien').href = 'espace-boutique/';
  }

  // --- Compte et avatar ---
  const compte = creerCompte({
    annoncer,
    porteCommercant: !maBoutique,
    surChangement: (etat) => {
      afficherCompte();
      window.dispatchEvent(new CustomEvent('boutik:avatar', { detail: { ...etat.avatar } }));
    },
  });

  // --- L'essai : le personnage, un vêtement, sa taille conseillée ---
  const aEssayer = A_ESSAYER.map((id) => CATALOGUE.find((p) => p.id === id)).filter(Boolean);
  let essaye = aEssayer[0] ?? null;
  let nouveauVetement = true; // la fiche vient de changer de vêtement : elle arrive en glissant, la taille conseillée s'allume
  let unTour = false; // le personnage fait un tour sur lui-même pour montrer le vêtement qu'on vient de choisir
  const cadrePerso = $('#bk-essai-perso');

  // Le personnage : d'abord son dessin schématique ; la 3D le remplace quand elle est possible (src/avatar-3d.js).
  function montrerPersonnage() {
    const { avatar } = compte.etat;
    if (!cadrePerso.querySelector('canvas')) cadrePerso.innerHTML = apercuAvatar(avatar, { fond: 'none' });
    window.dispatchEvent(new CustomEvent('boutik:apercu-avatar', { detail: { cadre: cadrePerso, avatar, balance: true, haut: essaye?.couleur ?? null, tour: unTour } }));
    unTour = false;
  }

  function afficherEssai() {
    const { avatar, avatarRegle } = compte.etat;
    const posture = avatar.posture === 'fauteuil' ? 'fauteuil' : 'debout';
    $('#bk-essai-posture').innerHTML = `
      <span class="bk-bascule-nom" aria-hidden="true">Personnage</span>
      <button type="button" data-posture="debout" aria-pressed="${posture === 'debout'}">Debout</button>
      <button type="button" data-posture="fauteuil" aria-pressed="${posture === 'fauteuil'}">En fauteuil</button>`;
    $('#bk-essai-choix').innerHTML = '<span class="bk-bascule-nom" aria-hidden="true">Essayer</span>' + aEssayer.map((p) => `
      <button type="button" data-essayer="${p.id}" aria-pressed="${p === essaye}"><span class="bk-pastille" style="background:${p.couleur}"></span>${echapper(p.nom.split(' ')[0])}</button>`).join('');
    if (!essaye) return;
    const conseil = conseillerTaille(essaye, avatar);
    $('#bk-essai-fiche').innerHTML = `
      <div class="bk-essai-vetement">${svgVetement(essaye.forme, essaye.couleur)}</div>
      <p class="bk-essai-nom">${echapper(essaye.nom)}</p>
      <p class="bk-essai-marque">${echapper([essaye.nomBoutique, essaye.nomCouleur].filter(Boolean).join(' · '))}</p>
      <ul class="bk-essai-tailles" aria-label="Tailles de cet article">
        ${essaye.tailles.map((t, i) => `<li style="--rang:${i}" class="${conseil?.taille === t ? 'conseillee' : ''}">${t}${conseil?.taille === t ? '<span class="bk-masque"> (conseillée)</span>' : ''}</li>`).join('')}
      </ul>
      ${conseil ? `<p class="bk-essai-conseil">${icone('valide', { taille: 20 })}<span>Taille conseillée${avatarRegle ? ' pour vous' : ''} : <b>${conseil.taille}</b></span></p>` : ''}
      <p class="bk-essai-note">${avatarRegle ? 'D’après votre personnage.' : 'Avec un personnage d’exemple. Créez le vôtre pour avoir votre taille.'}</p>`;
    // L'arrivée animée ne joue que pour un nouveau vêtement (et la première fois, quand la page se montre).
    $('#bk-essai-fiche').classList.toggle('bk-change', nouveauVetement || accueil.dataset.montre === undefined);
    nouveauVetement = false;
  }

  // Le bouton vert et ses liens. Sans personnage : « Créer mon personnage », et un lien pour entrer sans lui.
  // Avec : « Découvrir les boutiques », et un lien pour le modifier. `#entrer` fait toujours entrer dans la rue.
  function afficherDepart() {
    const { avatarRegle } = compte.etat;
    const simple = (id) => `<button type="button" class="bk-lien bk-simple" ${id ? `id="${id}"` : ''} data-action="simple" aria-describedby="bk-simple-aide">Version simple, sans 3D</button>`;
    const boutons = (haut) => (avatarRegle
      ? `<button type="button" class="bk-bouton principal bk-entrer" ${haut ? 'id="entrer"' : ''} data-action="entrer">${icone('fleche-droite')}Découvrir les boutiques</button>
         <div class="bk-depart-liens"><button type="button" class="bk-lien" data-action="avatar">${icone('crayon', { taille: 20 })}Modifier mon personnage</button>${simple(haut ? 'entrer-classique' : '')}</div>`
      : `<button type="button" class="bk-bouton principal bk-entrer" data-action="creer">${icone('utilisateur')}Créer mon personnage</button>
         <div class="bk-depart-liens"><button type="button" class="bk-lien" ${haut ? 'id="entrer"' : ''} data-action="entrer">Découvrir les boutiques sans personnage</button>${simple(haut ? 'entrer-classique' : '')}</div>`);
    $('#bk-depart').innerHTML = boutons(true);
    $('#bk-depart-fin').innerHTML = boutons(false);
  }

  function afficherCompte() {
    const { user } = compte.etat;
    const connecte = Boolean(user && !user.invite);
    // Un seul bouton, au même endroit : « Mon compte » ouvre la connexion ; connecté, il porte le prénom
    // et ouvre le compte (avatar, déconnexion).
    $('#bk-compte-haut').innerHTML = connecte
      ? `<button type="button" class="bk-bouton bk-connecte" data-action="compte" aria-label="Mon compte : ${echapper(user.prenom)}, connecté">${icone('utilisateur')}${echapper(user.prenom)}</button>`
      : `<button type="button" class="bk-bouton" data-action="connexion">${icone('utilisateur')}Mon compte</button>`;
    // Le bouton qui a le focus est redessiné : on le lui rend.
    const focus = document.activeElement?.closest?.('#bk-depart, #bk-depart-fin, #bk-essai-choix, #bk-essai-posture');
    const repere = focus ? ['data-action', 'data-essayer', 'data-posture'].map((a) => (document.activeElement.hasAttribute(a) ? `[${a}="${document.activeElement.getAttribute(a)}"]` : '')).join('') : '';
    afficherDepart();
    afficherEssai();
    if (focus && repere) focus.querySelector(repere)?.focus();
    montrerPersonnage();
  }
  afficherCompte();
  // L'aperçu 3D se branche juste après la création de cette page (src/main.js) : on le redemande une fois qu'il est là.
  setTimeout(montrerPersonnage, 0);
  // La fenêtre du compte prend l'aperçu 3D pour elle quand on règle l'avatar : à sa fermeture, il revient ici.
  document.addEventListener('close', (e) => {
    if (e.target.matches?.('dialog') && accueil.dataset.ferme === undefined) montrerPersonnage();
  }, true);

  // --- Entrer ---
  let enCours = false;
  async function entrer({ simpleMode = false, boutique = null } = {}) {
    if (enCours) return;
    enCours = true;
    const { user, avatar } = compte.etat;
    const detail = { user: user ?? { prenom: '', email: '', invite: true }, avatar, simpleMode, boutique };
    document.body.dataset.boutikTransition = '';
    if (simpleMode) {
      await accueil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.catch(() => {});
      fermer();
      delete document.body.dataset.titre;
      surClassique(detail);
    } else {
      // 1. L'écran de transition couvre la page : les carrés et le logo (avec un souffle qui monte).
      if (!reduit) sons?.envol();
      const voile = await voiler();
      // 2. Derrière, la page laisse place à la rue ; la caméra se place très haut au-dessus.
      fermer();
      delete document.body.dataset.titre;
      surEntrer(detail);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // la rue a sa première image
      // 3. Les carrés s'ouvrent sur la rue, pendant que la caméra plonge jusque derrière l'avatar.
      await voile.lever();
    }
    delete document.body.dataset.boutikTransition;
    enCours = false;
  }

  accueil.addEventListener('click', (e) => {
    // Le logo : on est déjà sur la page, il ramène en haut tout de suite, sans rien recharger.
    if (e.target.closest('#bk-logo')) {
      e.preventDefault();
      enHaut();
      return;
    }
    if (e.target.closest('button, a, summary')) sons?.tic(); // un « tic » discret sur les boutons et les liens de la page
    const posture = e.target.closest('[data-posture]')?.dataset.posture;
    if (posture) return void compte.modifierAvatar({ posture });
    const essayer = e.target.closest('[data-essayer]')?.dataset.essayer;
    if (essayer) {
      const choisi = aEssayer.find((p) => p.id === essayer) ?? essaye;
      nouveauVetement = unTour = choisi !== essaye;
      essaye = choisi;
      afficherCompte();
      return;
    }
    const chez = e.target.closest('[data-boutique]')?.dataset.boutique;
    if (chez) return void entrer({ boutique: chez });
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'entrer') entrer();
    if (action === 'simple') entrer({ simpleMode: true });
    // Créer son personnage, puis entrer dans la rue avec lui. Fermer la fenêtre sans finir : on reste ici.
    if (action === 'creer') compte.ouvrir('avatar', () => entrer());
    // Se connecter ou créer un compte ne fait pas entrer dans la rue : on reste ici, le bouton vert est juste là.
    if (action === 'connexion' || action === 'creation' || action === 'compte') compte.ouvrir('compte');
    if (action === 'avatar') compte.ouvrir('avatar');
    if (action === 'deconnexion') compte.deconnecter();
  });

  // --- L'arrivée : à la toute première visite, la planète tourne pendant le chargement, puis laisse la place ---
  // La page se montre : le premier écran entre en scène (le titre mot par mot, puis le texte, le bouton et l'essai).
  const montrer = () => {
    accueil.dataset.montre = '';
    jouerTitre();
  };
  (async () => {
    const voile = $('#bk-chargement');
    let dejaVu = true;
    try {
      dejaVu = localStorage.getItem(CLE_VU) === 'oui';
      localStorage.setItem(CLE_VU, 'oui');
    } catch { /* stockage fermé : pas d'écran de chargement */ }
    if (dejaVu || reduit) {
      voile.remove();
      accueil.dataset.pret = '';
      montrer();
      return;
    }
    voile.hidden = false;
    $('#bk-chargement-logo').innerHTML = logoBoutik({ hauteur: 40 });
    let planete = null;
    try {
      const { creerSceneTitre } = await import('./boutik/scene-titre.js');
      const toile = $('#bk-scene-titre');
      planete = creerSceneTitre({ canvas: toile, boutiques: BOUTIQUES });
      // La planète et ses anneaux tiennent au-dessus du logo et de la phrase de bienvenue.
      const cadrer = () => {
        const l = toile.clientWidth, h = toile.clientHeight;
        planete.cadrer({ left: l * 0.14, top: h * 0.1, width: l * 0.72, height: h * 0.56 });
      };
      cadrer();
      window.addEventListener('resize', cadrer, { once: true });
      planete.demarrer();
    } catch { /* pas de WebGL : le logo et la phrase suffisent */ }
    accueil.dataset.pret = ''; // la page est prête, sous la planète
    await new Promise((r) => setTimeout(r, planete ? 3200 : 1200));
    montrer(); // sous la planète qui s'efface
    await voile.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    planete?.arreter();
    voile.remove();
  })();

  function fermer() {
    accueil.dataset.ferme = '';
    accueil.inert = true;
  }

  // Retour depuis la rue ou la liste des marques : la page revient telle quelle, en haut, sans rien recharger.
  // `message` : une phrase à dire en arrivant (« Vous êtes déconnecté. »).
  function rouvrir(message = '') {
    for (const animation of accueil.getAnimations()) animation.cancel(); // le fondu de sortie de la version simple
    delete accueil.dataset.ferme;
    accueil.inert = false;
    document.body.dataset.titre = '';
    compte.relire(); // le compte ou le personnage ont pu changer dans la rue
    afficherCompte();
    enHaut();
    if (message) annoncer(message);
    $('#bk-depart .bk-bouton')?.focus({ preventScroll: true }); // le clavier repart du bouton principal
  }

  return {
    fermer,
    rouvrir,
    get ferme() { return accueil.dataset.ferme !== undefined; },
    get compte() { return compte.etat; },
  };
}

const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
