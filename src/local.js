import * as THREE from 'three';
import { LOT } from './rue.js';

// Ce qu'une boutique ouverte depuis l'Espace boutique ajoute à son local, côté rue, quand elle s'y installe :
// son nom sur le bandeau, une enseigne ronde à sa couleur, le portique blanc qui dit « on peut entrer »
// et les deux battants de la porte, ouverts vers l'intérieur.
//
// Les mêmes formes et les mêmes mesures que celles des boutiques d'origine (blender/rue.py, style dessin).
// La rue retire de son côté la porte fermée, la pièce vide et « Votre boutique ici » (src/rue.js).
// Repère du lot : la devanture est du côté +z, sa face côté rue à z = LOT.facade.

const NUIT = '#181d30';
const BLANC = '#f3f3f1';
const F = LOT.facade;          // la face de la devanture, côté rue
const DEDANS = F - 0.25;       // sa face côté boutique

const aplat = (couleur) => new THREE.MeshStandardMaterial({ color: couleur, roughness: 1, metalness: 0 });
const boite = (parent, matiere, l, h, p, x, y, z) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), matiere);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};

// Une image dessinée dans une toile, redessinée quand la police Lexend est arrivée.
function image(largeur, hauteur, dessiner, surPret) {
  const toile = document.createElement('canvas');
  toile.width = largeur;
  toile.height = hauteur;
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const tracer = () => {
    const crayon = toile.getContext('2d');
    crayon.clearRect(0, 0, largeur, hauteur);
    dessiner(crayon);
    texture.needsUpdate = true;
    surPret?.();
  };
  tracer();
  document.fonts?.load('700 100px Lexend').then(tracer, () => {});
  return { texture, tracer };
}

const clair = (couleur) => new THREE.Color(couleur).getHSL({}).l > 0.6;

/** Habille le local `lot` aux couleurs de `boutique`. Renvoie les volumes qui gênent la marche (les montants du portique). */
export function habillerLocal(kit, lot, boutique, { surPret } = {}) {
  const groupe = new THREE.Group();
  groupe.name = `local-${boutique.id}`;
  lot.add(groupe);
  const nuit = aplat(NUIT);
  const couleur = boutique.plaque ?? NUIT;

  // --- Le nom, en grand sur le bandeau ---
  const nom = image(2304, 176, (crayon) => {
    crayon.font = '700 118px Lexend, system-ui, -apple-system, "Segoe UI", sans-serif';
    crayon.textAlign = 'center';
    crayon.textBaseline = 'middle';
    crayon.fillStyle = NUIT;
    crayon.fillText(boutique.nom, 1152, 92, 2200);
  }, surPret);
  const bandeau = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.6875), new THREE.MeshBasicMaterial({ map: nom.texture, transparent: true, depthWrite: false }));
  bandeau.position.set(0, 3.2, F + 0.055);
  groupe.add(bandeau);

  // --- Le portique : deux montants et une voûte en demi-cercle, l'arche de la charte ---
  const r = 0.75, large = 0.28, haut = 2.86, saillie = 0.32;
  const naissance = 2.5 - r; // le sommet de la voûte arrive en haut de la porte
  const contour = new THREE.Shape();
  contour.moveTo(-r - large, 0);
  contour.lineTo(-r, 0);
  contour.lineTo(-r, naissance);
  contour.absarc(0, naissance, r, Math.PI, 0, true);
  contour.lineTo(r, 0);
  contour.lineTo(r + large, 0);
  contour.lineTo(r + large, haut);
  contour.lineTo(-r - large, haut);
  contour.closePath();
  const portique = new THREE.Mesh(new THREE.ExtrudeGeometry(contour, { depth: saillie, bevelEnabled: false, curveSegments: 12 }), aplat(BLANC));
  portique.position.z = F;
  groupe.add(portique);

  // --- L'enseigne ronde, en drapeau : le « point » de la charte, à la couleur de la boutique ---
  const xe = -(LOT.largeur / 2 - 0.475), ye = 3.22, ze = F + 0.62;
  boite(groupe, nuit, 0.03, 0.04, 0.3, xe, ye, F + 0.15);
  const disque = (rayon, epaisseur, matiere) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, epaisseur, 28), matiere);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.set(xe, ye, ze);
    groupe.add(mesh);
  };
  disque(0.37, 0.024, nuit);
  disque(0.33, 0.044, aplat(couleur));
  // Dessus : le logo de la boutique, ou ses initiales.
  const logo = boutique.logo ? new Image() : null;
  const marque = image(256, 256, (crayon) => {
    if (logo?.complete && logo.naturalWidth) {
      const echelle = Math.min(150 / logo.naturalWidth, 150 / logo.naturalHeight);
      const l = logo.naturalWidth * echelle, h = logo.naturalHeight * echelle;
      crayon.drawImage(logo, 128 - l / 2, 128 - h / 2, l, h);
      return;
    }
    if (logo) return; // le logo arrive
    crayon.font = '700 104px Lexend, system-ui, -apple-system, "Segoe UI", sans-serif';
    crayon.textAlign = 'center';
    crayon.textBaseline = 'middle';
    crayon.fillStyle = clair(couleur) ? NUIT : BLANC;
    crayon.fillText(boutique.initiales ?? boutique.nom.slice(0, 2).toUpperCase(), 128, 136, 200);
  }, surPret);
  if (logo) {
    logo.onload = marque.tracer;
    logo.src = boutique.logo.startsWith('data:') ? boutique.logo : import.meta.env.BASE_URL + boutique.logo;
  }
  const face = new THREE.MeshBasicMaterial({ map: marque.texture, transparent: true, depthWrite: false });
  for (const sens of [-1, 1]) {
    const rond = new THREE.Mesh(new THREE.CircleGeometry(0.31, 28), face);
    rond.rotation.y = sens * Math.PI / 2;
    rond.position.set(xe + sens * 0.024, ye, ze);
    groupe.add(rond);
  }

  // --- La porte : deux battants vitrés, ouverts vers l'intérieur ---
  const verre = new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  for (const sens of [-1, 1]) {
    const x = sens * 0.73, zMilieu = DEDANS - 0.36;
    boite(groupe, nuit, 0.04, 2.44, 0.07, x, 1.24, DEDANS - 0.035);
    boite(groupe, nuit, 0.04, 2.44, 0.07, x, 1.24, DEDANS - 0.685);
    boite(groupe, nuit, 0.04, 0.22, 0.58, x, 0.13, zMilieu);
    boite(groupe, nuit, 0.04, 0.08, 0.58, x, 2.42, zMilieu);
    const vitre = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 2.14), verre);
    vitre.rotation.y = Math.PI / 2;
    vitre.position.set(x, 1.31, zMilieu);
    vitre.renderOrder = 1;
    groupe.add(vitre);
  }

  // Les montants du portique : on ne passe pas au travers.
  const obstacles = [-1, 1].map((sens) => kit.volume(lot, large, haut, saillie, sens * (r + large / 2), haut / 2, F + saillie / 2));
  return { groupe, obstacles };
}
