import * as THREE from 'three';
import { matiereDessin, eclairerPersonnages, creerTrait } from '../dessin.js';
import { chargerKit, meubler, quandUnePhotoArrive } from '../amenagement.js';
import { SALLE, emprise } from '../plan-boutique.js';

// L'aperçu en 3D de l'écran « Aménagement » : la boutique telle que les visiteurs la trouveront,
// avec les mêmes pièces et le même rendu dessin que dans la rue (src/amenagement.js, src/dessin.js).
// Deux vues : d'en haut (on tourne autour en faisant glisser) et depuis l'entrée.
// L'image n'est refaite que lorsque quelque chose change.

const FOND = '#efe5ff'; // violet clair de la charte
const QUART = Math.PI / 2;

/**
 * Crée l'aperçu dans `cadre`. Renvoie `montrer(amenagement, articles, nom)`, `bouger(meuble)` (pendant un glisser),
 * `choisir(meuble)` (le meuble sélectionné, entouré au sol), `vue(nom)` et `tourner(sens)`.
 * Lève une erreur si l'appareil ne peut pas afficher de 3D.
 */
export function creerApercuBoutique(cadre) {
  const toile = document.createElement('canvas');
  toile.className = 'pl-toile-3d';
  toile.setAttribute('role', 'img');
  toile.setAttribute('aria-label', 'Aperçu en 3D de votre boutique');
  const renderer = new THREE.WebGLRenderer({ canvas: toile, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(FOND);
  eclairerPersonnages(scene);
  const camera = new THREE.PerspectiveCamera(32, 4 / 3, 0.5, 80);
  const trait = creerTrait({ renderer, camera });

  // Le meuble choisi : une dalle violette posée au sol, sous lui. Elle n'écrit pas sa profondeur : le trait ne la cerne pas.
  const cadreChoix = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#b27ffe', transparent: true, opacity: 0.55, depthWrite: false }),
  );
  cadreChoix.renderOrder = 2;
  cadreChoix.visible = false;
  scene.add(cadreChoix);

  let interieur = null;
  let demande = 0;       // pour ne garder que la dernière boutique demandée
  let vue = 'haut';
  let angle = 0.5;       // autour de la boutique, 0 : depuis la rue
  let aDessiner = true;
  let largeur = 0, hauteur = 0;

  function cadrer() {
    const plafond = interieur?.getObjectByName('plafond');
    if (vue === 'entree') {
      camera.fov = 62;
      camera.position.set(0, 1.55, SALLE.profondeur / 2 + 0.9);
      camera.lookAt(0, 1.15, -1);
      if (plafond) plafond.visible = true;
    } else {
      camera.fov = 32;
      const distance = Math.max(18.5, 25.5 / camera.aspect);
      const hauteurVue = 0.86; // environ 50° au-dessus du sol
      camera.position.set(Math.sin(angle) * Math.cos(hauteurVue) * distance, Math.sin(hauteurVue) * distance, Math.cos(angle) * Math.cos(hauteurVue) * distance);
      camera.lookAt(0, 0.9, 0);
      if (plafond) plafond.visible = false;
    }
    camera.updateProjectionMatrix();
    aDessiner = true;
  }

  function dessiner() {
    if (!toile.isConnected) { // on a quitté l'écran : on s'arrête jusqu'au prochain aperçu
      renderer.setAnimationLoop(null);
      return;
    }
    const l = toile.clientWidth, h = toile.clientHeight;
    if (l === 0 || h === 0) return;
    if (l !== largeur || h !== hauteur) {
      largeur = l;
      hauteur = h;
      renderer.setSize(l, h, false);
      camera.aspect = l / h;
      trait.dimensionner(l, h);
      cadrer();
    }
    if (!aDessiner) return;
    scene.traverse((objet) => { if (objet.isMesh) objet.material = matiereDessin(objet.material); });
    trait.rendre(scene);
    aDessiner = false;
  }

  function jeter(racine) {
    scene.remove(racine);
    const enseigne = racine.getObjectByName('enseigne'); // le reste appartient au kit, partagé
    if (enseigne) {
      enseigne.material.map.dispose();
      enseigne.material.dispose();
      enseigne.geometry.dispose();
    }
  }

  // On tourne autour de la boutique en la faisant glisser du doigt ou de la souris.
  let prise = null;
  toile.addEventListener('pointerdown', (e) => {
    if (vue !== 'haut') return;
    prise = { x: e.clientX, angle };
    toile.setPointerCapture(e.pointerId);
  });
  toile.addEventListener('pointermove', (e) => {
    if (!prise) return;
    angle = prise.angle - (e.clientX - prise.x) * 0.01;
    cadrer();
  });
  const lacher = () => { prise = null; };
  toile.addEventListener('pointerup', lacher);
  toile.addEventListener('pointercancel', lacher);

  quandUnePhotoArrive(() => { aDessiner = true; });
  cadre.replaceChildren(toile);
  renderer.setAnimationLoop(dessiner);

  return {
    /** Montre cet aménagement. Promesse tenue quand il est à l'écran. */
    async montrer(amenagement, articles, nom) {
      const numero = ++demande;
      const kit = await chargerKit(amenagement.kit);
      if (numero !== demande) return;
      if (interieur) jeter(interieur);
      interieur = meubler(kit, amenagement, articles, { nom });
      scene.add(interieur);
      cadrer();
      if (!toile.isConnected) return;
      renderer.setAnimationLoop(dessiner);
      dessiner();
    },
    /** Pendant un glisser : le meuble suit, sans tout refaire. */
    bouger(meuble) {
      const groupe = interieur?.getObjectByName(meuble.id);
      if (!groupe) return;
      groupe.position.set(meuble.x, 0, meuble.z);
      groupe.rotation.y = meuble.tour * QUART;
      this.choisir(meuble);
    },
    choisir(meuble) {
      cadreChoix.visible = Boolean(meuble);
      if (meuble) {
        const [x0, z0, x1, z1] = emprise(meuble);
        cadreChoix.scale.set(x1 - x0 + 0.3, 1, z1 - z0 + 0.3);
        cadreChoix.position.set((x0 + x1) / 2, 0.025, (z0 + z1) / 2);
      }
      aDessiner = true;
    },
    vue(nom) {
      vue = nom === 'entree' ? 'entree' : 'haut';
      toile.style.cursor = vue === 'haut' ? 'grab' : '';
      cadrer();
    },
    get vueCourante() { return vue; },
    tourner(sens) {
      angle += sens * (Math.PI / 4);
      cadrer();
    },
  };
}
