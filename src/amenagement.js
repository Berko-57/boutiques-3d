import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import KIT from './kit-boutique.json';
import {
  SALLE, MEUBLES, dansLaSalle, devantDe, emprise, genreArticle, hauteurDe, vendeurDe, verifier,
} from './plan-boutique.js';

// L'intérieur d'une boutique que son commerçant a aménagée lui-même (Espace boutique, écran « Aménagement »).
//
// Les meubles et les vêtements sont les pièces fabriquées dans Blender (blender/boutique.py -- <boutique> kit) :
// un modèle par boutique, public/boutiques/<boutique>/kit.glb, où chaque meuble et chaque type de vêtement est
// une pièce à part. Ici, on les pose où le plan le dit (src/plan-boutique.js) et on y accroche les articles.
// La lumière n'est pas calculée d'avance comme dans les boutiques d'origine (src/galerie.js) : les matières
// sont en aplats, et c'est le site qui les éclaire.
//
// Sert deux fois : dans la rue (`construireAmenagement`) et dans l'aperçu de l'Espace boutique (`meubler`).

const { largeur: L, profondeur: P, hauteur: H } = SALLE;
const QUART = Math.PI / 2;

// ---------------------------------------------------------------- Le kit

const VERRE = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false });
const MIROIR = new THREE.MeshBasicMaterial({ color: '#dfe7ea' });
const kits = new Map();

/** Charge le mobilier d'une boutique (une seule fois). Promesse d'un kit : `piece(nom)` en donne une copie. */
export function chargerKit(id) {
  if (!kits.has(id)) {
    const promesse = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}boutiques/${id}/kit.glb`).then((modele) => {
      const pieces = new Map(modele.scene.children.map((piece) => [piece.name, piece]));
      let mur = '#e9e4da'; // la couleur du mur du fond, pour y écrire le nom de la marque
      let fond = false;
      modele.scene.traverse((objet) => {
        if (!objet.isMesh) return;
        const matiere = objet.material;
        if (matiere.name === 'verre') {
          objet.material = VERRE;
          objet.renderOrder = 1;
        } else if (matiere.name === 'miroir') {
          objet.material = MIROIR;
        } else if (matiere.name.startsWith('photo')) {
          // Un vêtement ou un article découpé selon son dessin : les deux faces s'affichent.
          matiere.alphaTest = 0.5;
          matiere.transparent = false;
          matiere.depthWrite = true;
          matiere.side = THREE.DoubleSide;
          if (matiere.map) matiere.map.anisotropy = 4;
        } else {
          // Aplats : ni reflet ni brillance. Une seule face : de dehors, on voit à travers les murs (aperçu vu d'en haut).
          matiere.side = THREE.FrontSide;
          matiere.metalness = 0;
          matiere.roughness = 1;
          if (matiere.name === 'Mur du fond' || (matiere.name === 'Mur' && !fond)) mur = `#${matiere.color.getHexString(THREE.SRGBColorSpace)}`;
          fond ||= matiere.name === 'Mur du fond';
        }
      });
      const teintes = new Map();
      return {
        id,
        mur,
        a: (nom) => pieces.has(nom),
        /** Une copie de la pièce. Avec une couleur : la pièce teinte (les vêtements sont blancs dans le kit). */
        piece(nom, couleur) {
          const copie = pieces.get(nom).clone();
          if (couleur) {
            copie.traverse((objet) => {
              if (!objet.isMesh) return;
              const cle = `${objet.material.uuid}|${couleur}`;
              if (!teintes.has(cle)) {
                const teinte = objet.material.clone();
                teinte.color.set(couleur);
                teintes.set(cle, teinte);
              }
              objet.material = teintes.get(cle);
            });
          }
          return copie;
        },
      };
    });
    promesse.catch(() => kits.delete(id)); // on pourra réessayer
    kits.set(id, promesse);
  }
  return kits.get(id);
}

// ---------------------------------------------------------------- Ce qu'il y a sur un meuble

const NEUTRE = '#8a8474'; // un article plié dont on ne connaît pas la couleur
const PLI = 0.036;        // l'épaisseur d'un vêtement plié
const COTE_PHOTO = 0.3;   // le côté du carton qui porte la photo d'un accessoire

