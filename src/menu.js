import { creerCompte } from './boutik/compte.js';
import { voiler } from './boutik/transition.js';
import { picto } from './pictos.js';
import { BOUTIQUES_DE_BASE } from './produits.js';
import { creerBureau } from './commerce.js';

// Le menu du monde : il s'ouvre avec le bouton « Menu » de la barre, ou avec la touche Échap.
// C'est une liste courte : le compte, le mode léger (un interrupteur), les commandes (repliées), la sortie.
// Il se ferme avec la croix, la touche Échap, ou un clic à côté.
//
// Son HTML est le bloc « menu » de index.html, ses styles sont dans style.css (partie « Menu »).
//
// Le compte est celui de la page d'arrivée (boutik/compte.js) : même fenêtre, mêmes données dans le navigateur.
// Chaque changement d'avatar est annoncé par l'évènement `boutik:avatar`, comme sur la page d'arrivée.
//
// `surPause(oui)` prévient le reste du site qu'une fenêtre est ouverte : le personnage ne doit plus répondre au clavier.
// `surCompte()` le prévient que le compte a changé (connexion, déconnexion, avatar).

const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CLE_PANIER = 'boutik.panier';

// L'adresse de la page d'arrivée. On en retire l'ancre (la page se rouvre en haut, sur la planète) et ce qui fait
// ouvrir le site directement sur une marque : `?marque=` et `?apercu=`, par lesquels un commerçant arrive depuis
// son Espace boutique. Avec eux, la page rechargée rouvrirait aussitôt la marque, et on ne pourrait plus quitter.
// Seul le style de rendu (`?style=`) est gardé.
function adresseAccueil() {
  const style = new URLSearchParams(window.location.search).get('style');
  return window.location.pathname + (style ? `?style=${encodeURIComponent(style)}` : '');
}

