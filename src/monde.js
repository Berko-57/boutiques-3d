import * as THREE from 'three';
import { creerKit, figer, textureDegrade } from './kit.js';
import { BOUTIQUES } from './produits.js';
import { construireInterieur, PIECE } from './boutique.js';
import { construireGalerie } from './galerie.js';
import { construireAmenagement } from './amenagement.js';
import { battantsPorte, construireRue, ecransDevanture, LOT } from './rue.js';
import { habillerLocal } from './local.js';
import { poserAffiches } from './affiches.js';

export const RAYON = 0.3; // encombrement du personnage

const LARGEUR_RUE = 7;
const LOTS_PAR_COTE = 6; // le premier borde le point de départ, les deux suivants sont les boutiques d'origine,
// les autres sont à louer : une boutique ouverte depuis l'Espace boutique peut s'y installer (src/locaux.js)
const Z_DEBUT = LOT.largeur; // la rue va de z = +10,6 à z = -53
const Z_FIN = Z_DEBUT - LOTS_PAR_COTE * LOT.largeur;
// Dans une boutique (façade du côté +z, porte au milieu) : où se tient la personne qui accueille, près du comptoir,
// le point vers lequel elle est tournée (l'entrée), et à quelle distance on se place pour lui parler.
const ACCUEIL = { x: 2.0, z: 1.4, versX: 0, versZ: 3.4, distance: 1.5 };

