import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FORMES } from './formes.js';
import { TRACE_B } from './logo.js';

// La scène 3D de l'écran titre : « la planète Nancy ».
//
// Une petite planète violette, ceinturée par la rue, avec les quatre boutiques.
// Quand on entre, elle grossit jusqu'à remplir l'écran (grossir), avant l'écran de transition.
// Autour : deux anneaux de texte bleu nuit qui tournent (la promesse), les cinq formes du logo et le B en volume,
// qui flottent et tournent par quarts de tour, et des colis qui partent des boutiques vers les maisons.
//
// Direction artistique : des aplats, même en 3D. Chaque matière a deux ou trois tons nets (ombre, lumière),
// jamais de dégradé. Couleurs de la charte : bleu nuit, violet, blanc cassé ; l'orange n'apparaît que sur les vêtements.

const C = {
  nuit: '#181d30',
  violet: '#b27ffe',
  casse: '#f3f3f1',
  blanc: '#ffffff',
  orange: '#ff5a40',
};

const lisse = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const sortie = (x) => 1 - (1 - x) ** 3;
const ressort = (x) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
};
const borne = (x) => Math.min(1, Math.max(0, x));

// --- Matière « aplat » : la couleur exacte côté lumière, deux tons plus sombres côté ombre ---
const VERTEX = /* glsl */ `
  varying vec3 vNormale;
  void main() {
    vNormale = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 uCouleur;
  uniform vec3 uLumiere;
  uniform float uOmbre;
  varying vec3 vNormale;
  void main() {
    float d = dot(normalize(vNormale), uLumiere);
    float ton = d > 0.2 ? 1.0 : (d > -0.35 ? 1.0 - uOmbre : 1.0 - uOmbre * 1.7);
    gl_FragColor = vec4(uCouleur * ton, 1.0);
    #include <colorspace_fragment>
  }
`;
const LUMIERE = new THREE.Vector3(-0.45, 0.75, 0.55).normalize();
const matieres = new Map();
function aplat(couleur, ombre = 0.16) {
  const cle = `${couleur}-${ombre}`;
  if (!matieres.has(cle)) {
    matieres.set(cle, new THREE.ShaderMaterial({
      uniforms: { uCouleur: { value: new THREE.Color(couleur) }, uLumiere: { value: LUMIERE }, uOmbre: { value: ombre } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }));
  }
  return matieres.get(cle);
}

// --- Formes du logo, en volume, à partir de leurs tracés SVG (carré de 100) ---
const TEE = 'M30 8L8 22L16 40L26 35V92H74V35L84 40L92 22L70 8C66 18 58 22 50 22C42 22 34 18 30 8Z';
function volume(trace, { boite = '0 0 100 100', epaisseur = 18 } = {}) {
  const [x, y, l, h] = boite.split(' ').map(Number);
  const svg = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${boite}"><path d="${trace}"/></svg>`);
  const formes = svg.paths.flatMap((p) => SVGLoader.createShapes(p));
  const geo = new THREE.ExtrudeGeometry(formes, { depth: epaisseur, bevelEnabled: false, curveSegments: 24 });
  const echelle = 1 / Math.max(l, h);
  geo.translate(-(x + l / 2), -(y + h / 2), -epaisseur / 2);
  geo.scale(echelle, -echelle, echelle); // le SVG a l'axe y vers le bas
  geo.computeVertexNormals();
  return geo;
}

// --- Texte qui défile sur un anneau ---
function texteAnneau(texte, fond, encre) {
  const toile = document.createElement('canvas');
  toile.width = 4096;
  toile.height = 160;
  const texture = new THREE.CanvasTexture(toile);
  texture.wrapS = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const dessiner = () => {
    const ctx = toile.getContext('2d');
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, toile.width, toile.height);
    ctx.fillStyle = encre;
    ctx.font = '700 92px Lexend, Verdana, sans-serif';
    ctx.textBaseline = 'middle';
    const unite = ctx.measureText(texte).width;
    const fois = Math.max(1, Math.round(toile.width / unite));
    ctx.save();
    ctx.scale(toile.width / (unite * fois), 1); // la phrase se répète un nombre entier de fois : la boucle ne se voit pas
    for (let i = 0; i < fois; i++) ctx.fillText(texte, i * unite, toile.height / 2 + 4);
    ctx.restore();
    texture.needsUpdate = true;
  };
  dessiner();
  document.fonts?.load?.('700 92px Lexend').then(dessiner).catch(() => {});
  return texture;
}

