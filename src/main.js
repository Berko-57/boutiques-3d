import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import { PRODUITS } from './produits.js';
import { construireMonde, RAYON } from './monde.js';
import { creerNavigation } from './navigation.js';
import { creerPersonnage } from './personnage.js';
import { creerRealisme } from './realisme.js';
import { creerControles } from './controles.js';
import { creerInterface } from './interface.js';
import { TEINTES, TENUES } from './boutik/avatar.js';
import { creerVitrine } from './vitrine.js';

const canvas = document.querySelector('#scene');
let controles = null;
let aRedessiner = true;
const redessiner = () => { aRedessiner = true; };

// Branchés plus bas, quand la 3D est prête : l'avatar de la page d'arrivée, la caméra qui descend dans la rue, le monde.
let habillerAvatar = () => {};
let vitrine = null;
let mondeCharge = null;

let voirProduit = (id) => ui.ouvrirFiche(id);

const ui = creerInterface({
  surEntrer: ({ avatar, boutique } = {}) => {
    habillerAvatar(avatar);
    const prendreLaMain = () => {
      controles?.activer(true);
      const lieu = boutique && mondeCharge?.lieux.find((l) => l.id === boutique);
      if (lieu) controles.allerVers(lieu.seuil.x, lieu.seuil.z); // l'avatar marche jusqu'à la boutique choisie
      redessiner();
    };
    // La caméra arrive du ciel (la planète de la page d'arrivée) et vient se poser derrière l'avatar.
    if (vitrine?.actif) vitrine.descendre({ duree: 3.2, depuisLeCiel: true }).then(prendreLaMain);
    else prendreLaMain();
  },
  surMode: (mode) => {
    if (mode === '3d' && ui.accueil.ferme) vitrine?.arreter();
    controles?.activer(mode === '3d' && ui.accueil.ferme);
    redessiner();
  },
  // Depuis le catalogue : « Visiter la boutique en 3D ». L'avatar marche jusqu'à sa porte.
  surVisiterBoutique: (id) => {
    const lieu = mondeCharge?.lieux.find((l) => l.id === id);
    if (lieu) controles?.allerVers(lieu.seuil.x, lieu.seuil.z);
    redessiner();
  },
  // Menu ou fenêtre de compte ouverts : le personnage ne répond plus au clavier ni à la souris.
  surPause: (enPause) => {
    controles?.activer(!enPause && ui.mode === '3d' && ui.accueil.ferme);
    redessiner();
  },
  surVoirProduit: (id) => voirProduit(id),
  surFermetureFiche: () => controles?.quitterFocus(),
});

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  // Pas de 3D sur cet appareil : la page d'arrivée reste là (sans la planète), et elle ouvre le catalogue.
  document.body.dataset.sans3d = '';
}

