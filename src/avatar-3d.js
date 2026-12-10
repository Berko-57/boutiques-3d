import * as THREE from 'three';
import { DESSIN, matiereDessin, eclairerPersonnages, creerTrait } from './dessin.js';
import { creerPersonnageDessin } from './personnage-dessin.js';
import { TEINTES, TENUES, decrireAvatar } from './boutik/avatar.js';

// L'avatar en 3D : ce que les réglages du compte (src/boutik/compte.js) donnent sur le personnage.
//
// `reglagesPersonnage(avatar)` traduit l'avatar pour `habiller()` : c'est la seule traduction, elle sert au personnage
// de la rue (src/main.js) et à l'aperçu de la fenêtre « Votre avatar ». L'aperçu montre donc exactement le personnage
// qu'on retrouve dans la rue : même modèle, mêmes couleurs, même taille, même posture, même rendu dessin.
//
// L'aperçu : la fenêtre du compte annonce où elle veut un aperçu par l'évènement `boutik:apercu-avatar`
// ({ cadre, avatar }). La page d'arrivée fait de même, avec deux options : `balance` (la personne se tourne doucement
// d'un côté puis de l'autre) et `haut` (la couleur du vêtement qu'elle essaie, à la place de celle de sa tenue). Elle y a déjà mis un dessin schématique ; on le remplace par le personnage quand la 3D est
// possible. Sans 3D (ou en style réaliste), le dessin schématique reste.

// La personne qui représente le visiteur, selon la morphologie choisie (voir TENUES dans src/personnage-dessin.js).
export const PERSONNES = { feminine: 'femme-08', masculine: 'homme-16', neutre: 'homme-09' };
const FOND = '#efe5ff';   // violet clair de la charte
const SOL = '#e0d0ff';
const borne = (x, min, max) => Math.min(max, Math.max(min, x));

/** Les réglages du personnage 3D pour cet avatar. */
export function reglagesPersonnage(avatar) {
  const imc = avatar.poids / (avatar.taille / 100) ** 2;
  const tenue = TENUES[avatar.tenue] ?? TENUES.orange;
  const age = Number(avatar.age) || 35;
  return {
    personne: PERSONNES[avatar.morphologie] ?? PERSONNES.neutre,
    taille: avatar.taille,
    corpulence: borne(1 + (imc - 22) * 0.025, 0.85, 1.35),
    posture: avatar.posture,
    couleurs: {
      peau: (TEINTES[avatar.teinte] ?? TEINTES[2]).couleur,
      haut: tenue.haut,
      bas: tenue.bas,
      chaussures: tenue.chaussures,
      cheveux: age >= 68 ? '#e4e5e9' : age >= 52 ? '#a3a7b3' : null, // null : la couleur du modèle
    },
  };
}