export function creerMenu({ surPause, surCompte, surGuide, annoncer, surQuitter }) {
  const menu = document.querySelector('#menu');
  const blocCompte = menu.querySelector('#menu-compte');
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  let compte = null;
  let fenetreCompte = null;

  menu.querySelector('#menu-commandes').innerHTML = (tactile
    ? ['Poussez le joystick pour avancer : à fond, vous courez.', 'Glissez le doigt sur l\'image pour tourner la vue.', 'Touchez un article pour le voir de près.']
    : ['Cliquez sur le sol pour avancer, ou utilisez les touches Z, Q, S, D.', 'Maintenez Maj pour courir.', 'Glissez la souris pour tourner la vue.', 'Échap ouvre et ferme ce menu.'])
    .map((ligne) => `<li>${ligne}</li>`).join('');

  const pause = () => surPause(Boolean(document.querySelector('dialog[open]')));
  menu.addEventListener('close', pause);

  // Le compte n'est créé qu'à l'entrée dans le monde : il relit alors ce que la page d'arrivée a enregistré.
  function leCompte() {
    if (compte) return compte;
    const avant = new Set(document.querySelectorAll('dialog'));
    compte = creerCompte({
      annoncer,
      porteCommercant: false,
      surChangement: (etat) => {
        afficherCompte();
        window.dispatchEvent(new CustomEvent('boutik:avatar', { detail: { ...etat.avatar } }));
        surCompte?.();
      },
    });
    fenetreCompte = [...document.querySelectorAll('dialog')].find((d) => !avant.has(d));
    fenetreCompte?.addEventListener('close', pause);
    return compte;
  }

  const connecte = () => {
    const { user } = leCompte().etat;
    return Boolean(user && !user.invite);
  };

  function afficherCompte() {
    const { user } = leCompte().etat;
    const ligne = (action, icone, titre, detail) => `<button type="button" class="menu-ligne" data-menu="${action}">
        ${picto(icone)}<span class="menu-ligne-texte"><b>${titre}</b>${detail ? `<small>${detail}</small>` : ''}</span></button>`;
    // Les mêmes mots que sur la page d'arrivée : « Mon compte » pour le visiteur. Dans le monde on est visiteur :
    // la porte « Je suis commerçant » n'y est pas. Seul un commerçant déjà connecté garde un raccourci vers son espace.
    const bureau = creerBureau(BOUTIQUES_DE_BASE);
    const maBoutique = bureau.session;
    blocCompte.innerHTML = (connecte()
      ? ligne('avatar', 'utilisateur', `Bonjour ${echapper(user.prenom)}`, 'Modifier mon avatar')
        + ligne('deconnexion', 'deconnexion', 'Se déconnecter', 'Retour à la page d’accueil')
      : ligne('connexion', 'utilisateur', 'Mon compte', 'Se connecter ou créer un compte'))
      + (maBoutique ? `<a class="menu-ligne" href="${import.meta.env.BASE_URL}espace-boutique/">
        ${picto('boutique')}<span class="menu-ligne-texte"><b>Mon Espace boutique</b><small>${echapper(bureau.brouillon(maBoutique)?.nom ?? '')}</small></span></a>` : '');
  }

  // Le menu sort avant de se fermer (animation de style.css). La promesse se tient quand il est fermé.
  const SORTIE = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200;
  let sortie = null;
  function fermer() {
    if (!menu.open) return Promise.resolve();
    if (sortie) return sortie;
    menu.dataset.sort = '';
    sortie = new Promise((fini) => setTimeout(fini, SORTIE)).then(() => {
      sortie = null;
      delete menu.dataset.sort;
      if (menu.open) menu.close();
    });
    return sortie;
  }
  menu.addEventListener('cancel', (event) => { // Échap
    event.preventDefault();
    fermer();
  });

  function ouvrir() {
    if (menu.open) return;
    afficherCompte();
    menu.showModal();
    menu.querySelector('#menu-titre').focus();
    pause();
  }

  // La fenêtre de compte de la page d'arrivée, ouverte depuis le monde : 'compte' ou 'avatar'.
  // 'deconnexion' déconnecte ; avec un panier plein, la fenêtre demande d'abord confirmation.
  function ouvrirCompte(mode) {
    if (menu.open) menu.close();
    leCompte();
    // La page d'arrivée a sa propre fenêtre de compte, restée dans la page : on la vide,
    // pour que deux champs ne portent pas le même identifiant.
    for (const fenetre of document.querySelectorAll('dialog.bk-dialogue')) {
      if (fenetre !== fenetreCompte && fenetre !== menu && !fenetre.open) fenetre.replaceChildren();
    }
    if (mode === 'deconnexion') compte.deconnecter();
    else compte.ouvrir(mode);
    pause();
  }

  // Retour à la page d'arrivée. Le site n'est pas rechargé : la page est restée là, sous la rue, il n'y a rien à attendre.
  // Le rideau de carrés ne sert qu'à passer de la rue en 3D à la page ; depuis la liste des marques, le retour est immédiat.
  // `message` : une phrase à dire en arrivant (« Vous êtes déconnecté. »).
  let depart = false;
  async function quitter(message = '') {
    if (depart) return;
    depart = true;
    if (menu.open) menu.close();
    let voile = null;
    if (document.body.dataset.mode === '3d') {
      document.body.dataset.boutikTransition = '';
      document.body.dataset.titre = ''; // la rue se fige sous le rideau (voir la boucle de src/main.js)
      voile = await voiler();
    }
    history.replaceState(null, '', adresseAccueil());
    surQuitter?.(message);
    await voile?.lever();
    delete document.body.dataset.boutikTransition;
    depart = false;
  }

  // Se déconnecter dans la rue ramène à la page d'arrivée, qui dit « Vous êtes déconnecté » (voir src/accueil.js).
  window.addEventListener('boutik:deconnexion', () => {
    if (document.querySelector('#accueil').dataset.ferme === undefined) return; // on y est déjà
    quitter('Vous êtes déconnecté.');
  });

  menu.addEventListener('click', (event) => {
    const action = event.target.closest('[data-menu]')?.dataset.menu;
    if (!action) {
      // Un clic à côté du menu le ferme. Sur un outil de la colonne (panier, avatar…), il ouvre cet outil
      // juste après : le menu se ferme, puis l'autre s'ouvre, en un seul geste.
      const dans = (cadre) => event.clientX >= cadre.left && event.clientX <= cadre.right && event.clientY >= cadre.top && event.clientY <= cadre.bottom;
      if (event.target !== menu || dans(menu.getBoundingClientRect())) return;
      const outil = [...document.querySelectorAll('.barre-outils .barre-bouton:not(#ouvrir-menu)')].find((bouton) => dans(bouton.getBoundingClientRect()));
      fermer().then(() => outil?.click());
      return;
    }
    if (action === 'fermer') fermer();
    else if (action === 'quitter') quitter();
    else if (action === 'guide') { menu.close(); surGuide?.(); }
    else ouvrirCompte(action); // connexion, avatar, deconnexion
  });

  return {
    ouvrir,
    ouvrirCompte,
    quitter,
    /** À chaque entrée dans le monde : le compte relit ce que la page d'arrivée a pu changer. */
    rafraichir() {
      if (!compte) return;
      compte.relire();
      afficherCompte();
      surCompte?.();
    },
    get connecte() { return connecte(); },
    /** Vrai quand la personne a donné ses mesures (avec ou sans compte) : le site peut alors conseiller une taille. */
    get avatarPret() { return leCompte().etat.avatarRegle; },
    get prenom() { return leCompte().etat.user?.prenom ?? ''; },
    get avatar() { return leCompte().etat.avatar; },
  };
}

// Le panier survit au retour à la page d'arrivée, le temps de la visite (jusqu'à la fermeture de l'onglet).
export const panierGarde = {
  lire() {
    try { return JSON.parse(sessionStorage.getItem(CLE_PANIER)) ?? []; } catch { return []; }
  },
  ecrire(panier) {
    try { sessionStorage.setItem(CLE_PANIER, JSON.stringify(panier)); } catch { /* navigation privée : tant pis */ }
  },
};