if (renderer) {
  const leger = window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 140);
  const monde = construireMonde(scene, renderer, { leger, surChangement: redessiner });
  mondeCharge = monde;

  let realisme = null;
  const perso = creerPersonnage(monde.kit, { surPret: redessiner });
  scene.add(perso.groupe);
  habillerAvatar = (avatar) => {
    if (!avatar) return;
    const tenue = TENUES[avatar.tenue] ?? TENUES.orange;
    const imc = avatar.poids / (avatar.taille / 100) ** 2;
    perso.habiller({
      couleurs: { peau: (TEINTES[avatar.teinte] ?? TEINTES[2]).couleur, haut: tenue.haut, bas: tenue.bas, chaussures: tenue.chaussures },
      taille: avatar.taille,
      corpulence: Math.min(1.35, Math.max(0.85, 1 + (imc - 22) * 0.025)),
    });
    redessiner();
  };
  const nav = creerNavigation({ zones: monde.zones, obstacles: monde.obstacles, rayon: RAYON });

  controles = creerControles({
    camera, canvas, scene, perso, nav, monde,
    surProduit: (id) => voirProduit(id),
    surChangement: redessiner,
    surPremierPas: () => ui.masquerAide(),
  });
  vitrine = creerVitrine({ camera, controles });
  habillerAvatar(ui.accueil.compte?.avatar);
  window.addEventListener('boutik:avatar', (e) => habillerAvatar(e.detail));

  voirProduit = (id) => {
    if (ui.mode !== '3d') {
      ui.ouvrirFiche(id);
      return;
    }
    // La fiche s'ouvre en bas sur téléphone, à droite sur grand écran : on décale le regard pour garder l'article visible.
    const etroit = window.innerWidth < 760;
    const champVertical = THREE.MathUtils.degToRad(camera.fov);
    const champHorizontal = 2 * Math.atan(Math.tan(champVertical / 2) * camera.aspect);
    const decalage = etroit ? { lacet: 0, elevation: -0.27 * champVertical } : { lacet: -0.13 * champHorizontal, elevation: 0 };
    controles.allerVoir(monde.ancres[id], () => ui.ouvrirFiche(id), decalage);
  };

  function dimensionner() {
    const largeur = window.innerWidth, hauteur = window.innerHeight;
    const aspect = largeur / hauteur;
    // En portrait, on élargit le champ de vision pour garder une vue d'ensemble.
    camera.fov = aspect >= 1 ? 62 : THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / aspect)), 62, 84);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(largeur, hauteur);
    realisme?.dimensionner(largeur, hauteur);
    redessiner();
  }
  window.addEventListener('resize', dimensionner);

  // Le mode réaliste (matières, reflets, vent, halo) et la case « Mode léger » qui le coupe.
  // Sur téléphone, le mode léger est coché d'avance ; le choix est gardé d'une visite à l'autre.
  const caseLeger = document.getElementById('mode-leger');
  realisme = creerRealisme({
    renderer, scene, camera, kit: monde.kit, cache: [perso.groupe], surChangement: dimensionner,
    // Si l'affichage saccade plusieurs secondes de suite, le site passe de lui-même en mode léger.
    surSaccade: () => {
      caseLeger.checked = true;
      localStorage.setItem('boutik-mode-leger', 'oui');
      realisme.activer(false);
      ui.annoncer('Mode léger activé pour plus de fluidité');
    },
  });
  const choix = localStorage.getItem('boutik-mode-leger');
  caseLeger.checked = choix ? choix === 'oui' : leger;
  caseLeger.addEventListener('change', () => {
    localStorage.setItem('boutik-mode-leger', caseLeger.checked ? 'oui' : 'non');
    realisme.activer(!caseLeger.checked);
  });
  realisme.activer(!caseLeger.checked);
  dimensionner();

  // Dans quelle boutique se trouve le personnage ?
  let lieuCourant = null;
  function reperer() {
    const { x, z } = controles.position;
    const lieu = monde.lieux.find((l) => x >= l.zone.minX && x <= l.zone.maxX && z >= l.zone.minZ && z <= l.zone.maxZ) ?? null;
    monde.surPosition(x, z, lieu?.id ?? null);
    if (lieu === lieuCourant) return;
    lieuCourant = lieu;
    if (lieu) ui.annoncer(lieu.nom);
  }

  // Les repères ne s'affichent que pour les articles de la boutique où l'on se trouve.
  const point = new THREE.Vector3();
  function placerReperes() {
    const largeur = window.innerWidth, hauteur = window.innerHeight;
    for (const produit of PRODUITS) {
      const ancre = monde.ancres[produit.id];
      if (!lieuCourant || ancre.boutique !== lieuCourant.id) {
        ui.placerRepere(produit.id, 0, 0, false, false);
        continue;
      }
      point.copy(ancre.position).applyMatrix4(camera.matrixWorldInverse);
      const devant = point.z < -0.4;
      const distance = point.length();
      point.copy(ancre.position).project(camera);
      const visible = devant && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05;
      ui.placerRepere(produit.id, ((point.x + 1) / 2) * largeur, ((1 - point.y) / 2) * hauteur, visible, distance < 6.5);
    }
  }

  const timer = new THREE.Timer();
  timer.connect(document);
  renderer.setAnimationLoop(() => {
    timer.update();
    if (ui.mode !== '3d') return;
    const dt = Math.min(timer.getDelta(), 0.05);
    if (vitrine.actif) {
      vitrine.actualiser(dt);
      // Tant que la page d'arrivée est là, c'est la planète qui se dessine : la rue attend.
      if (document.body.dataset.titre !== undefined) return;
      camera.updateMatrixWorld();
      realisme.rendre(timer.getElapsed(), controles.position);
      return;
    }
    const enMouvement = controles.actualiser(dt);
    // En mode réaliste, le vent ne s'arrête pas : une image à chaque passage. Sinon, seulement quand quelque chose change.
    if (!enMouvement && !aRedessiner && !realisme.anime) return;
    aRedessiner = false;
    reperer();
    camera.updateMatrixWorld();
    realisme.rendre(timer.getElapsed(), controles.position);
    placerReperes();
  });

  // Accès pour les tests automatisés.
  window.__boutique = { scene, camera, monde, renderer, controles, nav, realisme, voirProduit: (id) => voirProduit(id) };
}