/** Branche l'aperçu 3D sur la fenêtre du compte. À appeler une fois. */
export function brancherApercuAvatar() {
  if (!DESSIN) return;
  let atelier = null;   // la petite scène, créée au premier aperçu demandé
  let impossible = false;

  function ouvrirAtelier() {
    const toile = document.createElement('canvas');
    toile.className = 'apercu-3d';
    toile.setAttribute('role', 'img');
    const renderer = new THREE.WebGLRenderer({ canvas: toile, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(FOND);
    eclairerPersonnages(scene);
    // Le sol : un rond plus soutenu. Il n'écrit pas sa profondeur, pour que le trait ne le cerne pas.
    const sol = new THREE.Mesh(new THREE.CircleGeometry(0.78, 64), new THREE.MeshBasicMaterial({ color: SOL, depthWrite: false }));
    sol.rotation.x = -Math.PI / 2;
    scene.add(sol);

    // Vue de face, à hauteur de poitrine : on voit la personne en entier, de 1,30 m à 2,10 m.
    const camera = new THREE.PerspectiveCamera(24, 3 / 4, 1, 30);
    camera.position.set(0, 1.25, 6.1);
    camera.lookAt(0, 0.94, 0); // un peu de marge sous les pieds : le fauteuil avance vers nous

    let aDessiner = true;
    const perso = creerPersonnageDessin(null, { ombrePortee: false, surPret: () => { aDessiner = true; } });
    perso.groupe.rotation.y = 0.4; // de trois quarts
    scene.add(perso.groupe);
    const trait = creerTrait({ renderer, camera });

    const calme = window.matchMedia('(prefers-reduced-motion: reduce)');
    const horloge = new THREE.Timer();
    horloge.connect(document);
    let largeur = 0, hauteur = 0;
    let enMarche = false;
    let balance = false; // la personne se tourne doucement d'un côté puis de l'autre (page d'arrivée)
    let tour = null; // un tour complet sur elle-même, pour montrer le vêtement qu'on vient de choisir : { t, depart }
    const DUREE_TOUR = 1.1;

    function dessiner(temps) {
      if (!toile.isConnected) { // la fenêtre est fermée, ou l'étape a changé : on s'arrête jusqu'au prochain aperçu
        renderer.setAnimationLoop(null);
        enMarche = false;
        return;
      }
      horloge.update(temps);
      const dt = calme.matches ? 0 : Math.min(horloge.getDelta(), 0.1);
      const l = toile.clientWidth, h = toile.clientHeight;
      if (l === 0 || h === 0) return;
      if (l !== largeur || h !== hauteur) {
        largeur = l;
        hauteur = h;
        renderer.setSize(l, h, false);
        camera.aspect = l / h;
        camera.updateProjectionMatrix();
        trait.dimensionner(l, h);
        aDessiner = true;
      }
      if (calme.matches && !aDessiner) return; // sans animation : une image suffit, refaite à chaque changement
      if (balance && !prise && dt > 0) perso.groupe.rotation.y = 0.3 + Math.sin(horloge.getElapsed() * 0.55) * 0.5;
      if (tour && dt > 0) {
        // Le tour part vite et se pose doucement ; il s'ajoute au balancement, et finit là où il a commencé.
        tour.t = Math.min(1, tour.t + dt / DUREE_TOUR);
        const avance = (1 - (1 - tour.t) ** 3) * Math.PI * 2;
        perso.groupe.rotation.y = (balance ? perso.groupe.rotation.y : tour.depart) + avance;
        if (tour.t >= 1) {
          if (!balance) perso.groupe.rotation.y = tour.depart;
          tour = null;
        }
      }
      perso.actualiser(dt);
      scene.traverse((objet) => { if (objet.isMesh) objet.material = matiereDessin(objet.material); });
      trait.rendre(scene);
      aDessiner = false;
    }

    // On fait tourner la personne en la faisant glisser du doigt ou de la souris.
    let prise = null;
    toile.addEventListener('pointerdown', (e) => {
      prise = { x: e.clientX, angle: perso.groupe.rotation.y };
      balance = false; // la personne a pris la main : on ne la lui reprend pas
      tour = null;
      toile.setPointerCapture(e.pointerId);
    });
    toile.addEventListener('pointermove', (e) => {
      if (!prise) return;
      perso.groupe.rotation.y = prise.angle + (e.clientX - prise.x) * 0.012;
      aDessiner = true;
    });
    const lacher = () => { prise = null; };
    toile.addEventListener('pointerup', lacher);
    toile.addEventListener('pointercancel', lacher);

    return {
      montrer(cadre, avatar, { balance: seBalance = false, haut = null, tour: unTour = false } = {}) {
        const reglages = reglagesPersonnage(avatar);
        if (haut) reglages.couleurs.haut = haut;
        perso.habiller(reglages);
        if (toile.parentElement !== cadre) {
          balance = seBalance;
          if (!seBalance) perso.groupe.rotation.y = 0.4; // de trois quarts, comme à l'ouverture
        }
        if (unTour && !prise && !calme.matches) tour = { t: 0, depart: tour?.depart ?? perso.groupe.rotation.y };
        toile.setAttribute('aria-label', decrireAvatar(avatar));
        aDessiner = true;
        if (toile.parentElement !== cadre) {
          cadre.replaceChildren(toile);
          cadre.dataset.vivant = '1';
        }
        if (!enMarche) {
          enMarche = true;
          renderer.setAnimationLoop(dessiner);
        }
        dessiner(performance.now()); // tout de suite : pas d'image vide entre deux réglages
      },
    };
  }

  window.addEventListener('boutik:apercu-avatar', (e) => {
    const { cadre, avatar, balance, haut, tour } = e.detail ?? {};
    if (impossible || !cadre || !avatar || 'sans3d' in document.body.dataset) return;
    try {
      atelier ??= ouvrirAtelier();
      atelier.montrer(cadre, avatar, { balance, haut, tour });
    } catch (erreur) {
      // Pas de seconde image 3D sur cet appareil : le dessin schématique reste en place.
      impossible = true;
      console.warn("L'aperçu 3D de l'avatar n'est pas disponible.", erreur);
    }
  });
}
