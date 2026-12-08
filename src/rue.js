import * as THREE from 'three';
import { geoBoite } from './kit.js';
import { ombrer } from './formes.js';
import { PIECE } from './boutique.js';

// Un « lot » est une parcelle de la rue : une boutique au rez-de-chaussée, deux étages au-dessus.
// Repère local d'un lot : l'intérieur est centré sur l'origine, la rue est du côté +z.
export const LOT = {
  largeur: 10.6,
  facade: PIECE.profondeur / 2 + 0.25, // z de la face côté rue
  hauteurBoutique: 3.7,
  hauteurTotale: 10.3,
  demiPorte: 0.75,
};

const PIERRE = ['#ebe2d0', '#e6cfa9', '#e8d3c5', '#d5dbdc', '#f0ebe0', '#e2d6bd'];
const VOLETS = ['#6f8b85', '#7b8fa6', '#8c4a42', '#5f7355', '#9a8f7c', '#4f6078'];
const VERRE_ETAGE = '#8496a3';

// Devanture : des piliers, des vitrines, une porte au centre et un bandeau qui porte le nom.
// `ouverte` : on peut entrer. Sinon la porte est vitrée et fermée.
// `enseigne` : pour écrire le nom autrement (texte, police, espacement). `logo` : image affichée sur l'enseigne en drapeau.
export function construireFacade(kit, groupe, { nom, couleur, couleurTexte = '#f7f3ec', ouverte, enseigne: reglages = {}, logo, surPret }) {
  const { matiere, poser, volume } = kit;
  const z = PIECE.profondeur / 2 + 0.125; // milieu de l'épaisseur de la devanture
  const demi = LOT.largeur / 2;
  const sansOmbre = { projette: false };

  const pleins = [
    // piliers
    geoBoite(0.95, 2.7, 0.25, -demi + 0.475, 1.35, z),
    geoBoite(0.95, 2.7, 0.25, demi - 0.475, 1.35, z),
    geoBoite(0.7, 2.7, 0.25, -1.1, 1.35, z),
    geoBoite(0.7, 2.7, 0.25, 1.1, 1.35, z),
    // soubassements des vitrines
    geoBoite(2.9, 0.55, 0.25, -2.9, 0.275, z),
    geoBoite(2.9, 0.55, 0.25, 2.9, 0.275, z),
    // imposte au-dessus de la porte, puis le bandeau
    geoBoite(1.5, 0.2, 0.25, 0, 2.6, z),
    geoBoite(LOT.largeur, 1.0, 0.34, 0, 3.2, z + 0.02),
    // petits bois des vitrines
    ...[-3.87, -1.93, 1.93, 3.87].map((x) => geoBoite(0.045, 2.15, 0.06, x, 1.625, z)),
  ];
  poser(groupe, kit.fusionner(pleins), matiere(couleur, { roughness: 0.6 }), 0, 0, 0, sansOmbre);
  // moulure claire sous le bandeau
  poser(groupe, geoBoite(LOT.largeur, 0.05, 0.38, 0, 2.725, z + 0.02), matiere(ombrer(couleur, 0.25), { roughness: 0.6 }), 0, 0, 0, sansOmbre);
  // seuil
  poser(groupe, geoBoite(1.5, 0.02, 0.3, 0, 0.01, z), matiere('#c9c2b4'), 0, 0, 0, sansOmbre);

  const verre = new THREE.MeshStandardMaterial({
    color: '#dcebf0', transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  const vitres = [
    new THREE.PlaneGeometry(2.9, 2.15).translate(-2.9, 1.625, z),
    new THREE.PlaneGeometry(2.9, 2.15).translate(2.9, 1.625, z),
  ];
  if (!ouverte) vitres.push(new THREE.PlaneGeometry(1.5, 2.5).translate(0, 1.25, z));
  const vitrage = poser(groupe, kit.fusionner(vitres), verre, 0, 0, 0, { projette: false, recoit: false });
  vitrage.renderOrder = 2;

  if (!ouverte) {
    // cadre et poignée de la porte fermée
    const cadre = [
      geoBoite(0.06, 2.5, 0.07, -0.72, 1.25, z), geoBoite(0.06, 2.5, 0.07, 0.72, 1.25, z),
      geoBoite(1.5, 0.06, 0.07, 0, 2.47, z), geoBoite(1.5, 0.12, 0.07, 0, 0.06, z),
      geoBoite(0.03, 0.3, 0.05, 0.6, 1.1, z + 0.06),
    ];
    poser(groupe, kit.fusionner(cadre), matiere(ombrer(couleur, -0.35), { roughness: 0.5 }), 0, 0, 0, sansOmbre);
  }

  const { texte: texteEnseigne = nom, ...styleEnseigne } = reglages;
  const enseigne = kit.texte(texteEnseigne, { largeur: 7.4, hauteur: 0.72, couleur: couleurTexte, police: 'serif', taille: 0.62, ...styleEnseigne });
  enseigne.position.set(0, 3.21, z + 0.195);
  groupe.add(enseigne);

  // Enseigne en drapeau : elle se lit en marchant dans la rue, là où le bandeau est vu de biais.
  if (ouverte) {
    const drapeau = new THREE.Group();
    drapeau.position.set(-1.1, 3.2, z + 0.85);
    groupe.add(drapeau);
    poser(drapeau, new THREE.BoxGeometry(0.05, 0.56, 1.12), matiere(couleur, { roughness: 0.6 }), 0, 0, 0, sansOmbre);
    poser(drapeau, new THREE.BoxGeometry(0.03, 0.03, 1.3), kit.metal, 0, 0.33, -0.09, sansOmbre);
    let imageLogo = null;
    if (logo) {
      const texture = new THREE.TextureLoader().load(import.meta.env.BASE_URL + logo, surPret);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = kit.anisotropie;
      imageLogo = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
    }
    for (const sens of [1, -1]) {
      const face = imageLogo
        ? new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.43), imageLogo)
        : kit.texte(texteEnseigne, { largeur: 1.04, hauteur: 0.32, couleur: couleurTexte, police: 'serif', taille: 0.44, ...styleEnseigne, espacement: 0 });
      face.position.x = sens * 0.027;
      face.rotation.y = (sens * Math.PI) / 2;
      drapeau.add(face);
    }
  }

  // Ce qui arrête la caméra : la devanture, sauf le passage de la porte quand elle est ouverte.
  const hauteur = LOT.hauteurBoutique;
  if (!ouverte) return [volume(groupe, LOT.largeur, hauteur, 0.3, 0, hauteur / 2, z)];
  const cote = demi - LOT.demiPorte;
  return [
    volume(groupe, cote, hauteur, 0.3, -(LOT.demiPorte + cote / 2), hauteur / 2, z),
    volume(groupe, cote, hauteur, 0.3, LOT.demiPorte + cote / 2, hauteur / 2, z),
    volume(groupe, LOT.demiPorte * 2, hauteur - 2.5, 0.3, 0, 2.5 + (hauteur - 2.5) / 2, z),
  ];
}

