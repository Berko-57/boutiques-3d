import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Les personnages du style dessin : des silhouettes en aplats de couleur (modèles de Quaternius, domaine public,
// voir blender/sources/personnages-dessin/SOURCES.txt). Tous ont le même squelette et quatre animations :
// repos, marche, course, salut. Ils répondent aux mêmes ordres que les personnes de personnage.js.
//
// Leurs vêtements sont des matières d'une seule couleur : on peut les reteindre. Les personnes des boutiques ont des
// couleurs fixes (voir TENUES). Le visiteur, lui, choisit sa peau et sa tenue : `habiller({ couleurs })` les applique
// à ce qu'il porte, d'après la partie du corps (voir roleDe).
// Assis en fauteuil, les jambes et les bras sont placés par le code : ces modèles n'ont pas d'animation assise.

const DOSSIER = `${import.meta.env.BASE_URL}personnage/`;
const TOUR = Math.PI * 2;
const RAYON_ROUE = 0.337;   // grandes roues du fauteuil
const DEMI_VOIE = 0.37;     // distance d'une grande roue au milieu du fauteuil
const SIEGE = 0.53;         // hauteur des hanches une fois assis, en mètres
const CLIPS = { repos: 'Idle', marche: 'Walk', course: 'Run', salut: 'Wave' };

// Qui est qui. La clé est le nom demandé par le reste du site (le même que pour les personnes réalistes).
// `modele` : un fichier de public/personnage/dessin. `taille` : sa taille naturelle, en mètres.
// `teintes` : nom d'une matière du modèle → nouvelle couleur.
const TENUES = {
  // Le visiteur, selon la morphologie choisie. Ses couleurs viennent de son avatar (voir src/avatar-3d.js).
  'femme-08': { modele: 'femme-veste', taille: 1.66, teintes: {} },
  'homme-16': { modele: 'homme-tee', taille: 1.76, teintes: {} },
  'homme-09': { modele: 'homme-sweat', taille: 1.72, teintes: {} },
  // Les personnes qui tiennent les boutiques, aux couleurs de leur enseigne.
  'homme-12': { modele: 'homme-sweat', taille: 1.78, teintes: { Purple: '#2f3035', LightBlue: '#b9c2ad' } },
  'femme-14': { modele: 'femme-robe', taille: 1.66, teintes: { LimeGreen: '#a34d3f', Gold: '#f5ece6' } },
  'homme-02': { modele: 'homme-tee', taille: 1.8, teintes: { LightBrown: '#1f2a44', White: '#d9bd86' } },
  'homme-05': { modele: 'homme-crete', taille: 1.74, teintes: {} },
};
const PAR_DEFAUT = { modele: 'homme-sweat', taille: 1.72, teintes: {} };

// Ce qu'une matière habille : la peau, les cheveux, le haut, le bas ou les chaussures. Les modèles sont découpés en
// quatre parties (Head, Body, Legs, Feet) ; les sourcils, les yeux et les semelles gardent leur couleur.
function roleDe(objet) {
  const partie = `${objet.name} ${objet.parent?.name ?? ''}`;
  const nom = objet.material.name;
  if (nom === 'Skin') return 'peau';
  if (nom === 'Skin_Darker') return 'peau-ombre';
  if (partie.includes('Head')) return nom === 'Hair' || nom === 'Hair_Blond' ? 'cheveux' : null;
  if (partie.includes('Body')) return 'haut';
  if (partie.includes('Legs')) return 'bas';
  if (partie.includes('Feet')) return nom === 'White' ? null : 'chaussures';
  return null;
}

let chargeur = null;
const fichiers = {};
function charger(chemin) {
  chargeur ??= new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`)); // le fauteuil est compressé
  fichiers[chemin] ??= chargeur.loadAsync(`${DOSSIER}${chemin}.glb`);
  return fichiers[chemin];
}

const AVANT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const tourne = (angle) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), angle);

export function creerPersonnageDessin(kit, { personne = 'homme-09', surPret, ombrePortee = true } = {}) {
  const groupe = new THREE.Group();
  const corps = new THREE.Group(); // la personne seule : c'est elle qu'on élargit avec la corpulence
  groupe.add(corps);

  // Sous les pieds : un rond net, comme une ombre de dessin animé.
  const toile = document.createElement('canvas');
  toile.width = toile.height = 128;
  const crayon = toile.getContext('2d');
  crayon.fillStyle = 'rgba(64, 44, 150, 0.32)';
  crayon.beginPath();
  crayon.arc(64, 64, 25, 0, TOUR);
  crayon.fill();
  const image = new THREE.CanvasTexture(toile);
  image.colorSpace = THREE.SRGBColorSpace;
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: image, transparent: true, depthWrite: false }));
  ombre.rotation.x = -Math.PI / 2;
  ombre.position.y = 0.022;
  ombre.renderOrder = 1;
  ombre.name = 'ombre douce';
  groupe.add(ombre);

  let choisie = null;
  let tenue = PAR_DEFAUT;
  let modele = null;
  let mixer = null;
  let actions = {};
  let os = {};              // les os dont le code a besoin, par nom
  let debout = {};          // leur position et leur orientation au repos, dans le repère de la personne
  let hanches = 0.95;       // hauteur des hanches debout, en mètres
  let pose = { phase: 0, allure: 0, course: 0 };
  let horloge = 0;
  let salut = -1;           // instant où le salut a commencé ; -1 : pas de salut en cours
  let assis = false;
  let reglage = { taille: null, corpulence: 1 };
  let couleurs = null;      // { peau, haut, bas, chaussures, cheveux } choisis par le visiteur ; sinon les couleurs du modèle
  let teintables = [];      // les maillages qu'on peut reteindre : { objet, role, fixe, origine }

  // Orientation d'un objet dans le repère de la personne (et non dans celui de la rue).
  const racine = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const dansLeRepere = (objet, cible = new THREE.Quaternion()) => {
    modele.getWorldQuaternion(racine).invert();
    return cible.copy(racine).multiply(objet.getWorldQuaternion(q));
  };
  // Donne à un os une orientation exprimée dans le repère de la personne.
  const orienter = (bone, voulue) => {
    bone.quaternion.copy(dansLeRepere(bone.parent).invert()).multiply(voulue);
  };

  function incarner(nom) {
    if (nom === choisie) return;
    choisie = nom;
    tenue = TENUES[nom] ?? PAR_DEFAUT;
    charger(`dessin/${tenue.modele}`).then((fichier) => {
      if (nom !== choisie) return; // on a changé d'avis entre-temps
      if (modele) {
        mixer.stopAllAction();
        corps.remove(modele);
      }
      modele = SkeletonUtils.clone(fichier.scene); // chaque personnage a son propre squelette
      const copies = new Map();
      teintables = [];
      modele.traverse((objet) => {
        if (!objet.isMesh) return;
        objet.frustumCulled = false; // un personnage qui bouge sort de la boîte calculée au repos : on l'affiche toujours
        objet.castShadow = objet.receiveShadow = ombrePortee;
        const role = roleDe(objet);
        const fixe = tenue.teintes[objet.material.name] ?? null;
        if (!role && !fixe) return;
        // La matière est partagée entre tous les personnages du même modèle : celui-ci teint sa propre copie.
        const cle = `${role}|${objet.material.name}`;
        if (!copies.has(cle)) copies.set(cle, objet.material.clone());
        teintables.push({ objet, role, fixe, origine: objet.material.color.clone() });
        objet.material = copies.get(cle);
      });
      teindre();
      // Mise à sa taille : on mesure la personne debout, bras écartés.
      corps.add(modele);
      modele.scale.setScalar(1);
      modele.updateMatrixWorld(true);
      const boite = new THREE.Box3().setFromObject(modele, true);
      modele.scale.setScalar(tenue.taille / Math.max(0.01, boite.max.y - boite.min.y) * groupe.scale.y);
      groupe.updateMatrixWorld(true);
      // Les os que le code place lui-même quand la personne est assise, et leur pose debout.
      os = {};
      debout = {};
      for (const nomOs of ['UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR', 'FootL', 'FootR', 'UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR']) {
        const bone = modele.getObjectByName(nomOs);
        if (!bone) continue;
        os[nomOs] = bone;
        debout[nomOs] = {
          orientation: dansLeRepere(bone),
          position: corps.worldToLocal(bone.getWorldPosition(new THREE.Vector3())),
          local: bone.position.clone(),
        };
      }
      hanches = debout.UpperLegL?.position.y ?? 0.95;
      mixer = new THREE.AnimationMixer(modele);
      actions = {};
      for (const [role, nomClip] of Object.entries(CLIPS)) {
        const clip = THREE.AnimationClip.findByName(fichier.animations, nomClip);
        if (!clip) continue;
        actions[role] = mixer.clipAction(clip);
        actions[role].play();
      }
      mesurer();
      poser();
      surPret?.();
    }).catch((erreur) => {
      // Sans le modèle, la visite reste possible : seule l'ombre marque la position.
      console.error("Le personnage n'a pas pu être chargé.", erreur);
    });
  }

  // Met chaque partie à sa couleur : celle choisie par le visiteur, sinon celle de la tenue, sinon celle du modèle.
  // La matière en place peut être sa version dessin (voir dessin.js) : on teint celle que le maillage porte.
  function teindre() {
    for (const { objet, role, fixe, origine } of teintables) {
      const voulue = role === 'peau-ombre' ? couleurs?.peau : couleurs?.[role];
      const couleur = objet.material.color;
      if (voulue) couleur.set(voulue);
      else if (fixe) couleur.set(fixe);
      else couleur.copy(origine);
      if (voulue && role === 'peau-ombre') couleur.multiplyScalar(0.82);
    }
  }

  // Applique la pose du moment.
  function poser() {
    if (!mixer) return;
    const { phase, allure, course } = pose;
    const enMarche = assis ? 0 : allure;
    // Le salut : il monte vite, dure le temps du geste, et redescend.
    let salue = 0;
    if (salut >= 0 && actions.salut) {
      const duree = actions.salut.getClip().duration;
      const t = horloge - salut;
      if (t >= duree) salut = -1;
      else salue = Math.min(1, t / 0.25, (duree - t) / 0.3) * (1 - enMarche);
    }
    const poids = {
      marche: enMarche * (1 - course),
      course: enMarche * course,
      repos: (1 - enMarche) * (1 - salue),
      salut: salue,
    };
    // Un cycle de marche = deux pas. `phase` avance de pi à chaque pas : les pieds suivent la distance parcourue.
    const cycle = phase / TOUR;
    for (const [role, action] of Object.entries(actions)) {
      const duree = action.getClip().duration;
      action.setEffectiveWeight(poids[role] ?? 0);
      const instant = role === 'marche' || role === 'course' ? cycle * duree : role === 'salut' ? Math.max(0, horloge - salut) : horloge;
      action.time = ((instant % duree) + duree) % duree;
    }
    mixer.update(0);
    if (assis) installer();
  }

  // Assis : les cuisses à l'horizontale, les jambes à la verticale, les pieds sous les genoux, les mains sur les cuisses.
  const point = new THREE.Vector3();
  function installer() {
    for (const cote of ['L', 'R']) {
      const cuisse = os[`UpperLeg${cote}`], jambe = os[`LowerLeg${cote}`], pied = os[`Foot${cote}`];
      if (!cuisse || !jambe || !pied) return;
      const aPlat = AVANT.clone().multiply(debout[`UpperLeg${cote}`].orientation);
      orienter(cuisse, aPlat);
      orienter(jambe, debout[`LowerLeg${cote}`].orientation);
      const hanche = debout[`UpperLeg${cote}`].position, genou = debout[`LowerLeg${cote}`].position, cheville = debout[`Foot${cote}`].position;
      const longueurCuisse = hanche.distanceTo(genou), longueurJambe = genou.y - cheville.y;
      point.set(cheville.x, hanche.y - longueurJambe, hanche.z + longueurCuisse);
      pied.position.copy(pied.parent.worldToLocal(corps.localToWorld(point)));
      const bras = os[`UpperArm${cote}`], avantBras = os[`LowerArm${cote}`];
      if (!bras || !avantBras) continue;
      orienter(bras, tourne(-0.35).multiply(dansLeRepere(bras)));
      orienter(avantBras, tourne(-0.95).multiply(dansLeRepere(avantBras)));
    }
  }

  function animer(phase, allure, course = 0) {
    pose = { phase, allure, course };
  }

  // --- Le fauteuil roulant (le même que pour les personnes réalistes : Poly Haven, CC0) ---
  let fauteuil = null;
  let roues = null;
  const derniere = { x: 0, z: 0, cap: 0, connue: false };

  function asseoir(oui) {
    if (assis && !oui) {
      // De retour debout : les pieds reprennent la place que leur donne l'animation.
      for (const cote of ['L', 'R']) os[`Foot${cote}`]?.position.copy(debout[`Foot${cote}`].local);
    }
    assis = oui;
    ombre.scale.setScalar(oui ? 1.5 : 1);
    if (fauteuil) fauteuil.visible = oui;
    if (!oui || fauteuil) return;
    fauteuil = new THREE.Group(); // réservé tout de suite : le modèle n'est demandé qu'une fois
    groupe.add(fauteuil);
    charger('fauteuil').then((fichier) => {
      const copie = fichier.scene.clone();
      roues = { G: copie.getObjectByName('roueG'), D: copie.getObjectByName('roueD') };
      fauteuil.add(copie);
      surPret?.();
    }).catch((erreur) => console.error("Le fauteuil n'a pas pu être chargé.", erreur));
  }

  // Les grandes roues tournent de la distance parcourue ; dans un virage, celle de l'extérieur tourne plus.
  function rouler() {
    const { x, z } = groupe.position;
    const cap = groupe.rotation.y;
    if (derniere.connue && roues && assis) {
      const dx = x - derniere.x, dz = z - derniere.z;
      if (Math.hypot(dx, dz) < 1) { // au-delà, c'est un saut (arrivée dans le monde), pas un trajet
        const avance = (dx * Math.sin(cap) + dz * Math.cos(cap)) / groupe.scale.y;
        const virage = Math.atan2(Math.sin(cap - derniere.cap), Math.cos(cap - derniere.cap)) * DEMI_VOIE;
        roues.G.rotation.x += (avance - virage) / RAYON_ROUE;
        roues.D.rotation.x += (avance + virage) / RAYON_ROUE;
      }
    }
    Object.assign(derniere, { x, z, cap, connue: true });
  }

  // Taille et corpulence : la personne est mise à la taille demandée (dans une limite raisonnable), puis élargie.
  function mesurer() {
    const echelle = reglage.taille ? Math.min(1.2, Math.max(0.8, reglage.taille / 100 / tenue.taille)) : 1;
    groupe.scale.setScalar(echelle);
    corps.scale.set(reglage.corpulence, 1, reglage.corpulence);
    corps.position.y = assis ? SIEGE - hanches : 0;
  }

  /** À appeler à chaque image dessinée : fait vivre les animations. */
  function actualiser(dt) {
    horloge += dt;
    rouler();
    mesurer();
    poser();
  }

  function habiller({ personne: nom, taille = null, corpulence = 1, posture = 'debout', couleurs: choisies = null } = {}) {
    reglage = { taille, corpulence };
    couleurs = choisies;
    asseoir(posture === 'fauteuil');
    if (nom) incarner(nom);
    teindre();
    mesurer();
    poser();
  }

  incarner(personne);

  return {
    groupe, animer, actualiser, habiller,
    /** Au début d'une discussion, la personne salue de la main. */
    parler(oui) {
      if (oui) salut = horloge;
    },
  };
}
