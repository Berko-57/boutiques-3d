import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// Le personnage est fabriqué dans Blender (voir blender/personnage.py) : un corps, des vêtements à part, un squelette.
// Ici, on le charge, on lui donne ses couleurs et on le fait marcher en tournant ses os.
// Il regarde vers +z dans son repère ; sa gauche est du côté des x positifs.
// `tenue` : une matière par pièce (peau, cheveux, haut, bas, chaussures, semelle), pour pouvoir l'habiller.

const BAISSE = THREE.MathUtils.degToRad(32); // dans le modèle, les bras sont écartés du corps : on les rabat de cet angle
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function creerPersonnage(kit, { surPret } = {}) {
  const { matiere } = kit;
  const groupe = new THREE.Group();
  const tenue = {
    peau: matiere('#e2c4a6', { roughness: 0.8 }).clone(),
    cheveux: matiere('#3b2f28', { roughness: 0.9 }).clone(),
    haut: matiere('#f1ece2', { roughness: 0.95 }).clone(),
    bas: matiere('#2c3242', { roughness: 0.95 }).clone(),
    chaussures: matiere('#f6f3ec', { roughness: 0.7 }).clone(),
    semelle: matiere('#fbfaf6', { roughness: 0.6 }).clone(),
  };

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

  // Les os, par nom. Pour chacun : l'os, sa rotation au repos, et son orientation au repos dans le repère du personnage.
  const os = {};
  let hauteurBassin = 0;
  let pose = { phase: 0, allure: 0, course: 0 };

  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  new GLTFLoader().setDRACOLoader(draco).loadAsync(`${import.meta.env.BASE_URL}personnage/personnage.glb`).then((modele) => {
    modele.scene.updateMatrixWorld(true);
    modele.scene.traverse((objet) => {
      if (objet.isBone) {
        const monde = objet.getWorldQuaternion(new THREE.Quaternion());
        os[objet.name] = { objet, repos: objet.quaternion.clone(), monde, inverse: monde.clone().invert() };
      }
      if (objet.isMesh) {
        const origine = objet.material;
        if (tenue[origine.name]) objet.material = tenue[origine.name];
        origine.dispose();
        // Un personnage qui bouge sort de la boîte calculée au repos : on l'affiche toujours.
        objet.frustumCulled = false;
        // En mode réaliste, il porte son ombre au sol et sur lui-même.
        objet.castShadow = true;
        objet.receiveShadow = true;
      }
    });
    hauteurBassin = os.bassin.objet.position.y;
    groupe.add(modele.scene);
    draco.dispose();
    animer(pose.phase, pose.allure, pose.course);
    surPret?.();
  }).catch((erreur) => {
    // Sans le modèle, la visite reste possible : seule l'ombre marque la position.
    console.error("Le personnage n'a pas pu être chargé.", erreur);
  });

  // Tourne un os d'une rotation donnée dans le repère du personnage (et dans celui de son parent, s'il a tourné).
  const quaternion = new THREE.Quaternion();
  const tourner = (nom, rotation) => {
    const un = os[nom];
    un.objet.quaternion.copy(un.repos).multiply(quaternion.copy(un.inverse).multiply(rotation).multiply(un.monde));
  };
  const rotation = new THREE.Quaternion();
  const autre = new THREE.Quaternion();
  const baisse = new THREE.Quaternion();
  const releve = new THREE.Quaternion();

  // Pose de marche. `phase` avance avec la distance parcourue, `allure` va de 0 (immobile) à 1 (marche),
  // `course` de 0 (marche) à 1 (course) : gestes plus amples, coudes pliés, buste penché.
  function animer(phase, allure, course = 0) {
    pose = { phase, allure, course };
    if (!os.bassin) return; // le modèle n'est pas encore là
    const s = Math.sin(phase), c = Math.cos(phase);
    // Autour de x, un angle positif envoie le pied ou la main vers l'arrière.
    for (const [lettre, cote] of [['G', 1], ['D', -1]]) {
      const pas = cote * s;
      baisse.setFromAxisAngle(Z, -cote * BAISSE);
      releve.copy(baisse).invert();
      tourner(`cuisse${lettre}`, rotation.setFromAxisAngle(X, (-pas * (0.48 + 0.3 * course) - 0.12 * course) * allure));
      tourner(`tibia${lettre}`, rotation.setFromAxisAngle(X, Math.max(0, cote * c) * (0.8 + 0.8 * course) * allure + 0.04 + 0.12 * course * allure));
      tourner(`bras${lettre}`, rotation.setFromAxisAngle(X, pas * (0.34 + 0.5 * course) * allure).multiply(baisse));
      const coude = -(0.1 + (0.22 + Math.max(0, -pas) * 0.25 + 1.1 * course) * allure);
      tourner(`avantBras${lettre}`, rotation.copy(releve).multiply(autre.setFromAxisAngle(X, coude)).multiply(baisse));
    }
    tourner('bassin', rotation.setFromAxisAngle(Y, -s * (0.07 + 0.05 * course) * allure));
    tourner('colonne', rotation.setFromAxisAngle(Y, s * (0.12 + 0.08 * course) * allure).multiply(autre.setFromAxisAngle(X, (0.05 + 0.2 * course) * allure)));
    os.bassin.objet.position.y = hauteurBassin + Math.abs(c) * (0.022 + 0.04 * course) * allure;
  }

  // Habille le personnage d'après l'avatar réglé sur la page d'arrivée : couleurs de la tenue et de la peau,
  // taille (170 cm = taille du modèle) et corpulence (largeur et épaisseur).
  function habiller({ couleurs, taille = 170, corpulence = 1 } = {}) {
    for (const [partie, couleur] of Object.entries(couleurs ?? {})) tenue[partie]?.color.set(couleur);
    const echelle = Math.min(1.3, Math.max(0.65, taille / 170));
    groupe.scale.set(echelle * corpulence, echelle, echelle * corpulence);
  }

  return { groupe, tenue, animer, habiller };
}