// Les deux étages d'habitation au-dessus de la boutique, avec fenêtres et volets.
export function construireEtages(kit, groupe, indice) {
  const { matiere, poser } = kit;
  const zFace = LOT.facade;
  const bas = LOT.hauteurBoutique, haut = LOT.hauteurTotale;
  const sansOmbre = { projette: false, recoit: false };
  const pierre = PIERRE[indice % PIERRE.length];

  poser(groupe, geoBoite(LOT.largeur, haut - bas, 0.3, 0, (bas + haut) / 2, zFace - 0.15), matiere(pierre, { roughness: 0.95 }), 0, 0, 0, sansOmbre);

  const verres = [], cadres = [], volets = [];
  for (const y of [5.3, 8.15]) {
    for (const x of [-3.9, -1.3, 1.3, 3.9]) {
      verres.push(new THREE.PlaneGeometry(1.0, 1.6).translate(x, y, zFace + 0.012));
      cadres.push(new THREE.PlaneGeometry(1.16, 1.76).translate(x, y, zFace + 0.006));
      cadres.push(geoBoite(1.3, 0.07, 0.14, x, y - 0.9, zFace + 0.04));
      volets.push(geoBoite(0.48, 1.62, 0.04, x - 0.83, y, zFace + 0.03), geoBoite(0.48, 1.62, 0.04, x + 0.83, y, zFace + 0.03));
    }
  }
  poser(groupe, kit.fusionner(verres), matiere(VERRE_ETAGE, { roughness: 0.15 }), 0, 0, 0, sansOmbre);
  poser(groupe, kit.fusionner(cadres.map((g) => (g.index ? g.toNonIndexed() : g))), matiere('#f6f3ec'), 0, 0, 0, sansOmbre);
  poser(groupe, kit.fusionner(volets), matiere(VOLETS[indice % VOLETS.length], { roughness: 0.8 }), 0, 0, 0, sansOmbre);

  // Corniche et toit
  poser(groupe, geoBoite(LOT.largeur + 0.1, 0.28, 0.55, 0, haut + 0.14, zFace - 0.05), matiere(ombrer(pierre, 0.25)), 0, 0, 0, sansOmbre);
  const toit = poser(groupe, new THREE.BoxGeometry(LOT.largeur, 0.2, 5), matiere('#565c66', { roughness: 0.8 }), 0, haut + 1.75, zFace - 2.0, sansOmbre);
  toit.rotation.x = 0.72;
}

