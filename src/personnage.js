import * as THREE from 'three';

// Mannequin stylisé, construit en formes simples. Il regarde vers +z dans son repère.
// Les parties du corps sont rangées par tenue (`haut`, `bas`, `chaussures`) pour pouvoir l'habiller plus tard.
export function creerPersonnage(kit) {
  const { matiere, poser } = kit;
  const groupe = new THREE.Group();
  const tenue = {
    peau: matiere('#e2c4a6', { roughness: 0.8 }).clone(),
    cheveux: matiere('#3b2f28', { roughness: 0.9 }).clone(),
    haut: matiere('#f1ece2', { roughness: 0.95 }).clone(),
    bas: matiere('#2c3242', { roughness: 0.95 }).clone(),
    chaussures: matiere('#f6f3ec', { roughness: 0.7 }).clone(),
  };
  const sansOmbre = { projette: false, recoit: false };
  const capsule = (rayon, longueurCorps) => new THREE.CapsuleGeometry(rayon, longueurCorps, 4, 12);

  // Bassin, buste, tête
  const bassin = new THREE.Group();
  bassin.position.y = 0.92;
  groupe.add(bassin);
  poser(bassin, capsule(0.135, 0.1), tenue.bas, 0, 0, 0, sansOmbre).scale.set(1.15, 1, 0.78);
  poser(bassin, capsule(0.15, 0.3), tenue.haut, 0, 0.33, 0, sansOmbre).scale.set(1.12, 1, 0.72);
  poser(bassin, new THREE.CylinderGeometry(0.045, 0.05, 0.09, 12), tenue.peau, 0, 0.61, 0, sansOmbre);
  const tete = new THREE.Group();
  tete.position.set(0, 0.73, 0);
  bassin.add(tete);
  poser(tete, new THREE.SphereGeometry(0.105, 20, 16), tenue.peau, 0, 0, 0, sansOmbre).scale.set(0.95, 1.08, 1);
  const chevelure = poser(tete, new THREE.SphereGeometry(0.113, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), tenue.cheveux, 0, 0.012, -0.012, sansOmbre);
  chevelure.rotation.x = -0.35;

  // Bras : épaule, coude
  const bras = (cote) => {
    const epaule = new THREE.Group();
    epaule.position.set(cote * 0.215, 0.5, 0);
    epaule.rotation.z = cote * 0.07;
    bassin.add(epaule);
    poser(epaule, capsule(0.05, 0.2), tenue.haut, 0, -0.13, 0, sansOmbre);
    const coude = new THREE.Group();
    coude.position.y = -0.28;
    epaule.add(coude);
    poser(coude, capsule(0.042, 0.19), tenue.peau, 0, -0.12, 0, sansOmbre);
    poser(coude, new THREE.SphereGeometry(0.046, 12, 10), tenue.peau, 0, -0.27, 0, sansOmbre);
    return { epaule, coude };
  };

  // Jambes : hanche, genou
  const jambe = (cote) => {
    const hanche = new THREE.Group();
    hanche.position.set(cote * 0.09, 0.9, 0);
    groupe.add(hanche);
    poser(hanche, capsule(0.074, 0.3), tenue.bas, 0, -0.21, 0, sansOmbre);
    const genou = new THREE.Group();
    genou.position.y = -0.43;
    hanche.add(genou);
    poser(genou, capsule(0.058, 0.3), tenue.bas, 0, -0.2, 0, sansOmbre);
    poser(genou, new THREE.BoxGeometry(0.095, 0.075, 0.25), tenue.chaussures, 0, -0.425, 0.05, sansOmbre);
    return { hanche, genou };
  };

  const brasGauche = bras(1), brasDroit = bras(-1);
  const jambeGauche = jambe(1), jambeDroite = jambe(-1);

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
  groupe.add(ombre);

  // Pose de marche. `phase` avance avec la distance parcourue, `allure` va de 0 (immobile) à 1 (marche).
  function animer(phase, allure) {
    const s = Math.sin(phase), c = Math.cos(phase);
    jambeGauche.hanche.rotation.x = -s * 0.48 * allure;
    jambeDroite.hanche.rotation.x = s * 0.48 * allure;
    jambeGauche.genou.rotation.x = Math.max(0, c) * 0.8 * allure + 0.04;
    jambeDroite.genou.rotation.x = Math.max(0, -c) * 0.8 * allure + 0.04;
    brasGauche.epaule.rotation.x = s * 0.38 * allure;
    brasDroit.epaule.rotation.x = -s * 0.38 * allure;
    brasGauche.coude.rotation.x = -(0.12 + (0.3 + Math.max(0, -s) * 0.35) * allure);
    brasDroit.coude.rotation.x = -(0.12 + (0.3 + Math.max(0, s) * 0.35) * allure);
    bassin.position.y = 0.92 + Math.abs(c) * 0.022 * allure;
    bassin.rotation.x = 0.06 * allure;
    bassin.rotation.y = -s * 0.07 * allure;
  }
  animer(0, 0);

  return { groupe, tenue, animer };
}