// La photo d'un accessoire, sur un carton debout, un peu incliné vers l'arrière.
const photos = new Map();
let surImage = null;
/** Pour un aperçu qui ne se redessine qu'à la demande : `fonction` est appelée quand une photo vient d'arriver. */
export const quandUnePhotoArrive = (fonction) => { surImage = fonction; };
const formeCarton = new THREE.PlaneGeometry(COTE_PHOTO, COTE_PHOTO).translate(0, COTE_PHOTO / 2, 0);
function carton(src) {
  if (!photos.has(src)) {
    const image = new THREE.TextureLoader().load(src.startsWith('data:') ? src : import.meta.env.BASE_URL + src, () => surImage?.());
    image.colorSpace = THREE.SRGBColorSpace;
    photos.set(src, new THREE.MeshBasicMaterial({ map: image, side: THREE.DoubleSide }));
  }
  const plan = new THREE.Mesh(formeCarton, photos.get(src));
  plan.rotation.x = -0.16;
  return plan;
}

/**
 * Ce qu'un meuble expose, sans rien fabriquer : la liste des objets à poser (repère du meuble),
 * et pour chaque article la boîte qui les contient (`zones`, dans le même ordre que `articles`).
 */
export function disposition(meuble, articles, idKit) {
  const accroches = KIT.meubles[meuble.type].accroches;
  const objets = [];
  const zones = articles.map(() => new THREE.Box3());
  if (!articles.length) return { objets, zones };

  const modele = (article) => KIT.marques[idKit]?.articles[article.id];
  const marquer = (n, [x, y, z], dx, bas, haut, dz) => zones[n].union(new THREE.Box3(new THREE.Vector3(x - dx, y - bas, z - dz), new THREE.Vector3(x + dx, y + haut, z + dz)));

  const suspendre = (n, point, profil) => {
    const article = articles[n];
    const propre = modele(article);
    const hauteur = propre?.hauteur ?? KIT.formes[article.forme] ?? 0.7;
    objets.push({
      piece: (propre?.piece ?? `vetement-${article.forme}`) + (profil ? '-profil' : ''),
      couleur: propre ? null : article.couleur, point, tour: profil ? -QUART : 0,
    });
    marquer(n, point, profil ? 0.08 : 0.32, hauteur, 0.12, profil ? 0.3 : 0.1);
  };
  const empiler = (n, [x, y, z], combien, k) => {
    const article = articles[n];
    // Un article qui a son modèle (une photo) : plié, il prend la couleur moyenne de sa photo.
    const couleur = modele(article)?.couleur ?? article.couleur ?? NEUTRE;
    for (let i = 0; i < combien; i++) {
      objets.push({ piece: 'plie', couleur, point: [x, y + i * PLI, z], tour: 0.09 * Math.sin(i * 2.3 + k * 1.7) });
    }
    marquer(n, [x, y, z], 0.19, 0, combien * PLI + 0.1, 0.16);
  };
  const poser = (n, point, combien, k) => {
    const article = articles[n];
    const propre = modele(article);
    if (genreArticle(article, idKit) === 'suspendu') return empiler(n, point, combien, k);
    const [x, y, z] = point;
    // Sous cloche, pas de support : l'article tient déjà sur son petit présentoir.
    const leve = propre?.support && meuble.type !== 'socle' ? 0.2 : 0;
    if (leve) objets.push({ piece: 'support', point, tour: 0 });
    if (propre) objets.push({ piece: propre.piece, point: [x, y + leve, z], tour: [-0.25, 0, 0.25][k % 3] });
    // Un accessoire sans modèle : sa photo, debout sur un petit carton. Sans photo : une boîte à sa couleur.
    else if (article.photo) objets.push({ photo: article.photo, point, tour: [-0.2, 0, 0.2][k % 3] });
    else objets.push({ piece: 'plie', couleur: article.couleur ?? NEUTRE, point, tour: 0.2, echelle: [0.8, 3, 0.8] });
    marquer(n, point, 0.22, 0, (propre?.hauteur ?? (article.photo ? COTE_PHOTO : 0.12)) + leve + 0.08, 0.2);
    return null;
  };

  const n = articles.length;
  if (accroches.vedette) {
    accroches.vedette.forEach((point) => suspendre(0, point, false));
    (accroches.rail ?? []).forEach((point) => suspendre(n - 1, point, true));
    (accroches.piles ?? []).forEach((point, k) => empiler(Math.min(k, n - 1), point, 3, k));
  } else if (accroches.pose) {
    const places = accroches.pose;
    const combien = meuble.type === 'table' ? [4, 3, 4] : [2, 2, 2];
    places.forEach((point, k) => poser(Math.floor((k * n) / places.length), point, combien[k % 3], k));
  }
  // Un seul article : tout le meuble le désigne, on clique où l'on veut.
  if (n === 1) {
    const [x0, z0, x1, z1] = KIT.meubles[meuble.type].emprise;
    zones[0].union(new THREE.Box3(new THREE.Vector3(x0, 0.3, z0), new THREE.Vector3(x1, zones[0].max.y, z1)));
  }
  return { objets, zones };
}

