import './boutik/charte.css';
import './accueil.css';
import { BOUTIQUES, PRODUITS } from './produits.js';
import { logoBoutik } from './boutik/logo.js';
import { icone } from './boutik/icones.js';
import { apercuAvatar, decrireAvatar } from './boutik/avatar.js';
import { creerCompte } from './boutik/compte.js';
import { accueillir, voiler } from './boutik/transition.js';
import { creerSceneTitre } from './boutik/scene-titre.js';

// Page d'arrivée de Boutik. Premier écran : « la planète Nancy », une scène 3D (boutik/scene-titre.js), presque seule.
// Plus bas, quand on fait défiler : les chiffres, l'avatar et le choix de la boutique, en tableau de bord.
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

const DEFILE = ['Visite de la boutique en 3D', 'Essayage sur votre avatar', 'Debout ou en fauteuil', 'Livraison ou retrait à Nancy', 'Des boutiques indépendantes'];

export function creerAccueil({ surEntrer, surClassique }) {
  const accueil = document.querySelector('#accueil');
  const tactile = window.matchMedia('(pointer: coarse)').matches;
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (sel) => accueil.querySelector(sel);

  $('#bk-logo').innerHTML = logoBoutik({ hauteur: 36 });
  accueil.querySelectorAll('[data-icone]').forEach((el) => { el.outerHTML = icone(el.dataset.icone); });
  $('#consigne').textContent = tactile
    ? 'Dans la rue, touchez le sol pour avancer.'
    : 'Dans la rue, cliquez sur le sol pour avancer. Vous pouvez aussi appuyer sur Entrée pour commencer.';

  // --- Bandeau qui défile (doublé pour boucler sans saut) ---
  const piste = $('.bk-defile-piste');
  const morceaux = DEFILE.map((t) => `<span>${t}</span><span class="bk-defile-point"></span>`).join('');
  piste.innerHTML = `<div>${morceaux}</div><div>${morceaux}</div>`;

  // --- Compteurs, façon afficheur : chaque chiffre roule jusqu'à sa valeur ---
  const VALEURS = { boutiques: BOUTIQUES.length, pieces: PRODUITS.length };
  for (const compteur of accueil.querySelectorAll('.bk-compteur')) {
    const valeur = String(VALEURS[compteur.dataset.valeur] ?? compteur.dataset.valeur);
    compteur.setAttribute('aria-label', valeur);
    compteur.innerHTML = [...valeur].map((c, i) => `<span class="bk-chiffre" aria-hidden="true" style="--c:${c};--i:${i}">
      <span>${'0123456789'.split('').map((d) => `<span>${d}</span>`).join('')}</span></span>`).join('');
  }

  // --- La planète Nancy, en 3D, cadrée dans la zone libre du centre ---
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

  // Quand on fait défiler vers les chiffres, la planète ne se voit plus : elle cesse de se dessiner.
  // Et les chiffres roulent quand ils arrivent à l'écran.
  const infos = $('#bk-infos');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => scene3D?.pause(!e.isIntersecting)).observe($('.bk-hero'));
    new IntersectionObserver(([e], obs) => {
      if (!e.isIntersecting) return;
      infos.dataset.vu = '';
      obs.disconnect();
    }, { threshold: 0.15 }).observe(infos);
  } else {
    infos.dataset.vu = '';
  }
  if (reduit) infos.dataset.vu = '';

  // --- Par où entrer : l'entrée de la rue, ou directement une boutique ---
  let boutique = null;
  const ENTREES = [{ id: '', nom: 'L\'entrée de la rue', genre: 'Pour flâner devant les vitrines', pieces: PRODUITS.length },
    ...BOUTIQUES.map((b) => ({ id: b.id, nom: b.nom, genre: b.genre.split('·')[0].trim(), pieces: b.produits.length }))];
  $('#bk-liste-entrees').innerHTML = ENTREES.map((e, i) => `
    <label class="bk-entree-ligne">
      <input type="radio" name="bk-entree" value="${e.id}" ${i === 0 ? 'checked' : ''}>
      <span class="bk-entree-rang" aria-hidden="true">${i === 0 ? icone('repere', { taille: 20 }) : i}</span>
      <span class="bk-entree-texte"><span class="bk-entree-nom">${e.nom}</span><span class="bk-entree-genre">${e.genre}</span></span>
      <span class="bk-entree-pieces"><span class="bk-points" aria-hidden="true">${'<span></span>'.repeat(Math.min(12, e.pieces))}</span>${e.pieces}<span class="bk-masque"> pièces</span></span>
    </label>`).join('');
  const choixActuel = $('#bk-choix-actuel');
  function afficherChoix() {
    const e = ENTREES.find((x) => x.id === (boutique ?? ''));
    choixActuel.innerHTML = `${icone('repere', { taille: 20 })}<span>Vous entrez par <strong>${e.id ? e.nom : 'l\'entrée de la rue'}</strong></span>`;
  }
  $('#bk-liste-entrees').addEventListener('change', (ev) => {
    boutique = ev.target.value || null;
    afficherChoix();
  });
  afficherChoix();

  // --- Compte et avatar ---
  const compte = creerCompte({
    surChangement: (etat) => {
      afficherCompte();
      scene3D?.habiller(etat.avatar);
      window.dispatchEvent(new CustomEvent('boutik:avatar', { detail: { ...etat.avatar } }));
    },
  });

  function afficherCompte() {
    const { user, avatar } = compte.etat;
    const connecte = Boolean(user && !user.invite);
    $('#bk-compte-haut').innerHTML = connecte
      ? `<button type="button" class="bk-bouton" data-action="deconnexion">${icone('deconnexion')}Se déconnecter</button>`
      : `<button type="button" class="bk-bouton" data-action="connexion">${icone('utilisateur')}Se connecter</button>`;
    const posture = avatar.posture === 'fauteuil' ? 'fauteuil' : 'debout';
    $('#bk-carte-avatar').innerHTML = `
      <div class="bk-carte-avatar-dessin">${apercuAvatar(avatar, { serre: true })}</div>
      <div class="bk-carte-avatar-texte">
        <h2 class="bk-bloc-titre">${connecte ? `Bonjour ${echapper(user.prenom)}` : 'Votre avatar'}</h2>
        <p>${connecte ? decrireAvatar(avatar) : 'Il essaie les vêtements à votre place.'}</p>
        <div class="bk-bascule" role="group" aria-label="Posture de l'avatar">
          <button type="button" data-posture="debout" aria-pressed="${posture === 'debout'}">Debout</button>
          <button type="button" data-posture="fauteuil" aria-pressed="${posture === 'fauteuil'}">En fauteuil</button>
        </div>
        <button type="button" class="bk-lien" data-action="${connecte ? 'avatar' : 'creation'}">${icone('crayon', { taille: 20 })}${connecte ? 'Modifier mon avatar' : 'Créer mon avatar'}</button>
      </div>`;
  }
  afficherCompte();
  scene3D?.habiller(compte.etat.avatar);

  // --- Entrer ---
  let enCours = false;
  async function entrer({ simpleMode = false } = {}) {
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
      // 1. Tout le HUD s'efface : il ne reste que la planète, qui grossit.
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

  // On entre en cliquant sur la planète. Au survol (ou au focus clavier), elle grossit un peu et tourne plus vite.
  const planete = $('#entrer');
  planete.addEventListener('click', () => entrer());
  for (const [type, oui] of [['pointerenter', true], ['pointerleave', false], ['focus', true], ['blur', false]]) {
    planete.addEventListener(type, () => scene3D?.survoler(oui));
  }
  $('#bk-indice span:last-child').textContent = tactile ? 'Touchez la planète pour entrer' : 'Cliquez sur la planète pour entrer';
  $('#entrer-classique').addEventListener('click', () => entrer({ simpleMode: true }));

  accueil.addEventListener('click', (e) => {
    const posture = e.target.closest('[data-posture]')?.dataset.posture;
    if (posture) {
      compte.modifierAvatar({ posture });
      accueil.querySelector(`[data-posture="${posture}"]`)?.focus();
      return;
    }
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'connexion') compte.ouvrir('connexion', ({ entrer: go }) => { if (go) entrer(); });
    if (action === 'creation') compte.ouvrir('creation', ({ entrer: go }) => { if (go) entrer(); });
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

const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
