import './boutik/charte.css';
import './accueil.css';
import { BOUTIQUES, BOUTIQUES_DE_BASE, PRODUITS } from './produits.js';
import { creerBureau } from './commerce.js';
import { logoBoutik } from './boutik/logo.js';
import { icone } from './boutik/icones.js';
import { apercuAvatar, decrireAvatar } from './boutik/avatar.js';
import { creerCompte } from './boutik/compte.js';
import { accueillir, voiler } from './boutik/transition.js';
import { creerSceneTitre } from './boutik/scene-titre.js';
import { logoMarque } from './logo-marque.js';

// Page d'arrivée de Boutik. Premier écran : la planète, une scène 3D (boutik/scene-titre.js), et un seul
// geste : le bouton « Entrer dans la rue » (un clic sur la planète fait la même chose).
// Plus bas, quand on fait défiler : comment ça marche, les boutiques (on peut entrer directement dans l'une d'elles),
// l'avatar et l'entrée des commerçants.
// Son HTML est le bloc « accueil » à la fin de index.html, ses styles sont dans accueil.css.
// La charte (couleurs, polices, boutons, champs) est dans boutik/charte.css.
//
// Les chiffres affichés viennent de produits.js : ils changent tout seuls quand on ajoute une boutique ou un article.
//
// Le reste du site ne lui demande que deux choses :
// - appeler `surEntrer(detail)` quand le visiteur entre dans la 3D,
// - appeler `surClassique(detail)` quand il choisit la version simple.
// `detail` vaut { user, avatar, simpleMode, boutique } : c'est le `onEnterWorld` du cahier des charges,
// avec en plus la boutique choisie pour commencer (ou null pour l'entrée de la rue).
// Quand on entre : le HUD s'efface, la planète grossit, l'écran de transition revient, puis s'ouvre sur la rue.
// Chaque changement d'avatar est aussi annoncé par l'évènement `boutik:avatar`, pour l'habiller dans la rue.