// Assemble la rue : le décor fabriqué dans Blender, les boutiques où l'on entre, et tout ce qui sert à se déplacer.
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
  const interlocuteurs = []; // zones cliquables des vendeurs
  const finitions = {};  // pour chaque boutique : de quoi affiner son image de lumière quand on y entre

  scene.background = textureDegrade(['#8fbbe6', '#bcd6ee', '#e4eef5']); // le même ciel que dans Blender
  scene.fog = new THREE.Fog('#e4ecf1', 45, 120);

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

  // Les boutiques d'origine, dans l'ordre de la rue, et celles qui se sont installées dans un local à louer.
  const origine = BOUTIQUES.filter((b) => b.local === undefined);
  const installees = new Map(BOUTIQUES.filter((b) => b.local !== undefined).map((b) => [b.local, b]));

  // --- La rue ---
  zones.push({ minX: -LARGEUR_RUE / 2 + RAYON, maxX: LARGEUR_RUE / 2 - RAYON, minZ: Z_FIN + RAYON, maxZ: Z_DEBUT - RAYON });
  obstacles.push(...construireRue(kit, scene, { largeur: LARGEUR_RUE, zDebut: Z_DEBUT, zFin: Z_FIN, leger, surPret: surChangement, occupes: new Set(installees.keys()) }));

  // --- Les lots, de chaque côté ---
  // Ce qu'on voit d'un lot (devanture, étages) est dans le modèle de la rue. Ici : l'intérieur des boutiques
  // où l'on entre, et les volumes invisibles qui arrêtent la caméra.
  const poserLot = (x, z, rotation, boutique) => {
    const lot = new THREE.Group();
    lot.position.set(x, 0, z);
    lot.rotation.y = rotation;
    scene.add(lot);

    if (!boutique) {
      // Tout le lot est fermé : un seul volume arrête la caméra.
      const bloc = kit.volume(lot, LOT.largeur, 16, PIECE.profondeur + 0.7, 0, 8, 0.1);
      lot.updateMatrixWorld(true);
      ecran(bloc);
      masque(bloc);
      return;
    }

    // Aménagée par son commerçant : ses meubles, où il les a mis (Espace boutique). Sinon, avec un dossier :
    // intérieur fabriqué dans Blender. Sans rien : intérieur simple, construit en code.
    const interieur = boutique.amenagement
      ? construireAmenagement(kit, boutique, { surPret: surChangement })
      : boutique.dossier
        ? construireGalerie(kit, boutique, { leger, surPret: surChangement })
        : construireInterieur(kit, boutique);
    lot.add(interieur.groupe);
    // Dans un local à louer, la boutique apporte son nom, son enseigne, son portique et sa porte ouverte.
    const installee = boutique.local !== undefined;
    const habillage = installee ? habillerLocal(kit, lot, boutique, { surPret: surChangement }) : null;
    // Ses affiches : sur les vitres, et sur le présentoir devant la porte (du côté où rien ne gêne, pour un local à louer).
    lot.updateMatrixWorld(true);
    const libre = (x, z) => {
      const p = lot.localToWorld(new THREE.Vector3(x, 0, z));
      return !obstacles.some((o) => p.x > o.minX - 0.45 && p.x < o.maxX + 0.45 && p.z > o.minZ - 0.45 && p.z < o.maxZ + 0.45);
    };
    const presentoir = poserAffiches(kit, lot, boutique, { installee, libre, surPret: surChangement });
    const facade = ecransDevanture(kit, lot, true, !installee);
    const etages = kit.volume(lot, LOT.largeur, 12, PIECE.profondeur + 0.7, 0, LOT.hauteurBoutique + 6, 0.1);
    const battants = battantsPorte(kit, lot);
    lot.updateMatrixWorld(true);

    [...interieur.obstacles, ...battants, ...(habillage?.obstacles ?? []), ...presentoir].forEach((objet) => obstacles.push(empreinte(objet)));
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

    // La personne qui tient la boutique : debout devant le comptoir, tournée vers l'entrée.
    // On la voit en passant la porte, et on se place face à elle pour lui parler.
    let vendeur = null;
    if (boutique.vendeur && (boutique.dossier || boutique.amenagement)) {
      const { x, z, versX, versZ, distance } = interieur.accueil ?? ACCUEIL;
      const zoneClic = kit.volume(lot, 0.8, 1.9, 0.8, x, 0.95, z);
      zoneClic.userData.vendeur = boutique.id;
      lot.updateMatrixWorld(true);
      interlocuteurs.push(zoneClic);
      obstacles.push(rectMonde(lot, x - 0.35, z - 0.35, x + 0.35, z + 0.35));
      const versMonde = (px, py, pz) => new THREE.Vector3(px, py, pz).applyMatrix4(lot.matrixWorld);
      const position = versMonde(x, 0, z);
      const norme = Math.hypot(versX - x, versZ - z);
      const poste = versMonde(x + ((versX - x) / norme) * distance, 0, z + ((versZ - z) / norme) * distance);
      vendeur = {
        ...boutique.vendeur,
        position,
        cap: Math.atan2(poste.x - position.x, poste.z - position.z),
        poste,
        regard: versMonde(x, 1.5, z),
        repere: versMonde(x, 1.98, z),
      };
    }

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
      vendeur,
    });
  };

  const xLot = LARGEUR_RUE / 2 + LOT.facade;
  for (let k = 0; k < LOTS_PAR_COTE; k++) {
    const z = Z_DEBUT - LOT.largeur * (k + 0.5);
    const ouverte = k === 1 || k === 2;
    // Les numéros des lots sont ceux de blender/rue.py : 2 × rang à gauche, 2 × rang + 1 à droite.
    poserLot(-xLot, z, Math.PI / 2, ouverte ? origine.shift() : installees.get(2 * k) ?? null);
    poserLot(xLot, z, -Math.PI / 2, ouverte ? origine.shift() : installees.get(2 * k + 1) ?? null);
  }
  // Un immeuble ferme la rue à chaque bout.
  poserLot(0, Z_FIN - LOT.facade, 0, null);
  poserLot(0, Z_DEBUT + LOT.facade, Math.PI, null);

  figer(scene);

  // --- Lumières ---
  // Le décor porte déjà sa lumière. Celles-ci n'éclairent que le personnage.
  scene.add(new THREE.HemisphereLight('#ffffff', '#e6d9c6', 1.5));
  const soleil = new THREE.DirectionalLight('#fff1dc', 1.8);
  soleil.position.set(6, 34, -17);
  const appoint = new THREE.DirectionalLight('#fff6ea', 0.9);
  appoint.position.set(-4, 3.5, -5);
  const appointBas = new THREE.DirectionalLight('#fff6ea', 0.55);
  appointBas.position.set(-5, 2.5, 5);
  scene.add(soleil, appoint, appointBas);

  // À appeler quand le personnage se déplace : `dedans` est la boutique où il se trouve (ou null dans la rue).
  // Les deux boutiques les plus proches reçoivent leur image de lumière fine. Elle est chargée à l'approche,
  // pas au moment de passer la porte : c'est ce qui évite un arrêt de l'image en entrant.
  const fines = [];
  const surPosition = (x, z, dedans) => {
    const distance = (lieu) => (lieu.id === dedans ? 0 : Math.hypot(x - lieu.seuil.x, z - lieu.seuil.z));
    const proches = lieux.filter((lieu) => finitions[lieu.id] && distance(lieu) < 7).sort((a, b) => distance(a) - distance(b));
    for (const lieu of proches.slice(0, 2)) {
      if (fines.includes(lieu)) continue;
      if (fines.length === 2) {
        // Deux images fines au plus : la nouvelle remplace la plus lointaine, si celle-ci est nettement plus loin.
        const lointaine = distance(fines[0]) > distance(fines[1]) ? fines[0] : fines[1];
        if (distance(lointaine) < distance(lieu) + 1.5) continue;
        fines.splice(fines.indexOf(lointaine), 1);
        finitions[lointaine.id](false);
      }
      fines.push(lieu);
      finitions[lieu.id](true);
    }
  };

  return { kit, zones, obstacles, ecrans, masques, ancres, cibles, interlocuteurs, lieux, surPosition, depart: { x: 0, z: 2.2, cap: Math.PI } };
}