function anneau({ rayon, hauteur, texte, fond, encre }) {
  const texture = texteAnneau(texte, fond, encre);
  const maille = new THREE.Mesh(
    new THREE.CylinderGeometry(rayon, rayon, hauteur, 160, 1, true),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }),
  );
  return { maille, texture };
}

export function creerSceneTitre({ canvas, boutiques = [] }) {
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const racine = new THREE.Group(); // suit la souris
  scene.add(racine);

  // --- La planète et sa rue ---
  const planete = new THREE.Group();
  planete.rotation.set(0.32, 0, -0.12);
  racine.add(planete);
  const sol = new THREE.Mesh(new THREE.SphereGeometry(2, 72, 48), aplat(C.violet, 0.14));
  planete.add(sol);
  const rue = new THREE.Mesh(new THREE.CylinderGeometry(2.012, 2.012, 0.42, 128, 1, true), aplat(C.nuit, 0.1));
  planete.add(rue);
  for (const y of [-0.24, 0.24]) {
    const trottoir = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(4 - y * y) + 0.01, 0.025, 8, 128), aplat(C.casse, 0.08));
    trottoir.rotation.x = Math.PI / 2;
    trottoir.position.y = y;
    planete.add(trottoir);
  }

  // Les boutiques, posées sur la rue. Leurs portes sont des arches.
  const geoPorte = volume(FORMES.arche, { epaisseur: 10 });
  const portes = [];
  const lots = boutiques.length ? boutiques : [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  lots.forEach((b, i) => {
    const angle = (i / lots.length) * Math.PI * 2 + 0.4;
    const lot = new THREE.Group();
    lot.scale.setScalar(1.25);
    lot.position.set(Math.sin(angle) * 1.99, 0.2, Math.cos(angle) * 1.99);
    lot.lookAt(lot.position.clone().multiplyScalar(2).setY(0.2));
    const h = 0.55 + (i % 2) * 0.18;
    const facade = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.4), aplat(i % 2 ? C.casse : C.blanc, 0.12));
    facade.position.set(0, h / 2, -0.12);
    const auvent = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.16), aplat(C.nuit, 0.1));
    auvent.position.set(0, h * 0.62, 0.12);
    const porte = new THREE.Mesh(geoPorte, aplat(C.nuit, 0.1));
    porte.scale.set(0.24, 0.3, 0.3);
    porte.position.set(0, 0.15, 0.085);
    const toit = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.44), aplat(C.nuit, 0.1));
    toit.position.set(0, h + 0.025, -0.12);
    lot.add(facade, auvent, porte, toit);
    planete.add(lot);
    portes.push({ id: b.id, porte, lot });
  });

  // Des « points » (arbres ronds) entre les boutiques.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const y = i % 2 ? 0.62 : -0.62;
    const r = Math.sqrt(4 - y * y);
    const arbre = new THREE.Mesh(new THREE.SphereGeometry(0.09 + (i % 3) * 0.02, 16, 12), aplat(C.nuit, 0.12));
    arbre.position.set(Math.sin(a) * (r + 0.06), y * 1.02, Math.cos(a) * (r + 0.06));
    planete.add(arbre);
  }


  // --- Les deux anneaux de texte ---
  const a1 = anneau({ rayon: 2.75, hauteur: 0.36, texte: 'Explorez  ·  Essayez  ·  Commandez  ·  ', fond: C.nuit, encre: C.casse });
  const a2 = anneau({ rayon: 3.05, hauteur: 0.3, texte: 'Debout ou en fauteuil  ·  Livraison ou retrait  ·  ', fond: C.nuit, encre: C.casse });
  const groupeA1 = new THREE.Group();
  const groupeA2 = new THREE.Group();
  groupeA1.add(a1.maille);
  groupeA2.add(a2.maille);
  groupeA1.rotation.set(0.38, 0, 0.22);
  groupeA2.rotation.set(-0.5, 0, -0.32);
  racine.add(groupeA1, groupeA2);

  // --- Les formes du logo, en volume, autour de la planète ---
  const flottants = [
    { trace: FORMES.boucle, couleur: C.nuit, pos: [-4.2, 1.6, -0.5], taille: 0.9 },
    { trace: FORMES.pas, couleur: C.violet, pos: [4.1, 1.9, -1.2], taille: 0.8 },
    { trace: FORMES.point, couleur: C.nuit, pos: [3.6, -1.9, 0.4], taille: 0.62 },
    { trace: FORMES.arche, couleur: C.violet, pos: [-3.7, -1.7, 0.6], taille: 0.85 },
    { trace: FORMES.creux, couleur: C.violet, pos: [-2.4, 2.9, -1.6], taille: 0.7 },
    { trace: TRACE_B, boite: '206 97 309 396', couleur: C.nuit, pos: [2.5, 2.9, -0.8], taille: 0.8 },
    { trace: TEE, couleur: C.orange, pos: [4.6, -0.1, -2.2], taille: 0.75 }, // un vêtement : la seule touche d'orange
    { trace: FORMES.pas, couleur: C.nuit, pos: [-4.8, 0.1, -2.4], taille: 0.6 },
  ].map((f, i) => {
    const m = new THREE.Mesh(volume(f.trace, { boite: f.boite, epaisseur: 42 }), aplat(f.couleur, f.ombre ?? 0.16));
    m.scale.setScalar(f.taille);
    m.position.set(...f.pos);
    const quart = Math.PI / 2;
    // Légèrement de trois quarts, pour qu'on voie le volume ; la face reste tournée vers nous.
    m.rotation.set(-0.35 + (i % 3) * 0.15, (i % 2 ? 1 : -1) * 0.5, (i % 4) * quart);
    racine.add(m);
    return {
      m,
      base: new THREE.Vector3(...f.pos),
      phase: i * 1.3,
      cible: m.rotation.clone(),
      prochain: 1.2 + i * 0.37,
      axe: 'z',
    };
  });

  // --- Les colis : des arcs qui partent des boutiques vers les maisons ---
  const arcs = [];
  const geoColis = volume(TEE, { epaisseur: 14 });
  const tmp = new THREE.Vector3();
  function lancerColis() {
    const depart = portes[Math.floor(Math.random() * portes.length)];
    const a = racine.worldToLocal(depart.lot.getWorldPosition(new THREE.Vector3()));
    const dir = a.clone().normalize();
    const cote = Math.random() < 0.5 ? -1 : 1;
    const b = new THREE.Vector3(cote * (3.6 + Math.random() * 1.6), (Math.random() - 0.5) * 4, -0.5 + Math.random() * 1.5);
    const milieu = a.clone().add(b).multiplyScalar(0.5).add(dir.multiplyScalar(2.2)).add({ x: 0, y: 1.2, z: 0 });
    const courbe = new THREE.QuadraticBezierCurve3(a, milieu, b);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(courbe, 64, 0.022, 6), aplat(C.nuit, 0.05));
    const total = tube.geometry.index.count;
    tube.geometry.setDrawRange(0, 0);
    const colis = new THREE.Mesh(geoColis, aplat(Math.random() < 0.5 ? C.orange : C.blanc, 0.18));
    colis.scale.setScalar(0);
    racine.add(tube, colis);
    arcs.push({ tube, colis, courbe, total, t: 0, duree: 2.6 + Math.random() });
  }

  // --- Mise en scène ---
  const souris = new THREE.Vector2();
  const inclinaison = new THREE.Vector2();
  window.addEventListener('pointermove', (e) => {
    souris.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });

  const etat = { t: 0, debut: null, zoom: null, prochainColis: 1.8, actif: true, centreY: 0, recul: 15 };

  // La planète et ses anneaux (environ 6,8 de large) tiennent dans la zone libre de l'écran titre.
  let zone = null;
  function dimensionner() {
    const r = canvas.getBoundingClientRect();
    const l = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    const z = zone ?? { left: 0, top: 0, width: l, height: h };
    const t = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const DIAMETRE = 4.8; // la planète remplit presque la zone ; anneaux et formes débordent autour
    etat.recul = Math.max((DIAMETRE * h) / (Math.max(80, z.height) * t), (DIAMETRE * l) / (Math.max(80, z.width) * t * camera.aspect), 9);
    // Le centre de la zone, en unités de scène : on monte ou on descend la caméra d'autant.
    const visible = etat.recul * t;
    etat.centreY = ((z.top + z.height / 2 - h / 2) / h) * visible;
    etat.centreX = -((z.left + z.width / 2 - l / 2) / l) * visible * camera.aspect;
  }
  new ResizeObserver(dimensionner).observe(canvas);
  dimensionner();

  function animer(dt) {
    etat.t += dt;
    const t = etat.t;
    const depuis = etat.debut === null ? -1 : t - etat.debut;

    // Entrée en scène : la planète surgit, les anneaux se déroulent, les formes arrivent du hors-champ.
    const apparition = reduit ? 1 : borne(depuis / 1.3);
    planete.scale.setScalar(Math.max(0.0001, ressort(apparition)));
    const deroule = reduit ? 1 : sortie(borne((depuis - 0.35) / 0.9));
    groupeA1.scale.set(Math.max(0.0001, 0.6 + 0.4 * deroule), Math.max(0.0001, deroule), Math.max(0.0001, 0.6 + 0.4 * deroule));
    groupeA2.scale.set(Math.max(0.0001, 0.6 + 0.4 * deroule), Math.max(0.0001, borne((depuis - 0.5) / 0.9)), Math.max(0.0001, 0.6 + 0.4 * deroule));

    // Quand on entre : la planète grossit jusqu'à remplir l'écran, tout accélère, les formes s'écartent.
    const zoom = etat.zoom ? lisse(borne(etat.zoom.t)) : 0;
    racine.scale.setScalar(1 + zoom * 2.4);
    etat.survol = THREE.MathUtils.damp(etat.survol ?? 0, etat.survolCible ? 1 : 0, 7, dt);
    planete.scale.multiplyScalar(1 + etat.survol * 0.06);
    const vite = 1 + zoom * 7 + etat.survol * 1.5;
    if (!reduit) {
      planete.rotation.y += dt * 0.12 * vite;
      a1.texture.offset.x = (a1.texture.offset.x + dt * 0.035 * vite) % 1;
      a2.texture.offset.x = (a2.texture.offset.x - dt * 0.028 * vite) % 1;
      groupeA1.rotation.y += dt * 0.05 * vite;
      groupeA2.rotation.y -= dt * 0.04 * vite;
    }

    flottants.forEach((f, i) => {
      const arrivee = reduit ? 1 : sortie(borne((depuis - 0.5 - i * 0.07) / 1));
      const ecart = 1 + zoom * 1.6;
      f.m.position.copy(f.base).multiplyScalar((3 - 2 * arrivee) * ecart);
      if (!reduit) {
        f.m.position.y += Math.sin(t * 0.9 + f.phase) * 0.18;
        // Quarts de tour seulement, comme le veut la charte : la forme se cale, attend, repart.
        if (t > f.prochain) {
          // Un quart de tour dans le plan, ou de temps en temps un retournement complet (deux quarts d'un coup) :
          // la forme ne reste jamais de profil.
          if (f.axe === 'y') f.cible.y += Math.PI;
          else f.cible.z += Math.PI / 2;
          f.axe = Math.random() < 0.75 ? 'z' : 'y';
          f.prochain = t + 2.2 + Math.random() * 2.4;
        }
        for (const axe of ['x', 'y', 'z']) f.m.rotation[axe] = THREE.MathUtils.damp(f.m.rotation[axe], f.cible[axe], 6, dt);
      }
      f.m.scale.setScalar(Math.max(0.0001, arrivee) * (flottantsTailles[i]));
    });

    // Colis
    if (!reduit && !etat.zoom && depuis > 1.6 && t > etat.prochainColis && arcs.length < 6) {
      lancerColis();
      etat.prochainColis = t + 0.7 + Math.random() * 0.9;
    }
    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      a.t += dt / a.duree;
      const trace = borne(a.t / 0.55);
      const efface = borne((a.t - 0.6) / 0.4);
      const debutTrace = Math.floor(efface * a.total / 3) * 3;
      const finTrace = Math.floor(trace * a.total / 3) * 3;
      a.tube.geometry.setDrawRange(debutTrace, Math.max(0, finTrace - debutTrace));
      a.courbe.getPoint(Math.min(1, sortie(trace)), tmp);
      a.colis.position.copy(tmp);
      a.colis.rotation.set(0, t * 2, 0.3);
      const s = a.t < 0.55 ? 0.38 * sortie(borne(a.t / 0.15)) : 0.38 * (1 - borne((a.t - 0.55) / 0.15));
      a.colis.scale.setScalar(Math.max(0.0001, s));
      if (a.t >= 1) {
        racine.remove(a.tube, a.colis);
        a.tube.geometry.dispose();
        arcs.splice(i, 1);
      }
    }

    // Parallaxe à la souris.
    inclinaison.x = THREE.MathUtils.damp(inclinaison.x, reduit ? 0 : souris.x, 2.5, dt);
    inclinaison.y = THREE.MathUtils.damp(inclinaison.y, reduit ? 0 : souris.y, 2.5, dt);
    racine.rotation.set(inclinaison.y * 0.12, inclinaison.x * 0.22, 0);

    // Caméra posée ; c'est la planète qui grossit.
    camera.position.set(etat.centreX ?? 0, etat.centreY + 0.2, etat.recul);
    camera.lookAt(etat.centreX ?? 0, etat.centreY, 0);
    if (etat.zoom) {
      etat.zoom.t += dt / etat.zoom.duree;
      if (etat.zoom.t >= 1 && !etat.zoom.resolu) {
        etat.zoom.resolu = true;
        etat.zoom.fin();
      }
    }
    renderer.render(scene, camera);
  }
  const flottantsTailles = flottants.map((f) => f.m.scale.x);

  let precedent = performance.now();
  let boucle = 0;
  function image(maintenant) {
    const dt = Math.min(0.05, (maintenant - precedent) / 1000);
    precedent = maintenant;
    if (!document.hidden && !etat.pause) animer(dt);
    if (etat.actif) boucle = requestAnimationFrame(image);
  }
  boucle = requestAnimationFrame(image);

  return {
    /** Lance l'entrée en scène (après l'écran de chargement). */
    demarrer() { etat.debut = etat.t; },
    /** Cale la planète dans un rectangle de l'écran (la zone libre de l'écran titre, en pixels). */
    cadrer(rect) {
      zone = rect;
      dimensionner();
    },
    /** Il n'y a plus d'avatar sur la planète : gardé pour que l'accueil puisse l'appeler sans rien changer. */
    habiller() {},
    /** Met la scène en pause quand elle n'est plus à l'écran (on a fait défiler la page). */
    pause(oui) {
      etat.pause = Boolean(oui);
    },
    /** La souris passe sur la planète (ou le clavier la sélectionne) : elle grossit un peu et s'anime plus vite. */
    survoler(oui) {
      etat.survolCible = Boolean(oui) && !etat.zoom;
    },
    /** La planète grossit jusqu'à remplir l'écran. Résolue à la fin. */
    grossir(duree = 1.4) {
      if (reduit || etat.zoom) return Promise.resolve();
      return new Promise((fin) => { etat.zoom = { t: 0, duree, fin }; });
    },
    arreter() {
      etat.actif = false;
      cancelAnimationFrame(boucle);
      renderer.dispose();
      for (const m of matieres.values()) m.dispose();
      matieres.clear();
    },
  };
}
