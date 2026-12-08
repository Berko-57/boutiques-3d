import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// Générateur pseudo-aléatoire à graine fixe : le décor est identique à chaque visite.
export function graine(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Outils partagés par tout le décor : matières mises en commun, pose d'objets, textures dessinées.
export function creerKit(renderer) {
  const hasard = graine(7);
  const anisotropie = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const matieres = new Map();
  const matiere = (couleur, options = {}) => {
    const cle = couleur + JSON.stringify(options);
    if (!matieres.has(cle)) {
      matieres.set(cle, new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.85, ...options }));
    }
    return matieres.get(cle);
  };
  const metal = matiere('#2a2927', { roughness: 0.35, metalness: 0.9 });

  const poser = (parent, geometrie, mat, x = 0, y = 0, z = 0, { projette = true, recoit = true } = {}) => {
    const mesh = new THREE.Mesh(geometrie, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = projette;
    mesh.receiveShadow = recoit;
    parent.add(mesh);
    return mesh;
  };
  const boite = (parent, l, h, p, mat, x, y, z, options) =>
    poser(parent, new THREE.BoxGeometry(l, h, p), mat, x, y, z, options);

  // Volume invisible : sert à délimiter un obstacle ou à arrêter la caméra.
  const volume = (parent, l, h, p, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(l, h, p));
    mesh.position.set(x, y, z);
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  };

  // Texte dessiné dans un canvas, posé sur un plan.
  const texte = (contenu, { largeur, hauteur, couleur = '#1c1b19', police = 'sans', graisse = 600, espacement = 0, taille = 0.5 }) => {
    const canvas = document.createElement('canvas');
    canvas.height = 256;
    canvas.width = Math.round((256 * largeur) / hauteur);
    const ctx = canvas.getContext('2d');
    const famille = police === 'serif' ? 'Georgia, "Times New Roman", serif' : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.font = `${graisse} ${Math.round(256 * taille)}px ${famille}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (espacement && 'letterSpacing' in ctx) ctx.letterSpacing = `${espacement}px`;
    ctx.fillStyle = couleur;
    ctx.fillText(contenu, canvas.width / 2, 134, canvas.width - 40);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropie;
    return new THREE.Mesh(
      new THREE.PlaneGeometry(largeur, hauteur),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true }),
    );
  };

  return {
    hasard, anisotropie, matiere, metal, poser, boite, volume, texte,
    fusionner: (geometries) => BufferGeometryUtils.mergeGeometries(geometries),
    parquet: textureParquet(hasard, anisotropie),
    paves: texturePaves(hasard, anisotropie),
    miroir: textureDegrade(['#f4f7f8', '#dfe7ea', '#cdd8dc']),
  };
}

export const geoBoite = (l, h, p, x, y, z) => new THREE.BoxGeometry(l, h, p).translate(x, y, z);

// Le décor ne bouge pas : tous les objets qui partagent une matière sont soudés en un seul.
// La carte graphique reçoit ainsi quelques dizaines d'objets au lieu de plusieurs centaines.
export function figer(racine) {
  racine.updateMatrixWorld(true);
  const familles = new Map();
  racine.traverse((objet) => {
    if (!objet.isMesh || !objet.visible) return;
    const cle = `${objet.material.uuid}|${objet.castShadow}|${objet.receiveShadow}|${objet.renderOrder}`;
    if (!familles.has(cle)) familles.set(cle, []);
    familles.get(cle).push(objet);
  });
  for (const meshes of familles.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) => {
      const geometrie = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const nom of Object.keys(geometrie.attributes)) {
        if (nom !== 'position' && nom !== 'normal' && nom !== 'uv') geometrie.deleteAttribute(nom);
      }
      geometrie.clearGroups();
      return geometrie.applyMatrix4(mesh.matrixWorld);
    });
    const modele = meshes[0];
    const soude = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geometries), modele.material);
    soude.castShadow = modele.castShadow;
    soude.receiveShadow = modele.receiveShadow;
    soude.renderOrder = modele.renderOrder;
    racine.add(soude);
    meshes.forEach((mesh) => mesh.removeFromParent());
    geometries.forEach((geometrie) => geometrie.dispose());
  }
}

// Dégradé vertical, pour le miroir et le ciel.
export function textureDegrade(couleurs) {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const degrade = ctx.createLinearGradient(0, 0, 0, 256);
  couleurs.forEach((couleur, i) => degrade.addColorStop(i / (couleurs.length - 1), couleur));
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 8, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Parquet : des lames décalées, de teintes légèrement différentes. La texture se répète sans raccord.
function textureParquet(hasard, anisotropie) {
  const taille = 1024, lames = 12;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = taille;
  const ctx = canvas.getContext('2d');
  const hauteurLame = taille / lames;
  for (let i = 0; i < lames; i++) {
    const y = i * hauteurLame;
    const longueurs = [300, 362, 362];
    let x = -Math.floor(hasard() * 300);
    let n = i;
    while (x < taille) {
      const longueurLame = longueurs[n % 3];
      const clarte = 65 + hasard() * 5;
      const teinte = 31 + hasard() * 5;
      for (const decalage of [0, -taille]) {
        ctx.fillStyle = `hsl(${teinte} 36% ${clarte}%)`;
        ctx.fillRect(x + decalage, y, longueurLame, hauteurLame);
        ctx.fillStyle = 'rgba(70, 45, 20, 0.28)';
        ctx.fillRect(x + decalage, y, 2, hauteurLame);
      }
      x += longueurLame;
      n++;
    }
    ctx.fillStyle = 'rgba(70, 45, 20, 0.3)';
    ctx.fillRect(0, y, taille, 2);
    for (let v = 0; v < 5; v++) {
      ctx.fillStyle = `rgba(90, 60, 30, ${0.03 + hasard() * 0.05})`;
      ctx.fillRect(0, y + 6 + hasard() * (hauteurLame - 12), taille, 1 + hasard() * 2);
    }
  }
  return finirTexture(canvas, anisotropie);
}

// Pavés de la rue : des rangées de pierres claires, posées en quinconce.
function texturePaves(hasard, anisotropie) {
  const taille = 1024, rangees = 8;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = taille;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9d968a';
  ctx.fillRect(0, 0, taille, taille);
  const hauteurRangee = taille / rangees, largeurPave = taille / 4, joint = 5;
  for (let r = 0; r < rangees; r++) {
    const decalage = (r % 2) * (largeurPave / 2);
    for (let c = -1; c < 5; c++) {
      const clarte = 76 + hasard() * 7;
      ctx.fillStyle = `hsl(${36 + hasard() * 8} ${10 + hasard() * 6}% ${clarte}%)`;
      const x = c * largeurPave + decalage;
      for (const repli of [0, -taille]) {
        ctx.fillRect(x + repli + joint / 2, r * hauteurRangee + joint / 2, largeurPave - joint, hauteurRangee - joint);
      }
    }
  }
  return finirTexture(canvas, anisotropie);
}

function finirTexture(canvas, anisotropie) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropie;
  return texture;
}
