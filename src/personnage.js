import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { DESSIN } from './dessin.js';
import { creerPersonnageDessin } from './personnage-dessin.js';

// Les personnages : de vrais humains habillés (bibliothèque Microsoft Rocketbox, licence MIT), avec leurs animations
// toutes faites (repos, marche, course, parole, assis), et un fauteuil roulant pour la posture « en fauteuil »
// (Poly Haven, CC0). Les fichiers sont préparés par blender/humains.py et blender/fauteuil.py.
// Un personnage regarde vers +z dans son repère ; sa gauche est du côté des x positifs.
//
// `personne` : le nom d'un fichier de public/personnage/personnes (« femme-08 », « homme-16 »...).
// Toutes les personnes ont le même squelette : les animations vont à chacune, en version féminine ou masculine.

const ASSISE = { y: 0.06, z: 0 }; // en fauteuil : de combien on remonte et avance le corps pour le poser sur le siège
const RAYON_ROUE = 0.337;         // grandes roues du fauteuil
const DEMI_VOIE = 0.37;           // distance d'une grande roue au milieu du fauteuil
const TOUR = Math.PI * 2;

const DOSSIER = `${import.meta.env.BASE_URL}personnage/`;
let chargeur = null;
const fichiers = {};
function charger(nom) {
  if (!chargeur) chargeur = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`));
  fichiers[nom] ??= chargeur.loadAsync(`${DOSSIER}${nom}.glb`);
  return fichiers[nom];
}

// Les mesures relevées par blender/humains.py : taille de chaque personne, durée et cadence de chaque animation.
let reglages = null;
const lireReglages = () => (reglages ??= fetch(`${DOSSIER}animations/reglages.json`).then((reponse) => reponse.json()));

// Une animation, prête à servir : on ne garde que les rotations des os, plus la position du bassin et de la racine,
// pour que chaque personne garde ses proportions. Les trajets sont remis sur place : c'est le site qui déplace.
const animations = {};
function chargerAnimation(genre, nom) {
  animations[`${genre}-${nom}`] ??= charger(`animations/${genre}-${nom}`).then((fichier) => {
    const pistes = [];
    for (const piste of fichier.animations[0].tracks) {
      const [os, propriete] = piste.name.split('.');
      if (propriete === 'quaternion') pistes.push(piste);
      if (propriete !== 'position' || (os !== 'Bip01' && os !== 'Bip01_Pelvis')) continue;
      const copie = piste.clone();
      const { times: temps, values: valeurs } = copie;
      const duree = temps.at(-1) - temps[0] || 1;
      const derive = [0, 1, 2].map((axe) => valeurs[valeurs.length - 3 + axe] - valeurs[axe]);
      for (let i = 0; i < temps.length; i += 1) {
        for (let axe = 0; axe < 3; axe += 1) valeurs[i * 3 + axe] -= derive[axe] * ((temps[i] - temps[0]) / duree);
      }
      if (os === 'Bip01') { // la racine : on la centre sur le personnage (x et z sont à l'horizontale)
        for (const axe of [0, 2]) {
          let somme = 0;
          for (let i = 0; i < temps.length; i += 1) somme += valeurs[i * 3 + axe];
          for (let i = 0; i < temps.length; i += 1) valeurs[i * 3 + axe] -= somme / temps.length;
        }
      }
      pistes.push(copie);
    }
    return new THREE.AnimationClip(nom, -1, pistes);
  });
  return animations[`${genre}-${nom}`];
}

// `ombrePortee` : faux pour un personnage qui ne se déplace pas (les vendeurs), qui garde seulement son ombre douce.
// `prevoir` : les animations à charger d'avance ; les autres arrivent quand on en a besoin.
// En style dessin, ce sont les personnages en aplats de personnage-dessin.js qui répondent, aux mêmes ordres.
export function creerPersonnage(kit, options = {}) {
  return DESSIN ? creerPersonnageDessin(kit, options) : creerPersonneReelle(kit, options);
}

function creerPersonneReelle(kit, { personne = 'homme-16', prevoir = ['repos', 'marche', 'course'], surPret, ombrePortee = true } = {}) {
  const groupe = new THREE.Group();
  const corps = new THREE.Group(); // la personne seule : c'est elle qu'on élargit avec la corpulence
  groupe.add(corps);

  // Ombre portée : un simple disque flou sous les pieds, puisque les ombres du décor sont fixes.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const halo = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  halo.addColorStop(0, 'rgba(30, 24, 18, 0.42)');
  halo.addColorStop(1, 'rgba(30, 24, 18, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);
  const ombre = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.0),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  ombre.rotation.x = -Math.PI / 2;
  ombre.position.y = 0.022;
  ombre.renderOrder = 1;
  ombre.name = 'ombre douce'; // le mode réaliste l'atténue quand il dessine la vraie ombre
  groupe.add(ombre);

  const ombrer = (objet) => {
    objet.castShadow = ombrePortee; // en mode réaliste, il porte son ombre au sol et sur lui-même
    objet.receiveShadow = ombrePortee;
  };

  // --- La personne et ses animations ---
  // Chaque animation joue en permanence ; on règle seulement son poids (sa part dans la pose) et l'instant où elle en est.
  let choisie = null;   // le nom de la personne demandée
  let genre = 'm';
  let modele = null;
  let mixer = null;
  let actions = {};
  let mesures = null;   // les réglages des animations de son genre
  let hauteur = 1.75;   // sa taille naturelle, en mètres
  let surelevation = 0; // écart entre la hauteur de son bassin et celle prévue par les animations
  let pose = { phase: 0, allure: 0, course: 0 };
  let horloge = 0;      // temps écoulé, pour les animations qui ne dépendent pas des pas
  let enParole = false;
  let parole = 0;       // 0 : au repos ; 1 : en train de parler
  let assis = false;
  let reglage = { taille: null, corpulence: 1 };

  function incarner(nom) {
    if (nom === choisie) return;
    choisie = nom;
    genre = nom.startsWith('femme') ? 'f' : 'm';
    Promise.all([charger(`personnes/${nom}`), lireReglages()]).then(([fichier, tous]) => {
      if (nom !== choisie) return; // on a changé d'avis entre-temps
      if (modele) {
        mixer.stopAllAction();
        corps.remove(modele);
      }
      modele = SkeletonUtils.clone(fichier.scene); // chaque personnage a son propre squelette
      modele.traverse((objet) => {
        if (!objet.isMesh) return;
        objet.frustumCulled = false; // un personnage qui bouge sort de la boîte calculée au repos : on l'affiche toujours
        ombrer(objet);
        // Cheveux et cils ajourés : découpés net plutôt que fondus, pour ne pas se mélanger au décor derrière eux.
        const matieres = [objet.material].flat().map((matiere) => {
          if (matiere.name !== 'opacity') return matiere;
          const copie = matiere.clone();
          Object.assign(copie, { transparent: false, alphaTest: 0.45, side: THREE.DoubleSide, depthWrite: true });
          return copie;
        });
        objet.material = Array.isArray(objet.material) ? matieres : matieres[0];
      });
      mesures = tous[genre];
      hauteur = tous.tailles[nom] ?? 1.75;
      surelevation = modele.getObjectByName('Bip01').position.y - mesures.repos.bassin;
      corps.add(modele);
      mixer = new THREE.AnimationMixer(modele);
      actions = {};
      mesurer();
      [...prevoir, ...(assis ? ['assis'] : []), ...(enParole ? ['parle'] : [])].forEach(apprendre);
    }).catch((erreur) => {
      // Sans le modèle, la visite reste possible : seule l'ombre marque la position.
      console.error("Le personnage n'a pas pu être chargé.", erreur);
    });
  }

  // Ajoute une animation à la personne en place.
  function apprendre(nom) {
    const pour = modele;
    if (!pour || nom in actions) return;
    actions[nom] = null; // demandée, pas encore arrivée
    chargerAnimation(genre, nom).then((clip) => {
      if (pour !== modele) return;
      // On écarte les os que cette personne n'a pas.
      const propre = new THREE.AnimationClip(nom, clip.duration, clip.tracks.filter((piste) => pour.getObjectByName(piste.name.split('.')[0])));
      actions[nom] = mixer.clipAction(propre);
      actions[nom].play();
      poser();
      surPret?.();
    }).catch((erreur) => console.error(`L'animation « ${nom} » n'a pas pu être chargée.`, erreur));
  }

  // Applique la pose du moment.
  function poser() {
    if (!mixer) return;
    const { phase, allure, course } = pose;
    const debout = assis && actions.assis ? 0 : 1;
    const parlant = actions.parle ? parole : 0;
    const poids = {
      marche: debout * allure * (1 - course),
      course: debout * allure * course,
      repos: debout * (1 - allure) * (1 - parlant),
      parle: debout * (1 - allure) * parlant,
      assis: 1 - debout,
    };
    // Sans l'animation de marche ou de course, celle qui est là prend sa part.
    if (!actions.course) poids.marche += poids.course;
    if (!actions.marche) poids.repos += poids.marche;
    // Un cycle de marche = deux pas. `phase` avance de pi à chaque pas : les pieds suivent la distance parcourue.
    const cycle = phase / TOUR;
    for (const [nom, action] of Object.entries(actions)) {
      if (!action) continue;
      const duree = action.getClip().duration;
      action.setEffectiveWeight(poids[nom] ?? 0);
      // Marche et course partent toutes deux du pas gauche, pour se fondre l'une dans l'autre.
      const instant = nom === 'marche' || nom === 'course' ? (cycle + mesures[nom].pasGauche) * duree : horloge;
      action.time = ((instant % duree) + duree) % duree;
    }
    mixer.update(0);
  }

  // Pose de marche, donnée par les contrôles. `phase` avance avec la distance parcourue, `allure` va de 0 (immobile)
  // à 1 (en mouvement), `course` de 0 (marche) à 1 (course). La pose est appliquée par `actualiser`.
  function animer(phase, allure, course = 0) {
    pose = { phase, allure, course };
  }

  // --- Le fauteuil roulant ---
  let fauteuil = null;
  let roues = null;
  const derniere = { x: 0, z: 0, cap: 0, connue: false };

  function asseoir(oui) {
    assis = oui;
    ombre.scale.setScalar(oui ? 1.5 : 1);
    if (fauteuil) fauteuil.visible = oui;
    if (!oui) return;
    apprendre('assis');
    if (fauteuil) return;
    fauteuil = new THREE.Group(); // réservé tout de suite : le modèle n'est demandé qu'une fois
    groupe.add(fauteuil);
    charger('fauteuil').then((fichier) => {
      const copie = fichier.scene.clone();
      copie.traverse((objet) => { if (objet.isMesh) ombrer(objet); });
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
    const echelle = reglage.taille ? Math.min(1.2, Math.max(0.8, reglage.taille / 100 / hauteur)) : 1;
    groupe.scale.setScalar(echelle);
    corps.scale.set(reglage.corpulence, 1, reglage.corpulence);
    const posee = assis && actions.assis;
    corps.position.set(0, surelevation + (posee ? ASSISE.y : 0), posee ? ASSISE.z : 0);
  }

  /** À appeler à chaque image dessinée : fait vivre les animations. */
  function actualiser(dt) {
    horloge += dt;
    parole = THREE.MathUtils.damp(parole, enParole ? 1 : 0, 5, dt);
    rouler();
    mesurer();
    poser();
  }

  // Règle le personnage d'après l'avatar de la page d'arrivée : la personne, sa taille en centimètres,
  // sa corpulence (largeur et épaisseur) et sa posture (« debout » ou « fauteuil »).
  function habiller({ personne: nom, taille = null, corpulence = 1, posture = 'debout' } = {}) {
    reglage = { taille, corpulence };
    asseoir(posture === 'fauteuil');
    if (nom) incarner(nom);
    mesurer();
    poser();
  }

  incarner(personne);

  return {
    groupe, animer, actualiser, habiller,
    /** Passe du repos à la parole, et retour (les vendeurs, pendant une discussion). */
    parler(oui) {
      enParole = oui;
      if (oui) apprendre('parle');
    },
  };
}
