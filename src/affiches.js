import * as THREE from 'three';
import { LOT } from './rue.js';
import { FORMAT_PRESENTOIR, cadrage, formatVitre } from './affiches-formats.js';

// Les affiches qu'un commerçant colle sur sa devanture depuis son Espace boutique (carte « Affiches de la devanture ») :
// une affiche par vitre, au format qu'il choisit (A3 portrait ou paysage, un carreau entier, toute la vitre), et une
// affiche A4 sur le présentoir (le chevalet) devant la porte. Formats et mesures : src/affiches-formats.js.
//
// - Sur une vitre, l'affiche est posée contre le verre, en retrait du cadre : le cadre et le montant de la vitrine
//   passent devant elle. Une affiche qui couvre le verre déborde un peu sous le cadre, pour ne laisser aucun jour.
// - Les boutiques d'origine ont déjà leur chevalet, dans le modèle de la rue : l'affiche vient se poser dessus.
//   Une boutique installée dans un local à louer n'en a pas : il est fabriqué ici, quand elle a une affiche à y mettre.
// - Rue du style dessin seulement (comme les locaux à louer, voir src/locaux.js).
// Repère du lot : la devanture est du côté +z, sa face côté rue à z = LOT.facade ; vu de la rue, la gauche est en x < 0.

const DESSIN = new URLSearchParams(window.location.search).get('style') !== 'realiste';
const NUIT = '#181d30';
const BLANC = '#f3f3f1';
const F = LOT.facade;
const VITRE = F - 0.13;            // le verre des vitrines (blender/rue.py)
const SOUS_LE_CADRE = 0.035;       // ce dont une affiche pleine vitre déborde sous le cadre
const CHEVALET = { x: 2.6, z: F + 0.75, ecart: 0.21, pente: THREE.MathUtils.degToRad(13) }; // comme blender/rue.py

const aplat = (couleur) => new THREE.MeshStandardMaterial({ color: couleur, roughness: 1, metalness: 0 });
const papier = new THREE.MeshBasicMaterial({ color: BLANC, side: THREE.DoubleSide });

// Une feuille : un fond blanc (la marge du papier, et le dos vu de l'intérieur) et l'image devant, entière ou rognée
// pour remplir la feuille. `marge` : ce dont le papier dépasse autour de l'image.
function feuille(affiche, largeur, hauteur, { marge = 0.02 } = {}, surPret) {
  const groupe = new THREE.Group();
  groupe.add(new THREE.Mesh(new THREE.PlaneGeometry(largeur + 2 * marge, hauteur + 2 * marge), papier));
  const image = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  image.position.z = 0.004;
  image.visible = false; // jusqu'à ce que l'image soit lue : on connaît alors ses proportions
  groupe.add(image);
  new THREE.TextureLoader().load(affiche.image, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const { occupe, vu } = cadrage(texture.image.width, texture.image.height, largeur, hauteur, affiche.remplir);
    texture.repeat.set(vu[0], vu[1]);
    texture.offset.set((1 - vu[0]) / 2, (1 - vu[1]) / 2);
    image.material.map = texture;
    image.material.needsUpdate = true;
    image.scale.set(largeur * occupe[0], hauteur * occupe[1], 1);
    image.visible = true;
    surPret?.();
  });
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

  // --- Sur les vitres ---
  for (const [place, sens] of [['gauche', -1], ['droite', 1]]) {
    const affiche = affiches[place];
    if (!affiche?.image) continue;
    const format = formatVitre(affiche.format);
    const plus = format.plein ? 2 * SOUS_LE_CADRE : 0;
    const pose = feuille(affiche, format.largeur + plus, format.hauteur + plus, { marge: format.plein ? 0 : 0.02 }, surPret);
    pose.position.set(sens * format.x, format.y, VITRE + 0.012);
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
      const pose = feuille(affiches.presentoir, FORMAT_PRESENTOIR.largeur, FORMAT_PRESENTOIR.hauteur, {}, surPret);
      pose.position.set(0, 0.51, cote * 0.026);
      if (cote < 0) pose.rotation.y = Math.PI;
      panneau.add(pose);
      groupe.add(panneau);
    }
    if (installee) obstacles.push(kit.volume(lot, 0.64, 0.95, 0.6, x, 0.475, CHEVALET.z));
  }
  return obstacles;
}
