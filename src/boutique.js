import * as THREE from 'three';
import { contour, details, estBas, longueur, ombrer, tonDetail } from './formes.js';

// Dimensions intérieures d'une boutique, en mètres. Repère local : le sol est centré sur l'origine,
// la façade et la porte sont du côté +z.
export const PIECE = { largeur: 10, profondeur: 8, hauteur: 3.2 };

const CHENE = '#d8c09c';
const CHENE_FONCE = '#b9976a';

// Construit l'intérieur d'une boutique dans un groupe. La façade est ajoutée à part (voir rue.js).
// Renvoie aussi ce qui gêne la marche (`obstacles`), ce qui arrête la caméra (`ecrans`), les murs,
// et pour chaque article l'endroit où se placer pour le regarder (`ancres`).
export function construireInterieur(kit, boutique) {
  const { matiere, metal, poser, boite, volume, hasard } = kit;
  const { largeur: L, profondeur: P, hauteur: H } = PIECE;
  const groupe = new THREE.Group();
  const obstacles = [];
  const ecrans = [];
  const ancres = {};
  const cibles = [];
  const sansOmbre = { projette: false };
  const accent = boutique.accent;

  // --- Sol, murs, plafond ---
  kit.parquet.repeat.set(L / 2.5, P / 2.5);
  const sol = poser(groupe, new THREE.PlaneGeometry(L, P), matiere('#ffffff', { map: kit.parquet, roughness: 0.7 }), 0, 0.004, 0, sansOmbre);
  sol.rotation.x = -Math.PI / 2;

  const mur = matiere(boutique.mur, { roughness: 0.95 });
  const murs = [
    boite(groupe, L + 0.4, H, 0.2, mur, 0, H / 2, -P / 2 - 0.1, sansOmbre),
    boite(groupe, 0.2, H, P, mur, -L / 2 - 0.1, H / 2, 0, sansOmbre),
    boite(groupe, 0.2, H, P, mur, L / 2 + 0.1, H / 2, 0, sansOmbre),
  ];
  ecrans.push(...murs, volume(groupe, L + 0.6, 0.6, P + 0.6, 0, H + 0.3, 0));
  const plafond = poser(groupe, new THREE.PlaneGeometry(L, P), new THREE.MeshBasicMaterial({ color: '#faf8f4' }), 0, H, 0, { projette: false, recoit: false });
  plafond.rotation.x = Math.PI / 2;

  const plinthe = matiere(ombrer(boutique.mur, -0.07));
  boite(groupe, L, 0.09, 0.02, plinthe, 0, 0.045, -P / 2 + 0.01, sansOmbre);
  boite(groupe, 0.02, 0.09, P, plinthe, -L / 2 + 0.01, 0.045, 0, sansOmbre);
  boite(groupe, 0.02, 0.09, P, plinthe, L / 2 - 0.01, 0.045, 0, sansOmbre);

  // --- Présentoirs : un par article ---
  const emplacements = [
    { x: -L / 2, z: -0.4, rotation: Math.PI / 2 },
    { x: -1.0, z: -P / 2, rotation: 0 },
    { x: L / 2, z: 0.4, rotation: -Math.PI / 2 },
  ];
  boutique.produits.forEach((produit, i) => {
    const lieu = emplacements[i];
    const presentoir = creerPresentoir(produit);
    presentoir.groupe.position.set(lieu.x, 0, lieu.z);
    presentoir.groupe.rotation.y = lieu.rotation;
    groupe.add(presentoir.groupe);
    obstacles.push(presentoir.groupe);
    ecrans.push(presentoir.groupe);
    presentoir.groupe.updateMatrix();
    const versBoutique = (point) => point.applyMatrix4(presentoir.groupe.matrix);
    ancres[produit.id] = {
      position: versBoutique(presentoir.ancre),
      regard: versBoutique(presentoir.regard),
      poste: versBoutique(presentoir.poste),
    };
    presentoir.cible.userData.produitId = produit.id;
    cibles.push(presentoir.cible);
  });

  // --- Tapis et banc au centre ---
  boite(groupe, 3.4, 0.012, 2.3, matiere('#e4dac9', { roughness: 1 }), 0, 0.01, -0.5, sansOmbre);
  boite(groupe, 3.1, 0.013, 2.0, matiere('#d9cdb8', { roughness: 1 }), 0, 0.011, -0.5, sansOmbre);
  const banc = new THREE.Group();
  banc.position.set(0, 0, -0.5);
  groupe.add(banc);
  boite(banc, 1.5, 0.07, 0.42, matiere(CHENE), 0, 0.44, 0);
  for (const x of [-0.62, 0.62]) boite(banc, 0.05, 0.42, 0.36, metal, x, 0.21, 0);
  obstacles.push(banc);

  // --- Comptoir, près de l'entrée ---
  const comptoir = new THREE.Group();
  comptoir.position.set(3.5, 0, 2.85);
  groupe.add(comptoir);
  boite(comptoir, 1.9, 0.98, 0.62, matiere(accent), 0, 0.49, 0);
  boite(comptoir, 2.0, 0.05, 0.7, matiere(CHENE), 0, 1.005, 0);
  boite(comptoir, 0.34, 0.22, 0.26, matiere('#3a3936', { roughness: 0.5 }), 0.5, 1.14, 0.05);
  const ecran = boite(comptoir, 0.3, 0.2, 0.012, matiere('#1c1b19', { roughness: 0.3 }), 0.5, 1.33, -0.08);
  ecran.rotation.x = -0.25;
  const panneauCaisse = kit.texte('CAISSE', { largeur: 0.9, hauteur: 0.12, couleur: '#f2ede4', espacement: 10 });
  panneauCaisse.position.set(0, 0.62, -0.315);
  panneauCaisse.rotation.y = Math.PI;
  comptoir.add(panneauCaisse);
  obstacles.push(volume(groupe, 2.5, 1, 0.7, 3.75, 0.5, 2.85));

  // --- Cabine d'essayage, dans le coin du fond à droite ---
  const xCabine = 3.1, zCabine = -2.3;
  const cloison = boite(groupe, 0.06, 2.4, P / 2 + zCabine, mur, xCabine, 1.2, (-P / 2 + zCabine) / 2);
  obstacles.push(cloison);
  ecrans.push(cloison);
  const tringle = poser(groupe, new THREE.CylinderGeometry(0.014, 0.014, L / 2 - xCabine, 12), metal, (xCabine + L / 2) / 2, 2.32, zCabine);
  tringle.rotation.z = Math.PI / 2;
  const rideau = creerRideau(0.95, 2.22, matiere(accent, { roughness: 1, side: THREE.DoubleSide }));
  rideau.position.set(L / 2 - 0.5, 1.2, zCabine);
  groupe.add(rideau);
  const zoneRideau = volume(groupe, 1, 2.4, 0.1, L / 2 - 0.5, 1.2, zCabine);
  obstacles.push(zoneRideau);
  ecrans.push(zoneRideau);
  const xMilieuCabine = (xCabine + L / 2) / 2;
  boite(groupe, 0.9, 1.9, 0.03, matiere(CHENE_FONCE), xMilieuCabine, 1.25, -P / 2 + 0.015, sansOmbre);
  poser(groupe, new THREE.PlaneGeometry(0.8, 1.8), new THREE.MeshBasicMaterial({ map: kit.miroir }), xMilieuCabine, 1.25, -P / 2 + 0.032, { projette: false, recoit: false });
  obstacles.push(poser(groupe, new THREE.CylinderGeometry(0.5, 0.52, 0.1, 40), matiere(CHENE), xMilieuCabine, 0.05, -3.1));
  boite(groupe, L / 2 - xCabine, 0.5, 0.04, mur, xMilieuCabine, 2.6, zCabine, sansOmbre);
  const panneauCabine = kit.texte('CABINE D’ESSAYAGE', { largeur: 1.5, hauteur: 0.19, espacement: 10 });
  panneauCabine.position.set(xMilieuCabine, 2.6, zCabine + 0.025);
  groupe.add(panneauCabine);

  // --- Plante, à gauche de l'entrée ---
  const plante = new THREE.Group();
  plante.position.set(-4.3, 0, 3.25);
  groupe.add(plante);
  poser(plante, new THREE.CylinderGeometry(0.22, 0.17, 0.42, 20), matiere(ombrer(accent, 0.12), { roughness: 0.9 }), 0, 0.21, 0);
  const feuillage = matiere('#4d6b4f', { roughness: 0.9, flatShading: true });
  for (const [x, y, z, r] of [[0, 0.95, 0, 0.36], [0.2, 0.72, 0.1, 0.26], [-0.2, 0.78, -0.08, 0.28], [0.03, 1.3, -0.03, 0.24]]) {
    poser(plante, new THREE.IcosahedronGeometry(r, 1), feuillage, x, y, z);
  }
  obstacles.push(plante);

  return { groupe, obstacles, ecrans, murs, ancres, cibles };

  // ------------------------------------------------------------------

  function creerPresentoir(produit) {
    // Repère local : le mur est en z = 0, la boutique est du côté +z.
    const presentoir = new THREE.Group();
    const long = longueur(produit.forme);
    const grand = long > 0.9;
    const bas = estBas(produit.forme);
    boite(presentoir, 2.7, 2.3, 0.04, matiere(CHENE), 0, 1.45, 0.02, sansOmbre);
    boite(presentoir, 2.5, 0.52, 0.42, matiere(CHENE_FONCE), 0, 0.26, 0.21);
    boite(presentoir, 2.56, 0.04, 0.46, matiere(CHENE), 0, 0.54, 0.23);

    // Article vedette, face à la boutique
    const hautVedette = grand ? 2.14 : 2.02;
    const vedette = creerVetement(produit.forme, produit.couleur);
    vedette.position.set(-0.68, hautVedette, 0.15);
    presentoir.add(vedette);
    const patere = poser(presentoir, new THREE.CylinderGeometry(0.009, 0.009, 0.165, 10), metal, -0.68, hautVedette + 0.085, 0.0825);
    patere.rotation.x = Math.PI / 2;

    // Portant : les autres coloris, de profil
    const hautPortant = grand ? 2.12 : 1.98;
    const barre = poser(presentoir, new THREE.CylinderGeometry(0.014, 0.014, 1.2, 12), metal, 0.62, hautPortant, 0.36);
    barre.rotation.z = Math.PI / 2;
    for (const x of [0.04, 1.2]) {
      const support = poser(presentoir, new THREE.CylinderGeometry(0.012, 0.012, 0.36, 10), metal, x, hautPortant, 0.18);
      support.rotation.x = Math.PI / 2;
    }
    produit.coloris.forEach((couleur, i) => {
      const piece = creerVetement(produit.forme, couleur);
      piece.position.set(0.2 + i * 0.2, hautPortant - 0.085, 0.36);
      piece.rotation.y = Math.PI / 2 + (hasard() - 0.5) * 0.22;
      presentoir.add(piece);
    });

    // Piles pliées sur le meuble bas
    const pile = new THREE.BoxGeometry(0.3, 0.04, 0.26);
    [-1.05, -0.68, -0.31].forEach((x, colonne) => {
      const etages = 2 + ((colonne + produit.nom.length) % 3);
      for (let e = 0; e < etages; e++) {
        const couleur = produit.coloris[(colonne + e) % produit.coloris.length];
        const plie = poser(presentoir, pile, matiere(couleur, { roughness: 0.95 }), x, 0.58 + e * 0.042, 0.24);
        plie.rotation.y = (hasard() - 0.5) * 0.12;
      }
    });

    // Zone cliquable, invisible, autour de l'article vedette
    const cible = volume(presentoir, 0.9, long + 0.08, 0.2, -0.68, hautVedette - long / 2 + 0.02, 0.15);

    return {
      groupe: presentoir,
      cible,
      ancre: new THREE.Vector3(-0.68 + (bas ? 0.33 : 0.37), hautVedette - (bas ? 0.1 : 0), 0.2),
      regard: new THREE.Vector3(-0.68, hautVedette - long * 0.5, 0.15),
      poste: new THREE.Vector3(-0.68, 0, 2.0),
    };
  }

  function creerVetement(forme, couleur) {
    const { corps, detailsFusionnes, cintre } = geometriesVetement(kit, forme);
    const vetement = new THREE.Group();
    poser(vetement, corps, matiere(couleur, { roughness: 0.95 }));
    poser(vetement, detailsFusionnes, matiere(tonDetail(couleur), { roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 0, { projette: false });
    poser(vetement, cintre, metal, 0, 0, 0, { projette: false });
    return vetement;
  }
}

// Géométries des vêtements, calculées une seule fois par forme.
const cacheGeometries = new Map();
function geometriesVetement(kit, forme) {
  if (cacheGeometries.has(forme)) return cacheGeometries.get(forme);

  const versShape = (points) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const epaisseur = 0.03, biseau = 0.012;
  const corps = new THREE.ExtrudeGeometry(versShape(contour(forme)), {
    depth: epaisseur,
    bevelEnabled: true,
    bevelThickness: biseau,
    bevelSize: biseau,
    bevelOffset: -biseau,
    bevelSegments: 3,
    curveSegments: 1,
  });
  corps.translate(0, 0, -epaisseur / 2);

  const morceaux = details(forme).map((d) => {
    if (d.poly) return new THREE.ShapeGeometry(versShape(d.poly));
    const [x, y, r] = d.point;
    return new THREE.CircleGeometry(r, 16).translate(x, y, 0);
  });
  const detailsFusionnes = kit.fusionner(morceaux);
  detailsFusionnes.translate(0, 0, epaisseur / 2 + biseau + 0.0015);

  // Cintre : un crochet, une tige, et une barre à pinces pour les bas.
  const crochet = new THREE.TorusGeometry(0.028, 0.004, 8, 20, Math.PI * 1.5).rotateZ(-Math.PI / 4).translate(0, 0.085, 0);
  const tige = new THREE.CylinderGeometry(0.004, 0.004, 0.06, 8).translate(0, 0.028, 0);
  const pieces = [crochet, tige];
  if (estBas(forme)) pieces.push(new THREE.BoxGeometry(0.44, 0.02, 0.022).translate(0, 0.006, 0));
  const cintre = kit.fusionner(pieces.map((g) => (g.index ? g.toNonIndexed() : g)));

  const resultat = { corps, detailsFusionnes, cintre };
  cacheGeometries.set(forme, resultat);
  return resultat;
}

function creerRideau(largeur, hauteur, mat) {
  const geometrie = new THREE.PlaneGeometry(largeur, hauteur, 40, 1);
  const position = geometrie.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, Math.sin(position.getX(i) * 38) * 0.035);
  }
  geometrie.computeVertexNormals();
  const mesh = new THREE.Mesh(geometrie, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
