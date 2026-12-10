import * as THREE from 'three';
import { LOT } from './rue.js';

// Les affiches qu'un commerçant colle sur sa devanture depuis son Espace boutique (carte « Affiches de la devanture ») :
// une affiche A3 sur chaque vitre, en paysage ou en portrait, et une affiche A4 sur le présentoir (le chevalet) devant la porte.
//
// - Les formats sont ceux du papier (A3 : 42 × 29,7 cm ; A4 : 21 × 29,7 cm), montrés environ deux fois plus grands
//   que nature : dans la rue, on doit pouvoir les lire sans coller le nez à la vitre (`GROSSI`).
// - Les boutiques d'origine ont déjà leur chevalet, dans le modèle de la rue : l'affiche vient se poser dessus.
//   Une boutique installée dans un local à louer n'en a pas : il est fabriqué ici, quand elle a une affiche à y mettre.
// - Rue du style dessin seulement (comme les locaux à louer, voir src/locaux.js).
// Repère du lot : la devanture est du côté +z, sa face côté rue à z = LOT.facade ; vu de la rue, la gauche est en x < 0.

const DESSIN = new URLSearchParams(window.location.search).get('style') !== 'realiste';
const NUIT = '#181d30';
const BLANC = '#f3f3f1';
const F = LOT.facade;
const VITRE = F - 0.13;            // le verre des vitrines (blender/rue.py)
const GROSSI = 2.3;                // les affiches des vitres, par rapport au papier
const A3 = { paysage: [0.42 * GROSSI, 0.297 * GROSSI], portrait: [0.297 * GROSSI, 0.42 * GROSSI] };
const A4 = [0.42, 0.594];          // sur le chevalet : deux fois le papier, ce que son panneau peut porter
const X_VITRE = 2.175;             // le milieu du carreau le plus proche de la porte
const Y_VITRE = 1.72;              // à hauteur d'yeux, au-dessus des jardinières
const CHEVALET = { x: 2.6, z: F + 0.75, ecart: 0.21, pente: THREE.MathUtils.degToRad(13) }; // comme blender/rue.py

const aplat = (couleur) => new THREE.MeshStandardMaterial({ color: couleur, roughness: 1, metalness: 0 });
const papier = new THREE.MeshBasicMaterial({ color: BLANC, side: THREE.DoubleSide });

// Une feuille : un fond blanc qui dépasse un peu (la marge du papier, et le dos vu de l'intérieur), et l'image devant.
function feuille(source, largeur, hauteur, surPret) {
  const groupe = new THREE.Group();
  groupe.add(new THREE.Mesh(new THREE.PlaneGeometry(largeur + 0.04, hauteur + 0.04), papier));
  const texture = new THREE.TextureLoader().load(source, () => surPret?.());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const image = new THREE.Mesh(new THREE.PlaneGeometry(largeur, hauteur), new THREE.MeshBasicMaterial({ map: texture }));
  image.position.z = 0.004;
  groupe.add(image);
  return groupe;
}

/**
 * Pose les affiches de `boutique` sur son lot. `installee` : elle occupe un local à louer (pas de chevalet dans le modèle).
 * `libre(x, z)` dit si un point du lot est dégagé : le chevalet se met du côté où rien ne gêne.
 * Renvoie les volumes qui gênent la marche (le chevalet fabriqué ici).
 */
export function poserAffiches(kit, lot, boutique, { installee = false, libre = () => true, surPret } = {}) {
  const affiches = boutique.affiches;
  if (!DESSIN || !affiches) return [];
  const groupe = new THREE.Group();
  groupe.name = `affiches-${boutique.id}`;
  lot.add(groupe);

  // --- Sur les vitres : collées derrière le cadre, tournées vers la rue ---
  for (const [place, sens] of [['gauche', -1], ['droite', 1]]) {
    const affiche = affiches[place];
    if (!affiche?.image) continue;
    const [largeur, hauteur] = A3[affiche.sens === 'paysage' ? 'paysage' : 'portrait'];
    const pose = feuille(affiche.image, largeur, hauteur, surPret);
    pose.position.set(sens * X_VITRE, Y_VITRE, VITRE + 0.012);
    groupe.add(pose);
  }

  // --- Sur le présentoir devant la porte : la même affiche sur ses deux faces ---
  const obstacles = [];
  if (affiches.presentoir?.image) {
    const x = !installee || libre(CHEVALET.x, CHEVALET.z) ? CHEVALET.x : -CHEVALET.x;
    for (const cote of [1, -1]) { // 1 : la face tournée vers la rue ; -1 : celle tournée vers la boutique
      const panneau = new THREE.Group();
      panneau.position.set(x, 0, CHEVALET.z + cote * CHEVALET.ecart);
      panneau.rotation.x = -cote * CHEVALET.pente;
      if (installee) {
        const planche = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.95, 0.028), aplat(NUIT));
        planche.position.y = 0.475;
        panneau.add(planche);
      }
      const pose = feuille(affiches.presentoir.image, A4[0], A4[1], surPret);
      pose.position.set(0, 0.51, cote * 0.026);
      if (cote < 0) pose.rotation.y = Math.PI;
      panneau.add(pose);
      groupe.add(panneau);
    }
    if (installee) obstacles.push(kit.volume(lot, 0.64, 0.95, 0.6, x, 0.475, CHEVALET.z));
  }
  return obstacles;
}
