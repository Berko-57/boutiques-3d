import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { PIECE } from './boutique.js';
import PLAN_REALISTE from './plan-rue.json';
import PLAN_DESSIN from './plan-rue-dessin.json';
import { DESSIN, matiereDecorDessin, matiereSolDessin } from './dessin.js';

const PLAN = DESSIN ? PLAN_DESSIN : PLAN_REALISTE;

// La rue est fabriquée dans Blender (voir blender/rue.py) : les immeubles, les devantures, le sol, le mobilier,
// et la lumière, calculée là-bas une fois pour toutes. Ici, on charge le modèle et ses deux images de lumière,
// et on pose ce qui ne se voit pas : ce qui arrête la caméra et ce qui gêne la marche.

// Un « lot » est une parcelle de la rue : une boutique au rez-de-chaussée, des étages au-dessus.
// Repère local d'un lot : l'intérieur est centré sur l'origine, la rue est du côté +z.
// Ces mesures sont les mêmes dans blender/rue.py.
export const LOT = {
  largeur: 10.6,
  facade: PIECE.profondeur / 2 + 0.25, // z de la face côté rue
  hauteurBoutique: 3.7,
  demiPorte: 0.75,
};

const TEINTE_SOL = '#e0d6c3'; // le sol affiché en attendant le modèle

// Ce qui arrête la caméra sur une devanture : tout, sauf le passage de la porte quand on peut entrer.
// `avecStores` : faux pour un local où une boutique vient de s'installer, qui n'a pas de store.
export function ecransDevanture(kit, groupe, ouverte, avecStores = true) {
  const { volume } = kit;
  const z = PIECE.profondeur / 2 + 0.125; // milieu de l'épaisseur de la devanture
  const hauteur = LOT.hauteurBoutique;
  // En style dessin, un store dépasse au-dessus de chaque vitrine : la caméra ne doit pas passer dedans.
  const stores = DESSIN && ouverte && avecStores ? [-2.9, 2.9].map((x) => volume(groupe, 2.9, 0.75, 1.0, x, 2.45, PIECE.profondeur / 2 + 0.25 + 0.5)) : [];
  if (!ouverte) return [volume(groupe, LOT.largeur, hauteur, 0.3, 0, hauteur / 2, z)];
  const cote = LOT.largeur / 2 - LOT.demiPorte;
  return [
    ...stores,
    volume(groupe, cote, hauteur, 0.3, -(LOT.demiPorte + cote / 2), hauteur / 2, z),
    volume(groupe, cote, hauteur, 0.3, LOT.demiPorte + cote / 2, hauteur / 2, z),
    volume(groupe, LOT.demiPorte * 2, hauteur - 2.5, 0.3, 0, 2.5 + (hauteur - 2.5) / 2, z),
  ];
}

// Les battants de la porte, ouverts vers l'intérieur : on ne passe pas au travers.
export function battantsPorte(kit, groupe) {
  const z = PIECE.profondeur / 2 - 0.36;
  return [-1, 1].map((sens) => kit.volume(groupe, 0.1, 2.5, 0.72, sens * 0.73, 1.25, z));
}

