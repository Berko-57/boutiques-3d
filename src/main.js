import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import { PRODUITS } from './produits.js';
import { construireMonde, RAYON } from './monde.js';
import { creerNavigation } from './navigation.js';
import { creerPersonnage } from './personnage.js';
import { creerControles } from './controles.js';
import { creerInterface } from './interface.js';

const canvas = document.querySelector('#scene');
const accueil = document.querySelector('#accueil');
let controles = null;
let aRedessiner = true;
const redessiner = () => { aRedessiner = true; };

let voirProduit = (id) => ui.ouvrirFiche(id);

const ui = creerInterface({
  surEntrer: () => controles?.activer(true),
  surMode: (mode) => {
    controles?.activer(mode === '3d' && accueil.dataset.ferme !== undefined);
    redessiner();
  },
  surVoirProduit: (id) => voirProduit(id),
  surFermetureFiche: () => controles?.quitterFocus(),
});

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  // Pas de 3D sur cet appareil : les boutiques restent visitables en vue classique.
  document.body.dataset.sans3d = '';
  accueil.dataset.ferme = '';
  accueil.inert = true;
  ui.changerMode('classique');
}

if (renderer) {
  const leger = window.matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // le décor est fixe : les ombres sont calculées une seule fois

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 140);
  const monde = construireMonde(scene, renderer, { leger });
  renderer.shadowMap.needsUpdate = true;

  const perso = creerPersonnage(monde.kit);
  scene.add(perso.groupe);
  const nav = creerNavigation({ zones: monde.zones, obstacles: monde.obstacles, rayon: RAYON });

  controles = creerControles({
    camera, canvas, scene, perso, nav, monde,
    surProduit: (id) => voirProduit(id),
    surChangement: redessiner,
    surPremierPas: () => ui.masquerAide(),
  });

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
    redessiner();
  }
  window.addEventListener('resize', dimensionner);
  dimensionner();

  // Dans quelle boutique se trouve le personnage ?
  let lieuCourant = null;
  function reperer() {
    const { x, z } = controles.position;
    const lieu = monde.lieux.find((l) => x >= l.zone.minX && x <= l.zone.maxX && z >= l.zone.minZ && z <= l.zone.maxZ) ?? null;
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
    const enMouvement = controles.actualiser(dt);
    if (!enMouvement && !aRedessiner) return;
    aRedessiner = false;
    reperer();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    placerReperes();
  });

  // Accès pour les tests automatisés.
  window.__boutique = { camera, monde, renderer, controles, nav, voirProduit: (id) => voirProduit(id) };
}