/** Une boîte du repère du meuble, dans la boutique : [largeur, hauteur, profondeur, x, y, z]. */
function boiteDansLaSalle(meuble, boite) {
  const [ax, az] = dansLaSalle(meuble, boite.min.x, boite.min.z);
  const [bx, bz] = dansLaSalle(meuble, boite.max.x, boite.max.z);
  return [Math.abs(bx - ax), boite.max.y - boite.min.y, Math.abs(bz - az), (ax + bx) / 2, (boite.min.y + boite.max.y) / 2, (az + bz) / 2];
}

/** Les articles d'un meuble, dans l'ordre, parmi ceux de la boutique. */
const articlesDe = (meuble, parId) => meuble.articles.map((id) => parId.get(id)).filter(Boolean);

// ---------------------------------------------------------------- Le nom de la marque, sur le mur du fond

function enseigne(nom, couleurMur) {
  const largeur = 6, hauteur = 0.5;
  const toile = document.createElement('canvas');
  toile.width = 1536;
  toile.height = 128;
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const clair = new THREE.Color(couleurMur).getHSL({}).l < 0.45; // mur sombre : on écrit en clair
  const ecrire = () => {
    const crayon = toile.getContext('2d');
    crayon.clearRect(0, 0, toile.width, toile.height);
    crayon.font = '600 84px Lexend, system-ui, -apple-system, "Segoe UI", sans-serif';
    crayon.textAlign = 'center';
    crayon.textBaseline = 'middle';
    if ('letterSpacing' in crayon) crayon.letterSpacing = '10px';
    crayon.fillStyle = clair ? '#f3ede2' : '#181d30';
    crayon.fillText(nom.toUpperCase(), toile.width / 2, 68, toile.width - 60);
    texture.needsUpdate = true;
  };
  ecrire();
  document.fonts?.load('600 84px Lexend').then(ecrire, () => {});
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(largeur, hauteur), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  plan.position.set(0, 2.76, -P / 2 + 0.012);
  plan.name = 'enseigne';
  return plan;
}

// ---------------------------------------------------------------- La boutique meublée

/**
 * La pièce, ses meubles et ses articles. `articles` : ceux de la boutique (id, forme, couleur).
 * `plafond: false` pour la regarder d'en haut. Chaque meuble est un groupe nommé comme son identifiant.
 */
export function meubler(kit, amenagement, articles, { plafond = true, nom = '' } = {}) {
  const racine = new THREE.Group();
  racine.add(kit.piece('piece'));
  if (plafond) racine.add(kit.piece('plafond'));
  if (nom) racine.add(enseigne(nom, kit.mur));
  const parId = new Map(articles.map((a) => [a.id, a]));
  for (const meuble of amenagement.meubles) {
    if (!kit.a(meuble.type)) continue;
    const groupe = new THREE.Group();
    groupe.name = meuble.id;
    groupe.position.set(meuble.x, 0, meuble.z);
    groupe.rotation.y = meuble.tour * QUART;
    groupe.add(kit.piece(meuble.type));
    for (const objet of disposition(meuble, articlesDe(meuble, parId), kit.id).objets) {
      if (!objet.photo && !kit.a(objet.piece)) continue;
      const piece = objet.photo ? carton(objet.photo) : kit.piece(objet.piece, objet.couleur);
      const pose = new THREE.Group(); // la pièce garde sa place d'origine dans son groupe
      pose.position.set(...objet.point);
      pose.rotation.y = objet.tour;
      if (objet.echelle) pose.scale.set(...objet.echelle);
      pose.add(piece);
      groupe.add(pose);
    }
    racine.add(groupe);
  }
  return racine;
}

/**
 * L'intérieur d'une boutique aménagée, pour la rue. Renvoie la même chose que `construireGalerie` (src/galerie.js),
 * plus `accueil` : où se tient la personne qui tient la boutique.
 * Les volumes qui arrêtent la marche et ceux où l'on clique sont posés tout de suite, d'après le plan ;
 * les meubles arrivent avec le modèle.
 */
