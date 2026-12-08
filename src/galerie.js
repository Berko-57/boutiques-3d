import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PIECE } from './boutique.js';

// Style de boutique « Galerie » : l'intérieur est modélisé dans Blender (voir blender/boutique_sity.py)
// et sa lumière y est calculée une fois pour toutes. Le site charge le modèle et l'image de lumière.
// Tout ce qui est propre à la marque (logo, photos, articles) est dans le modèle et dans produits.js.
//
// Repère local, comme les autres boutiques : sol centré sur l'origine, façade du côté +z.

// Les trois emplacements du style, un par article.
// cible : zone cliquable (largeur, hauteur, profondeur, x, y, z) ; ancre : où poser le repère ;
// regard : ce que la caméra vise ; poste : où le personnage se place pour regarder.
const EMPLACEMENTS = {
  portant: { cible: [0.2, 0.86, 1.0, -4.9, 1.48, 1.15], ancre: [-4.88, 1.78, 0.7], regard: [-4.93, 1.45, 1.15], poste: [-2.9, 0, 1.15] },
  buffet: { cible: [0.36, 0.6, 2.1, 4.73, 1.22, -0.3], ancre: [4.7, 1.5, -0.3], regard: [4.73, 1.2, -0.3], poste: [2.9, 0, -0.3] },
  socle: { cible: [0.46, 0.45, 0.46, 2.05, 1.23, -3.25], ancre: [2.05, 1.46, -3.25], regard: [2.05, 1.14, -3.25], poste: [2.05, 0, -2.2] },
};

// Ce qui gêne la marche : largeur, hauteur, profondeur, x, y, z. Le dernier champ dit si la caméra doit aussi s'y arrêter.
const MEUBLES = [
  [0.9, 1.9, 3.1, -4.55, 0.95, -1.3, false],   // banc bas et portant, mur gauche
  [2.5, 0.5, 0.65, -1.1, 0.25, -3.675, false], // banc du fond
  [1.35, 1.4, 1.0, 2.475, 0.7, -3.5, false],   // socle et valise
  [1.88, 2.4, 1.8, 4.06, 1.2, -3.1, true],     // cabine d'essayage
  [0.5, 0.9, 2.7, 4.75, 0.45, -0.3, false],    // buffet, mur droit
  [1.8, 0.8, 0.86, -0.4, 0.4, -0.5, false],    // table centrale
  [2.5, 1.0, 0.7, 3.75, 0.5, 2.85, false],     // comptoir
  [0.5, 1.5, 0.5, -4.3, 0.75, 3.2, false],     // plante
];

export function construireGalerie(kit, boutique, { leger, surPret }) {
  const { volume } = kit;
  const { largeur: L, profondeur: P, hauteur: H } = PIECE;
  const groupe = new THREE.Group();

  const murs = [
    volume(groupe, L + 0.4, H, 0.2, 0, H / 2, -P / 2 - 0.1),
    volume(groupe, 0.2, H, P, -L / 2 - 0.1, H / 2, 0),
    volume(groupe, 0.2, H, P, L / 2 + 0.1, H / 2, 0),
  ];
  const ecrans = [...murs, volume(groupe, L + 0.6, 0.6, P + 0.6, 0, H + 0.3, 0)];
  const obstacles = [];
  for (const [l, h, p, x, y, z, arreteCamera] of MEUBLES) {
    const meuble = volume(groupe, l, h, p, x, y, z);
    obstacles.push(meuble);
    if (arreteCamera) ecrans.push(meuble);
  }

  const ancres = {};
  const cibles = [];
  for (const produit of boutique.produits) {
    const lieu = EMPLACEMENTS[produit.emplacement];
    const cible = volume(groupe, ...lieu.cible);
    cible.userData.produitId = produit.id;
    cibles.push(cible);
    ancres[produit.id] = {
      position: new THREE.Vector3(...lieu.ancre),
      regard: new THREE.Vector3(...lieu.regard),
      poste: new THREE.Vector3(...lieu.poste),
    };
  }

  // En attendant le modèle : la pièce nue, dans la couleur des murs.
  const coque = new THREE.BoxGeometry(L, H, P);
  coque.setIndex([...coque.index.array].filter((_, i) => i < 24 || i >= 30)); // sans la face côté rue
  const attente = new THREE.Mesh(coque, new THREE.MeshBasicMaterial({ color: boutique.mur, side: THREE.BackSide }));
  attente.position.y = H / 2;
  groupe.add(attente);

  const dossier = import.meta.env.BASE_URL + boutique.dossier;
  Promise.all([
    new GLTFLoader().loadAsync(`${dossier}boutique.glb`),
    new THREE.TextureLoader().loadAsync(`${dossier}lumiere-${leger ? 'petite' : 'grande'}.webp`),
  ]).then(([modele, lumiere]) => {
    lumiere.flipY = false; // même sens que les coordonnées du modèle
    lumiere.colorSpace = THREE.SRGBColorSpace;
    lumiere.anisotropy = kit.anisotropie;
    // Sur les articles, la lumière utilise le second jeu de coordonnées : le premier porte leur photo.
    const lumiereArticles = lumiere.clone();
    lumiereArticles.channel = 1;
    lumiereArticles.needsUpdate = true;

    // La lumière étant déjà dans l'image, ces matières s'affichent telles quelles, sans éclairage du site.
    const cuit = { toneMapped: false };
    modele.scene.traverse((objet) => {
      if (!objet.isMesh) return;
      const origine = objet.material;
      const nom = origine.name;
      if (origine.map) origine.map.anisotropy = kit.anisotropie;
      if (nom === 'decor') {
        objet.material = new THREE.MeshBasicMaterial({ map: lumiere, ...cuit });
      } else if (nom.startsWith('photo') || nom.startsWith('tirage')) {
        objet.material = new THREE.MeshBasicMaterial({
          map: origine.map, lightMap: lumiereArticles, lightMapIntensity: Math.PI, ...cuit,
          // Articles découpés selon leur photo : les deux faces s'affichent, sinon on verrait au travers sur les bords.
          ...(nom.startsWith('photo') ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}),
        });
      } else if (nom.startsWith('logo')) {
        objet.material = new THREE.MeshBasicMaterial({ map: origine.map, transparent: true, depthWrite: false, ...cuit });
      } else if (nom === 'texte') {
        objet.material = new THREE.MeshBasicMaterial({ color: '#161616', ...cuit });
      } else if (nom === 'verre') {
        objet.material = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.14, depthWrite: false, ...cuit });
        objet.renderOrder = 1;
      } else if (nom === 'miroir') {
        objet.material = new THREE.MeshBasicMaterial({ map: kit.miroir });
      }
      origine.dispose();
    });

    groupe.remove(attente);
    attente.geometry.dispose();
    attente.material.dispose();
    modele.scene.position.y = 0.004; // juste au-dessus des pavés de la rue, pour que les deux sols ne se mélangent pas
    groupe.add(modele.scene);
    surPret?.();
  }).catch((erreur) => {
    // La pièce nue reste affichée : la boutique reste visitable, et ses articles sont dans la vue classique.
    console.error(`Boutique ${boutique.nom} : le modèle n'a pas pu être chargé.`, erreur);
  });

  return { groupe, obstacles, ecrans, murs, ancres, cibles };
}
