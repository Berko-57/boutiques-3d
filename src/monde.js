import * as THREE from 'three';
import { creerKit, figer, textureDegrade } from './kit.js';
import { BOUTIQUES } from './produits.js';
import { construireInterieur, PIECE } from './boutique.js';
import { construireGalerie } from './galerie.js';
import { construireCoquille, construireEtages, construireFacade, construireRue, LOT } from './rue.js';

export const RAYON = 0.3; // encombrement du personnage

const LARGEUR_RUE = 7;
const LOTS_PAR_COTE = 6; // le premier borde le point de départ, les deux suivants sont les boutiques ouvertes
const Z_DEBUT = LOT.largeur; // la rue va de z = +10,6 à z = -53
const Z_FIN = Z_DEBUT - LOTS_PAR_COTE * LOT.largeur;
const NEUTRES = ['#d9d4c8', '#cdd1d2', '#d6cfc0', '#cfc9bd'];

// Assemble la rue : la chaussée, les boutiques où l'on entre, les boutiques à louer, la lumière.
// Tout ce qui sert à se déplacer est renvoyé en coordonnées du monde.
// `surChangement` est appelé quand un élément chargé plus tard (modèle, logo) est prêt à être affiché.
export function construireMonde(scene, renderer, { leger, surChangement }) {
  const kit = creerKit(renderer);
  const zones = [];      // rectangles où le personnage peut se tenir
  const obstacles = [];  // rectangles interdits à l'intérieur des zones
  const ecrans = [];     // volumes qui arrêtent la caméra
  const masques = [];    // murs et devantures : ils cachent ce qui est derrière eux
  const ancres = {};     // pour chaque article : repère, point à regarder, endroit où se placer
  const cibles = [];     // zones cliquables des articles
  const lieux = [];      // boutiques où l'on entre
  const finitions = {};  // pour chaque boutique : de quoi affiner son image de lumière quand on y entre

  scene.background = textureDegrade(['#a6cbe9', '#d5e6f0', '#eef4f5']);
  scene.fog = new THREE.Fog('#e6eef1', 38, 100);

  const rectMonde = (objet, x1, z1, x2, z2) => {
    const a = new THREE.Vector3(x1, 0, z1).applyMatrix4(objet.matrixWorld);
    const b = new THREE.Vector3(x2, 0, z2).applyMatrix4(objet.matrixWorld);
    return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
  };
  const empreinte = (objet) => {
    const b = new THREE.Box3().setFromObject(objet);
    return { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
  };
  const ecran = (objet) => ecrans.push(new THREE.Box3().setFromObject(objet).expandByScalar(0.18));
  const masque = (objet) => masques.push(new THREE.Box3().setFromObject(objet));

  // --- La rue ---
  zones.push({ minX: -LARGEUR_RUE / 2 + RAYON, maxX: LARGEUR_RUE / 2 - RAYON, minZ: Z_FIN + RAYON, maxZ: Z_DEBUT - RAYON });
  const mobilier = construireRue(kit, scene, { largeur: LARGEUR_RUE, zDebut: Z_DEBUT, zFin: Z_FIN, pas: LOT.largeur });
  scene.updateMatrixWorld(true);
  mobilier.forEach((objet) => obstacles.push(empreinte(objet)));

  // --- Les lots, de chaque côté ---
  const ouvertes = [...BOUTIQUES];
  let numero = 0;
  const poserLot = (x, z, rotation, boutique) => {
    const lot = new THREE.Group();
    lot.position.set(x, 0, z);
    lot.rotation.y = rotation;
    scene.add(lot);
    const indice = numero++;
    construireEtages(kit, lot, indice);

    if (!boutique) {
      construireCoquille(kit, lot);
      const neutre = NEUTRES[indice % NEUTRES.length];
      construireFacade(kit, lot, { nom: 'Votre boutique ici', couleur: neutre, couleurTexte: '#5b574f', ouverte: false });
      // Tout le lot est fermé : un seul volume arrête la caméra.
      const bloc = kit.volume(lot, LOT.largeur, 14, PIECE.profondeur + 0.7, 0, 7, 0.1);
      lot.updateMatrixWorld(true);
      ecran(bloc);
      masque(bloc);
      return;
    }

    // Avec un dossier : intérieur fabriqué dans Blender. Sans : intérieur simple, construit en code.
    const interieur = boutique.dossier
      ? construireGalerie(kit, boutique, { leger, surPret: surChangement })
      : construireInterieur(kit, boutique);
    lot.add(interieur.groupe);
    const facade = construireFacade(kit, lot, {
      nom: boutique.nom, couleur: boutique.accent, ouverte: true, enseigne: boutique.enseigne, logo: boutique.logo, surPret: surChangement,
    });
    const etages = kit.volume(lot, LOT.largeur, 10, PIECE.profondeur + 0.7, 0, LOT.hauteurBoutique + 5, 0.1);
    lot.updateMatrixWorld(true);

    interieur.obstacles.forEach((objet) => obstacles.push(empreinte(objet)));
    [...interieur.ecrans, ...facade, etages].forEach(ecran);
    [...interieur.murs, ...facade, etages].forEach(masque);
    for (const [id, ancre] of Object.entries(interieur.ancres)) {
      ancres[id] = {
        boutique: boutique.id,
        position: ancre.position.applyMatrix4(lot.matrixWorld),
        regard: ancre.regard.applyMatrix4(lot.matrixWorld),
        poste: ancre.poste.applyMatrix4(lot.matrixWorld),
      };
    }
    cibles.push(...interieur.cibles);
    if (interieur.preciser) finitions[boutique.id] = interieur.preciser;

    const demiL = PIECE.largeur / 2, demiP = PIECE.profondeur / 2;
    zones.push(
      rectMonde(lot, -demiL + RAYON, -demiP + RAYON, demiL - RAYON, demiP - RAYON),
      rectMonde(lot, -LOT.demiPorte + RAYON, demiP - 0.5, LOT.demiPorte - RAYON, LOT.facade + RAYON + 0.4),
    );
    const seuil = new THREE.Vector3(0, 0, LOT.facade + 1.2).applyMatrix4(lot.matrixWorld);
    lieux.push({
      id: boutique.id,
      nom: boutique.nom,
      zone: rectMonde(lot, -demiL, -demiP, demiL, demiP - 0.25),
      seuil: { x: seuil.x, z: seuil.z },
    });
  };

  const xLot = LARGEUR_RUE / 2 + LOT.facade;
  for (let k = 0; k < LOTS_PAR_COTE; k++) {
    const z = Z_DEBUT - LOT.largeur * (k + 0.5);
    const ouverte = k === 1 || k === 2;
    poserLot(-xLot, z, Math.PI / 2, ouverte ? ouvertes.shift() : null);
    poserLot(xLot, z, -Math.PI / 2, ouverte ? ouvertes.shift() : null);
  }
  // Un immeuble ferme la rue à chaque bout.
  poserLot(0, Z_FIN - LOT.facade, 0, null);
  poserLot(0, Z_DEBUT + LOT.facade, Math.PI, null);

  // --- Lumières ---
  figer(scene);

  scene.add(new THREE.HemisphereLight('#ffffff', '#e6d9c6', 1.5));
  const appoint = new THREE.DirectionalLight('#fff6ea', 0.9);
  appoint.position.set(-4, 3.5, -5);
  const appointBas = new THREE.DirectionalLight('#fff6ea', 0.55);
  appointBas.position.set(-5, 2.5, 5);
  scene.add(appoint, appointBas);

  // Le soleil : seule lumière qui projette des ombres. Elles sont calculées une fois, le décor étant fixe.
  const soleil = new THREE.DirectionalLight('#fff1dc', 1.8);
  const zCentre = (Z_DEBUT + Z_FIN) / 2;
  soleil.target.position.set(0, 0, zCentre);
  soleil.position.set(6, 34, zCentre + 17);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(leger ? 1024 : 2048, leger ? 2048 : 4096);
  Object.assign(soleil.shadow.camera, { left: -18, right: 18, top: 38, bottom: -38, near: 1, far: 90 });
  soleil.shadow.bias = -0.0005;
  soleil.shadow.normalBias = 0.04;
  soleil.shadow.radius = leger ? 3 : 5;
  scene.add(soleil, soleil.target);

  // À appeler quand le personnage change de lieu (identifiant de la boutique, ou null dans la rue).
  const surLieu = (id) => {
    for (const [boutique, preciser] of Object.entries(finitions)) preciser(boutique === id);
  };

  return { kit, zones, obstacles, ecrans, masques, ancres, cibles, lieux, surLieu, depart: { x: 0, z: 2.2, cap: Math.PI } };
}
