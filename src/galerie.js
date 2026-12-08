import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PIECE } from './boutique.js';
import PLANS from './plans.json';

// Intérieur d'une boutique fabriqué dans Blender (voir blender/boutique.py) : la pièce, le mobilier,
// les articles, et la lumière, calculée là-bas une fois pour toutes. Le site charge le modèle et l'image de lumière.
// Tout ce qui est propre à la marque (nom ou logo, couleurs, articles) est dans le modèle et dans produits.js.
//
// plans.json est écrit par Blender en même temps que le modèle. Pour chaque boutique :
// - articles : cible = zone cliquable (largeur, hauteur, profondeur, x, y, z), ancre = où poser le repère,
//   regard = ce que la caméra vise, poste = où le personnage se place pour regarder ;
// - meubles : ce qui gêne la marche (largeur, hauteur, profondeur, x, y, z), le dernier champ dit si la caméra s'y arrête aussi.
//
// Repère local, comme les autres boutiques : sol centré sur l'origine, façade du côté +z.

export function construireGalerie(kit, boutique, { leger, surPret }) {
  const { volume } = kit;
  const { largeur: L, profondeur: P, hauteur: H } = PIECE;
  const plan = PLANS[boutique.id];
  const groupe = new THREE.Group();

  const murs = [
    volume(groupe, L + 0.4, H, 0.2, 0, H / 2, -P / 2 - 0.1),
    volume(groupe, 0.2, H, P, -L / 2 - 0.1, H / 2, 0),
    volume(groupe, 0.2, H, P, L / 2 + 0.1, H / 2, 0),
  ];
  const ecrans = [...murs, volume(groupe, L + 0.6, 0.6, P + 0.6, 0, H + 0.3, 0)];
  const obstacles = [];
  for (const [l, h, p, x, y, z, arreteCamera] of plan.meubles) {
    const meuble = volume(groupe, l, h, p, x, y, z);
    obstacles.push(meuble);
    if (arreteCamera) ecrans.push(meuble);
  }

  const ancres = {};
  const cibles = [];
  for (const produit of boutique.produits) {
    const lieu = plan.articles[produit.id];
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

  // L'image de lumière : la même pour le décor et pour les articles, qui la lisent
  // avec leur second jeu de coordonnées (le premier porte leur photo).
  const chargerLumiere = async (taille) => {
    const decor = await new THREE.TextureLoader().loadAsync(`${dossier}lumiere-${taille}.webp`);
    decor.flipY = false; // même sens que les coordonnées du modèle
    decor.colorSpace = THREE.SRGBColorSpace;
    decor.anisotropy = kit.anisotropie;
    const articles = decor.clone();
    articles.channel = 1;
    articles.needsUpdate = true;
    return { decor, articles };
  };

  const eclaires = { decor: [], articles: [] }; // les matières qui portent l'image de lumière
  const poser = (lumiere) => {
    for (const matiere of eclaires.decor) matiere.map = lumiere.decor;
    for (const matiere of eclaires.articles) matiere.lightMap = lumiere.articles;
    surPret?.();
  };

  let petite = null;   // image légère, toujours en mémoire
  let grande = null;   // image fine, seulement pendant qu'on est dans la boutique
  let dedans = false;

  // Quatre grandes images ne tiendraient pas en mémoire : la fine n'est chargée que pour la boutique où l'on se trouve.
  async function preciser(oui) {
    if (leger || oui === dedans) return;
    dedans = oui;
    if (!petite) return; // le modèle n'est pas encore là : ce sera fait à son arrivée
    if (!oui) {
      poser(petite);
      grande?.decor.dispose();
      grande?.articles.dispose();
      grande = null;
      return;
    }
    try {
      const image = await chargerLumiere('grande');
      if (!dedans || grande) {
        // On est ressorti entre-temps, ou l'image est arrivée deux fois.
        image.decor.dispose();
        image.articles.dispose();
        return;
      }
      grande = image;
      poser(grande);
    } catch {
      // Sans l'image fine, la boutique garde l'image légère.
    }
  }

  Promise.all([new GLTFLoader().loadAsync(`${dossier}boutique.glb`), chargerLumiere('petite')]).then(([modele, lumiere]) => {
    petite = lumiere;
    // La lumière étant déjà dans l'image, ces matières s'affichent telles quelles, sans éclairage du site.
    const cuit = { toneMapped: false };
    modele.scene.traverse((objet) => {
      if (!objet.isMesh) return;
      const origine = objet.material;
      const nom = origine.name;
      // Certaines matières portent leur couleur à la fin de leur nom : vêtements teints, textes.
      const couleur = nom.match(/#[0-9a-f]{6}$/i)?.[0];
      if (origine.map) origine.map.anisotropy = kit.anisotropie;
      if (nom === 'decor') {
        objet.material = new THREE.MeshBasicMaterial({ map: lumiere.decor, ...cuit });
        eclaires.decor.push(objet.material);
      } else if (nom.startsWith('photo') || nom.startsWith('tirage')) {
        objet.material = new THREE.MeshBasicMaterial({
          map: origine.map, color: couleur ?? '#ffffff', lightMap: lumiere.articles, lightMapIntensity: Math.PI, ...cuit,
          // Articles découpés selon leur photo : les deux faces s'affichent, sinon on verrait au travers sur les bords.
          ...(nom.startsWith('photo') ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}),
        });
        eclaires.articles.push(objet.material);
      } else if (nom.startsWith('logo')) {
        objet.material = new THREE.MeshBasicMaterial({ map: origine.map, transparent: true, depthWrite: false, ...cuit });
      } else if (nom.startsWith('texte')) {
        objet.material = new THREE.MeshBasicMaterial({ color: couleur ?? '#161616', ...cuit });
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
    if (dedans) {
      // On est entré avant l'arrivée du modèle.
      dedans = false;
      preciser(true);
    }
  }).catch((erreur) => {
    // La pièce nue reste affichée : la boutique reste visitable, et ses articles sont dans la vue classique.
    console.error(`Boutique ${boutique.nom} : le modèle n'a pas pu être chargé.`, erreur);
  });

  return { groupe, obstacles, ecrans, murs, ancres, cibles, preciser };
}