// Charge la rue et l'ajoute à la scène. Renvoie tout de suite ce qui gêne la marche (arbres, bancs, lampadaires, pots).
// `leger` : téléphone, images de lumière deux fois plus petites. `surPret` : appelé quand la rue est affichée.
// `occupes` : les numéros des locaux à louer où une boutique s'est installée (src/locaux.js). Leur porte fermée,
// leur pièce vide et leurs textes sont des pièces à part du modèle, nommées « louer-<numéro>-… » : on les retire.
export function construireRue(kit, scene, { largeur, zDebut, zFin, leger, surPret, occupes = new Set() }) {
  // En attendant le modèle : le sol seul, dans sa teinte.
  const attente = new THREE.Mesh(
    new THREE.PlaneGeometry(largeur, zDebut - zFin),
    new THREE.MeshBasicMaterial({ color: TEINTE_SOL, toneMapped: false }),
  );
  attente.rotation.x = -Math.PI / 2;
  attente.position.z = (zDebut + zFin) / 2;
  scene.add(attente);

  // La rue existe en deux versions : réaliste (public/rue) et dessin (public/rue-dessin).
  const dossier = `${import.meta.env.BASE_URL}${DESSIN ? 'rue-dessin' : 'rue'}/`;
  const taille = leger ? 'petite' : 'grande';
  // Style dessin : deux images par moitié de rue, la couleur franche et la part de soleil. Elles sont séparées parce que
  // Safari multiplie la couleur d'une image par sa transparence : rangé dans la transparence, le soleil noircissait toute l'ombre.
  const chargerLumiere = (nom) => (DESSIN
    ? Promise.all([kit.chargerImage(`${dossier}couleur-${nom}-${taille}.png`), kit.chargerImage(`${dossier}soleil-${nom}-${taille}.png`, { donnee: true })])
      .then(([couleur, soleil]) => ({ couleur, soleil }))
    : kit.chargerImage(`${dossier}lumiere-${nom}-${taille}.webp`));

  // Le modèle est compressé : il faut le décodeur Draco (public/draco, copié depuis three).
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const chargeur = new GLTFLoader().setDRACOLoader(draco);
  Promise.all([chargeur.loadAsync(`${dossier}rue.glb`), chargerLumiere('bas'), chargerLumiere('haut')]).then(([modele, bas, haut]) => {
    // La lumière étant déjà dans les images, ces matières s'affichent telles quelles, sans éclairage du site.
    const cuit = { toneMapped: false };
    modele.scene.traverse((objet) => {
      // (Avant de ne garder que les maillages : une pièce à plusieurs matières est un groupe, et c'est lui qui porte le nom.)
      const local = /^louer-(\d+)-/.exec(objet.name);
      if (local && occupes.has(Number(local[1]))) objet.visible = false;
      if (!objet.isMesh) return;
      const origine = objet.material;
      const nom = origine.name;
      // Certaines matières portent leur couleur à la fin de leur nom : textes, ampoules, garde-corps.
      const couleur = nom.match(/#[0-9a-f]{6}$/i)?.[0];
      if (DESSIN && (nom === 'decor bas' || nom === 'decor haut')) {
        // Style dessin : une image porte la couleur franche, l'autre la part de soleil, la matière en tire des tons nets.
        objet.material = matiereDecorDessin(nom === 'decor bas' ? bas : haut);
      } else if (DESSIN && nom.startsWith('tirage')) {
        const geometrie = objet.geometry;
        geometrie.setAttribute('uv', geometrie.getAttribute('uv1'));
        objet.material = matiereSolDessin(bas);
      } else if (nom === 'decor bas' || nom === 'decor haut') {
        objet.material = new THREE.MeshBasicMaterial({ map: nom === 'decor bas' ? bas : haut, ...cuit });
        kit.habiller(objet, nom === 'decor bas' ? 'decor-bas' : 'decor-haut');
      } else if (nom.startsWith('tirage')) {
        // Le sol a deux jeux de coordonnées : celui du dessin des pavés, puis celui de l'image de lumière.
        // On les échange, pour que l'image de lumière soit lue par tout le monde avec le premier jeu.
        const geometrie = objet.geometry;
        const paves = geometrie.getAttribute('uv');
        geometrie.setAttribute('uv', geometrie.getAttribute('uv1'));
        geometrie.setAttribute('uv1', paves);
        origine.map.anisotropy = kit.anisotropie;
        origine.map.channel = 1;
        objet.material = new THREE.MeshBasicMaterial({ map: origine.map, lightMap: bas, lightMapIntensity: Math.PI, ...cuit });
        kit.habiller(objet, nom.includes('dalles') ? 'dalles' : 'paves');
      } else if (nom.startsWith('logo')) {
        objet.material = new THREE.MeshBasicMaterial({ map: origine.map, transparent: true, depthWrite: false, ...cuit });
      } else if (nom.startsWith('texte') || nom.startsWith('lueur')) {
        objet.material = new THREE.MeshBasicMaterial({ color: couleur ?? '#161616', ...cuit });
        if (nom.startsWith('lueur')) kit.habiller(objet, 'lueur');
      } else if (nom === 'verre') {
        objet.material = new THREE.MeshBasicMaterial({ color: DESSIN ? '#bfe6ff' : '#dfeaf0', transparent: true, opacity: DESSIN ? 0.3 : 0.16, depthWrite: false, ...cuit });
        objet.renderOrder = 1;
        kit.habiller(objet, 'verre');
      }
      origine.dispose();
    });

    scene.remove(attente);
    attente.geometry.dispose();
    attente.material.dispose();
    scene.add(modele.scene);
    draco.dispose();
    surPret?.();
  }).catch((erreur) => {
    // Le sol d'attente reste : les boutiques restent visitables, et tous les articles sont dans la vue classique.
    console.error("La rue n'a pas pu être chargée.", erreur);
  });

  return PLAN.obstacles.map(([minX, maxX, minZ, maxZ]) => ({ minX, maxX, minZ, maxZ }));
}