// `sons` : les sons du site (src/sons.js). Ici, seulement un « tic » sur les boutons et l'envol vers la rue.
export function creerAccueil({ surEntrer, surClassique, sons }) {
  const accueil = document.querySelector('#accueil');
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel) => accueil.querySelector(sel);

  $('#bk-logo').innerHTML = logoBoutik({ hauteur: 36 });
  accueil.querySelectorAll('[data-icone]').forEach((el) => { el.outerHTML = icone(el.dataset.icone); });
  $('#consigne').textContent = tactile
    ? 'Dans la rue, touchez le sol pour avancer.'
    : 'Dans la rue, cliquez sur le sol pour avancer. Vous pouvez aussi appuyer sur Entrée pour commencer.';

  // --- La planète, en 3D, cadrée dans la zone libre du centre ---
  // Tant que l'écran titre est là, la rue 3D derrière ne se dessine pas (voir main.js) : une seule scène à la fois.
  document.body.dataset.titre = '';
  let scene3D = null;
  try {
    scene3D = creerSceneTitre({ canvas: $('#bk-scene-titre'), boutiques: BOUTIQUES });
  } catch {
    accueil.dataset.sans3d = ''; // pas de WebGL : l'écran titre reste complet, sans la planète
  }
  // La planète est cadrée dans la zone libre du premier écran (coordonnées prises par rapport au canvas).
  const espace = $('#bk-espace');
  const toile = $('#bk-scene-titre');
  const cadrer = () => {
    const e = espace.getBoundingClientRect();
    const c = toile.getBoundingClientRect();
    scene3D?.cadrer({ left: e.left - c.left, top: e.top - c.top, width: e.width, height: e.height });
  };
  new ResizeObserver(cadrer).observe(espace);
  cadrer();

  // Quand on fait défiler vers la suite, la planète ne se voit plus : elle cesse de se dessiner.
  // Et les blocs du bas entrent en scène quand ils arrivent à l'écran.
  const infos = $('#bk-infos');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => scene3D?.pause(!e.isIntersecting)).observe($('.bk-hero'));
    new IntersectionObserver(([e], obs) => {
      if (!e.isIntersecting) return;
      infos.dataset.vu = '';
      obs.disconnect();
    }, { threshold: 0.05 }).observe(infos);
  } else {
    infos.dataset.vu = '';
  }
  if (reduit) infos.dataset.vu = '';

  // --- Les boutiques : chacune est un bouton, qui fait entrer directement chez elle ---
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  $('#bk-chiffres').textContent = `${pluriel(BOUTIQUES.length, 'boutique')} indépendante${BOUTIQUES.length > 1 ? 's' : ''}, ${pluriel(PRODUITS.length, 'article')}.`;
  $('#bk-boutiques').innerHTML = BOUTIQUES.map((b) => `
    <li><button type="button" class="bk-boutique" data-boutique="${b.id}">
      ${logoMarque(b)}
      <span class="bk-boutique-texte"><span class="bk-boutique-nom">${echapper(b.nom)}</span><span class="bk-boutique-genre">${echapper(b.genre.split('·')[0].trim())}</span></span>
      <span class="bk-boutique-entrer">Entrer${icone('fleche-droite', { taille: 20 })}</span>
    </button></li>`).join('');

  // --- La page s'ouvre toujours tout en haut, sur la planète ---
  // Sans cela, un retour depuis la rue (« Quitter le monde », déconnexion) peut rouvrir la page là où on l'avait
  // laissée : le navigateur se souvient du défilement, et d'une ancre restée dans l'adresse.
  try { history.scrollRestoration = 'manual'; } catch { /* vieux navigateur : tant pis */ }
  const enHaut = () => accueil.scrollTo({ top: 0, behavior: 'instant' });
  if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
  enHaut();
  window.addEventListener('pageshow', () => { if (accueil.dataset.ferme === undefined) enHaut(); });
  // « Comment ça marche » fait défiler la page sans rien écrire dans l'adresse.
  $('.bk-decouvrir').addEventListener('click', (e) => {
    e.preventDefault();
    infos.scrollIntoView({ behavior: reduit ? 'instant' : 'smooth', block: 'start' });
    infos.querySelector('h2')?.focus({ preventScroll: true });
  });

  // --- Les messages de la page : une phrase sous l'en-tête, qui s'efface toute seule ---
  const zoneEtat = $('#bk-etat');
  let minuterieEtat = 0;
  function annoncer(message) {
    clearTimeout(minuterieEtat);
    zoneEtat.innerHTML = `${icone('valide', { taille: 20 })}<span>${echapper(message)}</span>`;
    zoneEtat.hidden = false;
    minuterieEtat = setTimeout(() => { zoneEtat.hidden = true; }, 7000);
  }
  // Un message laissé par la page d'avant (on s'est déconnecté dans la rue, et le site a ramené ici).
  try {
    const laisse = sessionStorage.getItem(CLE_MESSAGE);
    sessionStorage.removeItem(CLE_MESSAGE);
    if (laisse) annoncer(laisse);
  } catch { /* navigation privée : pas de message */ }
  // Déconnexion depuis cette page : on y reste, en haut, avec le message.
  window.addEventListener('boutik:deconnexion', () => {
    if (accueil.dataset.ferme !== undefined) return; // dans la rue : c'est le menu qui ramène ici (src/menu.js)
    try { sessionStorage.removeItem(CLE_MESSAGE); } catch { /* rien à effacer */ }
    enHaut();
    annoncer('Vous êtes déconnecté.');
  });

  // --- Le commerçant déjà connecté (dans son Espace boutique, sur cet appareil) : la page le sait et le lui dit ---
  const bureau = creerBureau(BOUTIQUES_DE_BASE);
  const maBoutique = bureau.session;
  if (maBoutique) {
    const nom = bureau.brouillon(maBoutique)?.nom ?? '';
    $('#bk-porte-commercant').textContent = 'Mon Espace boutique';
    $('#bk-commercant-titre').textContent = nom ? `Votre boutique : ${nom}` : 'Votre boutique';
    $('#bk-commercant-texte').textContent = 'Retrouvez vos articles, vos demandes et votre aménagement.';
    $('#bk-commercant-bouton').textContent = 'Ouvrir mon Espace boutique';
  }

  // --- Compte et avatar ---
  const compte = creerCompte({
    annoncer,
    porteCommercant: !maBoutique,
    surChangement: (etat) => {
      afficherCompte();
      scene3D?.habiller(etat.avatar);
      window.dispatchEvent(new CustomEvent('boutik:avatar', { detail: { ...etat.avatar } }));
    },
  });

  function afficherCompte() {
    const { user, avatar } = compte.etat;
    const connecte = Boolean(user && !user.invite);
    // Un seul bouton, au même endroit : « Mon compte » ouvre la connexion ; connecté, il porte le prénom
    // et ouvre le compte (avatar, déconnexion).
    $('#bk-compte-haut').innerHTML = connecte
      ? `<button type="button" class="bk-bouton bk-connecte" data-action="compte" aria-label="Mon compte : ${echapper(user.prenom)}, connecté">${icone('utilisateur')}${echapper(user.prenom)}</button>`
      : `<button type="button" class="bk-bouton" data-action="connexion">${icone('utilisateur')}Mon compte</button>`;
    const posture = avatar.posture === 'fauteuil' ? 'fauteuil' : 'debout';
    $('#bk-carte-avatar').innerHTML = `
      <div class="bk-carte-avatar-dessin">${apercuAvatar(avatar, { serre: true })}</div>
      <div class="bk-carte-avatar-texte">
        <h2 class="bk-carte-titre">${connecte ? `Bonjour ${echapper(user.prenom)}` : 'Votre avatar'}</h2>
        <p>${connecte ? decrireAvatar(avatar) : 'Il se promène dans la rue à votre place, debout ou en fauteuil.'}</p>
        <div class="bk-bascule" role="group" aria-label="Posture de l'avatar">
          <button type="button" data-posture="debout" aria-pressed="${posture === 'debout'}">Debout</button>
          <button type="button" data-posture="fauteuil" aria-pressed="${posture === 'fauteuil'}">En fauteuil</button>
        </div>
        <div class="bk-carte-avatar-liens">
          <button type="button" class="bk-lien" data-action="avatar">${icone('crayon', { taille: 20 })}Régler mon avatar</button>
          ${connecte ? '<button type="button" class="bk-lien" data-action="deconnexion">Se déconnecter</button>' : ''}
        </div>
      </div>`;
  }
  afficherCompte();
  scene3D?.habiller(compte.etat.avatar);

  // --- Entrer ---
  let enCours = false;
  async function entrer({ simpleMode = false, boutique = null } = {}) {
    if (enCours) return;
    enCours = true;
    const { user, avatar } = compte.etat;
    const detail = { user: user ?? { prenom: '', email: '', invite: true }, avatar, simpleMode, boutique };
    document.body.dataset.boutikTransition = '';
    accueil.scrollTo({ top: 0, behavior: 'instant' });
    if (simpleMode) {
      await accueil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.catch(() => {});
      fermer();
      delete document.body.dataset.titre;
      surClassique(detail);
    } else {
      // 1. Tout le HUD s'efface : il ne reste que la planète, qui grossit (avec un souffle qui monte).
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) sons?.envol();
      replier();
      await scene3D?.grossir();
      // 2. L'écran de transition revient, comme à l'arrivée sur le site : les carrés et le logo.
      const voile = await voiler();
      // 3. Derrière, l'écran titre laisse place à la rue ; la caméra se place très haut au-dessus.
      fermer();
      delete document.body.dataset.titre;
      surEntrer(detail);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // la rue a sa première image
      // 4. Les carrés s'ouvrent sur la rue, pendant que la caméra plonge jusque derrière l'avatar.
      await voile.lever();
    }
    delete document.body.dataset.boutikTransition;
    enCours = false;
  }

  // On entre par le bouton « Entrer dans la rue », ou en cliquant sur la planète.
  // Au survol de l'un ou de l'autre (ou au focus clavier du bouton), la planète grossit un peu et tourne plus vite.
  const planete = $('#entrer');
  const boutonEntrer = $('#entrer-bouton');
  for (const cible of [planete, boutonEntrer]) {
    cible.addEventListener('click', () => entrer());
    for (const [type, oui] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) {
      cible.addEventListener(type, () => scene3D?.survoler(oui));
    }
  }
  $('#entrer-classique').addEventListener('click', () => entrer({ simpleMode: true }));

  accueil.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) sons?.tic(); // un « tic » discret sur les boutons et les liens de la page
    const posture = e.target.closest('[data-posture]')?.dataset.posture;
    if (posture) {
      compte.modifierAvatar({ posture });
      accueil.querySelector(`[data-posture="${posture}"]`)?.focus();
      return;
    }
    const chez = e.target.closest('[data-boutique]')?.dataset.boutique;
    if (chez) return void entrer({ boutique: chez });
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'entrer') entrer();
    if (action === 'simple') entrer({ simpleMode: true });
    // Se connecter ou créer un compte ne fait pas entrer dans la rue : on reste ici, le bouton vert est juste là.
    if (action === 'connexion' || action === 'creation' || action === 'compte') compte.ouvrir('compte');
    if (action === 'avatar') compte.ouvrir('avatar');
    if (action === 'deconnexion') compte.deconnecter();
  });

  // Comme dans un jeu : la touche Entrée lance la visite, quand rien d'autre n'a le focus.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || accueil.inert || document.querySelector('dialog[open]')) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    e.preventDefault();
    entrer();
  });

  accueillir({ ecran: accueil, tuiles: $('#bk-tuiles'), quandPret: () => scene3D?.demarrer() });

  // Les panneaux s'écartent vers les bords quand on entre.
  function replier() {
    if (reduit) return;
    const sens = { gauche: 'translateX(-120%)', droite: 'translateX(120%)', haut: 'translateY(-180%)', bas: 'translateY(180%)' };
    for (const el of accueil.querySelectorAll('[data-glisse]')) {
      el.animate([{ transform: 'none' }, { transform: sens[el.dataset.glisse] }], { duration: 560, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' });
    }
  }

  function fermer() {
    accueil.dataset.ferme = '';
    accueil.inert = true;
    scene3D?.arreter();
  }

  return {
    fermer,
    get ferme() { return accueil.dataset.ferme !== undefined; },
    get compte() { return compte.etat; },
  };
}

// Un message à montrer à la prochaine arrivée sur cette page (gardé le temps de l'onglet).
export const CLE_MESSAGE = 'boutik.message';

const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