// Intérieur nu d'une boutique à louer : on le voit seulement à travers la vitrine.
export function construireCoquille(kit, groupe) {
  const { poser } = kit;
  const profondeur = 5;
  const coque = new THREE.Mesh(
    new THREE.BoxGeometry(PIECE.largeur, PIECE.hauteur, profondeur),
    kit.matiere('#e8e5df', { roughness: 1, side: THREE.BackSide }),
  );
  coque.position.set(0, PIECE.hauteur / 2 + 0.002, PIECE.profondeur / 2 - profondeur / 2);
  coque.receiveShadow = false;
  groupe.add(coque);
  const sol = poser(groupe, new THREE.PlaneGeometry(PIECE.largeur, profondeur), kit.matiere('#bdb7ab', { roughness: 0.9 }), 0, 0.006, PIECE.profondeur / 2 - profondeur / 2, { projette: false });
  sol.rotation.x = -Math.PI / 2;
  const affiche = kit.texte('Local disponible', { largeur: 1.5, hauteur: 0.34, couleur: '#3a3936', taille: 0.5 });
  affiche.position.set(-2.9, 1.5, PIECE.profondeur / 2 - 0.02);
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.5), new THREE.MeshBasicMaterial({ color: '#f7f3ec', side: THREE.DoubleSide }));
  fond.position.set(-2.9, 1.5, PIECE.profondeur / 2 - 0.03);
  groupe.add(fond, affiche);
}

// La chaussée et le mobilier de la rue. Renvoie les objets qui gênent la marche.
export function construireRue(kit, scene, { largeur, zDebut, zFin, pas }) {
  const { matiere, metal, poser, boite } = kit;
  const obstacles = [];
  const longueurRue = zDebut - zFin;
  const zMilieu = (zDebut + zFin) / 2;

  const paves = kit.paves;
  paves.repeat.set((largeur + 2) / 2, longueurRue / 2);
  const chaussee = poser(scene, new THREE.PlaneGeometry(largeur + 2, longueurRue), matiere('#ffffff', { map: paves, roughness: 0.9 }), 0, 0, zMilieu, { projette: false });
  chaussee.rotation.x = -Math.PI / 2;
  // Caniveau central
  const caniveau = poser(scene, new THREE.PlaneGeometry(0.32, longueurRue), matiere('#cfc6b6', { roughness: 0.9 }), 0, 0.003, zMilieu, { projette: false });
  caniveau.rotation.x = -Math.PI / 2;

  const feuillage = [matiere('#55744f', { roughness: 0.9, flatShading: true }), matiere('#688759', { roughness: 0.9, flatShading: true })];
  const arbre = (x, z, n) => {
    const groupe = new THREE.Group();
    groupe.position.set(x, 0, z);
    scene.add(groupe);
    obstacles.push(boite(groupe, 0.95, 0.5, 0.95, matiere('#8a6b4a'), 0, 0.25, 0));
    boite(groupe, 0.85, 0.04, 0.85, matiere('#4a3b2c'), 0, 0.5, 0, { projette: false });
    poser(groupe, new THREE.CylinderGeometry(0.07, 0.1, 3.1, 10), matiere('#6b5340'), 0, 2.0, 0);
    for (const [fx, fy, fz, r] of [[0, 4.1, 0, 0.95], [0.5, 3.7, 0.2, 0.65], [-0.45, 3.8, -0.25, 0.7], [0.1, 4.8, -0.1, 0.6]]) {
      poser(groupe, new THREE.IcosahedronGeometry(r, 1), feuillage[n % 2], fx, fy, fz);
    }
  };

  const banc = (x, z, retourne) => {
    const groupe = new THREE.Group();
    groupe.position.set(x, 0, z);
    if (retourne) groupe.rotation.y = Math.PI;
    scene.add(groupe);
    boite(groupe, 0.5, 0.06, 1.7, matiere('#a98458'), 0, 0.45, 0);
    boite(groupe, 0.06, 0.42, 1.7, matiere('#a98458'), -0.24, 0.72, 0);
    for (const dz of [-0.7, 0.7]) boite(groupe, 0.36, 0.42, 0.05, matiere('#4a4844', { roughness: 0.6 }), 0, 0.21, dz);
    obstacles.push(groupe);
  };

  const lampadaire = (x, z) => {
    const groupe = new THREE.Group();
    groupe.position.set(x, 0, z);
    scene.add(groupe);
    poser(groupe, new THREE.CylinderGeometry(0.05, 0.08, 3.6, 10), metal, 0, 1.8, 0);
    poser(groupe, new THREE.CylinderGeometry(0.2, 0.12, 0.32, 12), metal, 0, 3.72, 0);
    poser(groupe, new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3d6' }), 0, 3.56, 0, { projette: false, recoit: false });
    obstacles.push(boite(groupe, 0.3, 0.3, 0.3, metal, 0, 0.15, 0, { projette: false }));
  };

  // Un arbre à chaque limite de lot, en alternant les côtés ; lampadaire en face ; bancs devant deux boutiques.
  // Rien à la première limite : c'est là qu'on arrive, la vue reste dégagée.
  let n = 1;
  for (let z = zDebut - pas * 2; z > zFin + 2; z -= pas) {
    const cote = n % 2 === 0 ? 1 : -1;
    arbre(cote * 1.7, z, n);
    lampadaire(-cote * 2.4, z + 0.2);
    n++;
  }
  banc(0.9, zDebut - pas * 1.5 + 2.4);
  banc(-0.9, zDebut - pas * 3.5 - 2.4, true);

  return obstacles;
}