export function construireAmenagement(outils, boutique, { surPret } = {}) {
  const { volume } = outils;
  const amenagement = boutique.amenagement;
  const groupe = new THREE.Group();
  const articles = [...boutique.produits, ...(boutique.reserve ?? [])];
  const parId = new Map(articles.map((a) => [a.id, a]));
  const controle = verifier(amenagement);

  const murs = [
    volume(groupe, L + 0.4, H, 0.2, 0, H / 2, -P / 2 - 0.1),
    volume(groupe, 0.2, H, P, -L / 2 - 0.1, H / 2, 0),
    volume(groupe, 0.2, H, P, L / 2 + 0.1, H / 2, 0),
  ];
  const ecrans = [...murs, volume(groupe, L + 0.6, 0.6, P + 0.6, 0, H + 0.3, 0)];
  const obstacles = [];
  const ancres = {};
  const cibles = [];

  for (const meuble of amenagement.meubles) {
    const modele = MEUBLES[meuble.type];
    if (!modele.auSol) {
      const [x0, z0, x1, z1] = emprise(meuble);
      const h = hauteurDe(meuble.type);
      const boite = volume(groupe, x1 - x0, h, z1 - z0, (x0 + x1) / 2, h / 2, (z0 + z1) / 2);
      obstacles.push(boite);
      if (modele.haut) ecrans.push(boite);
    }
    const exposes = articlesDe(meuble, parId);
    const { zones } = disposition(meuble, exposes, amenagement.kit);
    zones.forEach((zone, n) => {
      const article = exposes[n];
      const boite = boiteDansLaSalle(meuble, zone);
      const cible = volume(groupe, ...boite);
      cible.userData.produitId = article.id;
      cibles.push(cible);
      if (ancres[article.id]) return; // exposé sur plusieurs meubles : le repère va sur le premier
      const [, , , x, , z] = boite;
      const [px, pz] = controle.postes[meuble.id] ?? [x, z];
      ancres[article.id] = {
        position: new THREE.Vector3(x, zone.max.y + 0.2, z),
        regard: new THREE.Vector3(x, (zone.min.y + zone.max.y) / 2, z),
        poste: new THREE.Vector3(px, 0, pz),
      };
    });
  }

  // La personne qui tient la boutique : devant son comptoir, tournée vers l'entrée si on peut se placer face à elle.
  const [vx, vz] = vendeurDe(amenagement);
  const comptoir = amenagement.meubles.find((m) => m.type === 'comptoir');
  const [dx, dz] = comptoir ? devantDe(comptoir) : [0, 1];
  const versEntree = Math.hypot(-vx, P / 2 - 0.6 - vz);
  const essais = [
    [vx + (-vx / versEntree) * 1.5, vz + ((P / 2 - 0.6 - vz) / versEntree) * 1.5],
    [vx + dx * 1.5, vz + dz * 1.5],
  ];
  let face = null;
  for (const [x, z] of essais) face ??= controle.approcher(x, z, 0.35);
  face ??= controle.approcher(vx, vz, 2.5) ?? essais[0];
  const accueil = { x: vx, z: vz, versX: face[0], versZ: face[1], distance: Math.max(1, Math.hypot(face[0] - vx, face[1] - vz)) };

  // En attendant le modèle : la pièce nue, dans la couleur des murs.
  const coque = new THREE.BoxGeometry(L, H, P);
  coque.setIndex([...coque.index.array].filter((_, i) => i < 24 || i >= 30)); // sans la face côté rue
  const attente = new THREE.Mesh(coque, new THREE.MeshBasicMaterial({ color: boutique.mur ?? '#e9e4da', side: THREE.BackSide }));
  attente.position.y = H / 2;
  groupe.add(attente);

  chargerKit(amenagement.kit).then((kit) => {
    const interieur = meubler(kit, amenagement, articles, { nom: boutique.nom });
    interieur.position.y = 0.004; // juste au-dessus des pavés de la rue, pour que les deux sols ne se mélangent pas
    groupe.remove(attente);
    attente.geometry.dispose();
    attente.material.dispose();
    groupe.add(interieur);
    surPret?.();
  }).catch((erreur) => {
    // La pièce nue reste affichée : la boutique reste visitable, et ses articles sont dans la vue classique.
    console.error(`Boutique ${boutique.nom} : le mobilier n'a pas pu être chargé.`, erreur);
  });

  return { groupe, obstacles, ecrans, murs, ancres, cibles, accueil };
}
