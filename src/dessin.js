import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Le style « dessin » : des aplats, trois tons nets à la place de la lumière douce, des ombres violettes
// et un trait bleu nuit autour de chaque forme. La rue qui va avec est fabriquée par blender/rue.py (« web dessin »).
//
// Pour comparer avec l'ancien rendu réaliste : ajouter ?style=realiste à l'adresse.
export const DESSIN = new URLSearchParams(window.location.search).get('style') !== 'realiste';

const SOLEIL = new THREE.Vector3(6, 34, 17).normalize(); // d'où vient le soleil, comme dans blender/rue.py
const CIEL = '#9cd6f6';
const TRAIT = '#181d30';      // bleu nuit de la charte
const SOL = '#f1e7d6';        // sol clair
const DEMI_OMBRE = 2.6;       // l'ombre du personnage est cherchée dans un carré de cette demi-largeur, en mètres
const CALQUE_OMBRE = 2;       // seuls les objets de ce calque portent une ombre au sol

// Ce que partagent le décor et le sol.
const communs = {
  uTeinteOmbre: { value: new THREE.Color('#6d55d8') },
  uSilhouette: { value: null },
  uVersSilhouette: { value: new THREE.Matrix4() },
};

const SOMMETS = /* glsl */`
  varying vec2 vUv;
  varying vec3 vMonde;
  void main() {
    vUv = uv;
    vec4 monde = modelMatrix * vec4( position, 1.0 );
    vMonde = monde.xyz;
    gl_Position = projectionMatrix * viewMatrix * monde;
  }
`;

// L'image de la rue porte, pour chaque point, sa couleur franche et la part de soleil qu'il reçoit (0 à l'ombre, 1 face au soleil).
// On en tire des tons nets : trois au soleil selon l'angle, un à l'ombre, tiré vers le violet.
const TONS = /* glsl */`
  uniform sampler2D uAtlas;
  uniform vec3 uTeinteOmbre;
  varying vec2 vUv;
  varying vec3 vMonde;
  // Un seuil net, adouci sur un seul point d'écran : pas d'escalier, pas de flou.
  float seuil( float valeur, float limite ) {
    float marge = max( fwidth( valeur ), 0.0001 ) * 0.75;
    return smoothstep( limite - marge, limite + marge, valeur );
  }
  vec3 tons( vec3 couleur, float soleil, float cache ) {
    vec3 eclaire = couleur * ( 0.86 + 0.07 * seuil( soleil, 0.3 ) + 0.07 * seuil( soleil, 0.62 ) );
    // À l'ombre : la couleur refroidie, plus un voile violet d'autant plus présent que la surface est claire.
    vec3 ombre = couleur * vec3( 0.68, 0.64, 0.9 ) + uTeinteOmbre * 0.14 * dot( couleur, vec3( 0.333 ) );
    return mix( ombre, eclaire, seuil( soleil, 0.06 ) * ( 1.0 - cache ) );
  }
`;

export function matiereDecorDessin(atlas) {
  return new THREE.ShaderMaterial({
    uniforms: { ...communs, uAtlas: { value: atlas } },
    vertexShader: SOMMETS,
    fragmentShader: /* glsl */`
      ${TONS}
      void main() {
        vec4 point = texture2D( uAtlas, vUv );
        gl_FragColor = vec4( tons( point.rgb, point.a, 0.0 ), 1.0 );
        #include <colorspace_fragment>
      }
    `,
  });
}

// Le sol : une seule couleur claire, de grandes dalles tracées d'un trait fin, et l'ombre du personnage.
export function matiereSolDessin(atlas) {
  return new THREE.ShaderMaterial({
    uniforms: { ...communs, uAtlas: { value: atlas }, uSol: { value: new THREE.Color(SOL) } },
    vertexShader: SOMMETS,
    fragmentShader: /* glsl */`
      ${TONS}
      uniform vec3 uSol;
      uniform sampler2D uSilhouette;
      uniform mat4 uVersSilhouette;
      void main() {
        // Les joints des dalles : un trait fin, qui s'efface au loin.
        const float dalle = 1.75;
        vec2 ecart = abs( fract( vMonde.xz / dalle - 0.5 ) - 0.5 ) * dalle;
        float finesse = fwidth( vMonde.x ) + fwidth( vMonde.z );
        float joint = 1.0 - smoothstep( 0.009, 0.009 + finesse, min( ecart.x, ecart.y ) );
        joint *= 1.0 - smoothstep( 14.0, 34.0, distance( cameraPosition, vMonde ) );
        vec3 couleur = uSol * ( 1.0 - 0.2 * joint );
        // L'ombre du personnage : sa silhouette vue du soleil.
        vec3 place = ( uVersSilhouette * vec4( vMonde, 1.0 ) ).xyz;
        float cache = 0.0;
        if ( all( greaterThan( place.xy, vec2( 0.0 ) ) ) && all( lessThan( place.xy, vec2( 1.0 ) ) ) ) {
          float silhouette = texture2D( uSilhouette, place.xy ).r;
          float marge = max( fwidth( silhouette ), 0.0001 ) * 0.75;
          cache = smoothstep( 0.5 - marge, 0.5 + marge, silhouette );
        }
        gl_FragColor = vec4( tons( couleur, texture2D( uAtlas, vUv ).a, cache ), 1.0 );
        #include <colorspace_fragment>
      }
    `,
  });
}

// Le trait : il est tiré de la profondeur de l'image. Sur une surface plane, l'inverse de la distance varie
// régulièrement d'un point à l'autre de l'écran ; là où cette régularité casse, il y a une arête ou un bord.
const TRACE = {
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4( position.xy, 0.0, 1.0 );
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tImage;
    uniform sampler2D tProfondeur;
    uniform vec2 uPas;
    uniform vec2 uPlans;
    uniform float uSeuil;
    uniform vec3 uTrait;
    uniform float uForce;
    uniform float uAretes;
    varying vec2 vUv;
    float proche( vec2 uv ) {
      float d = texture2D( tProfondeur, uv ).x;
      return ( uPlans.y - ( uPlans.y - uPlans.x ) * d ) / ( uPlans.x * uPlans.y );
    }
    // Positif : ce point est en retrait de ses voisins (le fond derrière un bord, le creux d'un angle rentrant).
    // Négatif : il est en avant (l'objet lui-même le long de son bord, une arête qui pointe vers nous).
    float cassure( float ici, vec2 pas ) {
      return proche( vUv + pas ) + proche( vUv - pas ) - 2.0 * ici;
    }
    void main() {
      float ici = proche( vUv );
      float a = cassure( ici, vec2( uPas.x, 0.0 ) ), b = cassure( ici, vec2( 0.0, uPas.y ) );
      float c = cassure( ici, uPas ) * 0.7, d = cassure( ici, vec2( uPas.x, - uPas.y ) ) * 0.7;
      float retrait = max( max( a, b ), max( c, d ) ) / ici;
      float avant = - min( min( a, b ), min( c, d ) ) / ici;
      // Le trait n'est tiré que du côté en retrait : il fait un point d'écran de large, pas deux.
      // Les arêtes qui pointent vers nous ne gardent qu'un trait léger : les deux tons de part et d'autre les disent déjà.
      float trait = smoothstep( uSeuil, uSeuil * 2.2, retrait ) + uAretes * smoothstep( uSeuil * 1.6, uSeuil * 3.5, avant );
      // Le trait souligne, il ne cerne pas : il reste en partie transparent, et s'allège encore au loin.
      trait = min( trait, 1.0 ) * mix( uForce * 0.45, uForce, clamp( ici * 22.0, 0.0, 1.0 ) );
      // Pas de trait sur le bord de l'écran : il n'y a pas de voisin de l'autre côté.
      vec2 bord = step( uPas, vUv ) * step( vUv, 1.0 - uPas );
      trait *= bord.x * bord.y;
      gl_FragColor = vec4( mix( texture2D( tImage, vUv ).rgb, uTrait, trait ), 1.0 );
      #include <colorspace_fragment>
    }
  `,
};

// --- Ce que le monde et l'aperçu de l'avatar ont en commun (voir src/avatar-3d.js) ---

// Deux tons nets sur les personnages, avec une fine bande entre les deux.
const rampe = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 150, 255, 255, 255, 255, 255, 255]), 16, 1, THREE.RedFormat);
rampe.minFilter = rampe.magFilter = THREE.NearestFilter;
rampe.needsUpdate = true;
const versions = new Map(); // matière d'origine → sa version dessin

/** La version dessin d'une matière de personnage : la même couleur, en deux tons nets. */
export function matiereDessin(matiere) {
  if (!matiere.isMeshStandardMaterial) return matiere;
  if (!versions.has(matiere)) {
    versions.set(matiere, new THREE.MeshToonMaterial({
      name: matiere.name, map: matiere.map, color: matiere.color, gradientMap: rampe,
      alphaTest: matiere.alphaTest, side: matiere.side, transparent: matiere.transparent, opacity: matiere.opacity, depthWrite: matiere.depthWrite,
    }));
  }
  return versions.get(matiere);
}

/** La lumière des personnages : un soleil net et une ambiance violette, sans dégradé. */
export function eclairerPersonnages(scene) {
  const ambiance = new THREE.AmbientLight('#d9cfff', 1.9);
  const soleil = new THREE.DirectionalLight('#fff3d6', 1.45);
  soleil.position.copy(SOLEIL).multiplyScalar(30);
  scene.add(ambiance, soleil);
}

/** Le trait qui souligne les formes. `rendre(scene)` dessine la scène, puis le trait par-dessus. */
export function creerTrait({ renderer, camera }) {
  const image = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const trace = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      tImage: { value: image.texture },
      tProfondeur: { value: image.depthTexture },
      uPas: { value: new THREE.Vector2() },
      uPlans: { value: new THREE.Vector2(camera.near, camera.far) },
      uSeuil: { value: 0.002 },
      uTrait: { value: new THREE.Color(TRAIT) },
      uForce: { value: 0.6 },    // opacité du trait de près (1 = bleu nuit plein)
      uAretes: { value: 0.25 },  // part gardée pour les arêtes qui pointent vers nous
    },
    ...TRACE,
    depthTest: false,
    depthWrite: false,
  }));

  function dimensionner(largeur, hauteur) {
    const finesse = renderer.getPixelRatio();
    const l = Math.round(largeur * finesse), h = Math.round(hauteur * finesse);
    image.setSize(l, h);
    // Épaisseur du trait : un peu plus d'un point d'écran, quelle que soit la finesse de l'écran.
    const pas = Math.max(1, 0.8 * finesse);
    const { uPas, uPlans, uSeuil } = trace.material.uniforms;
    uPas.value.set(pas / l, pas / h);
    uPlans.value.set(camera.near, camera.far);
    // Le seuil dépend de l'angle de vue : une arête doit plier d'un bon quart de tour pour être tracée, pas une rondeur.
    const focale = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    uSeuil.value = 0.55 * pas / focale;
  }

  function rendre(scene) {
    renderer.setRenderTarget(image);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    trace.render(renderer);
  }

  return { dimensionner, rendre };
}

export function creerDessin({ renderer, scene, camera, monde, cache = [], surChangement }) {
  let actif = false;          // vrai : avec le trait ; faux (mode léger) : les aplats seuls

  // --- Le ciel : un aplat, et quelques nuages en formes pleines ---
  scene.background = new THREE.Color(CIEL);
  scene.fog = null;
  const blanc = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, fog: false });
  const nuage = (x, y, z, taille) => {
    const groupe = new THREE.Group();
    const ronds = [[-1.5, 0.35, 0.75], [-0.6, 0.75, 1.05], [0.55, 0.6, 0.9], [1.5, 0.3, 0.65]];
    for (const [dx, dy, r] of ronds) {
      const rond = new THREE.Mesh(new THREE.CircleGeometry(r, 28), blanc);
      rond.position.set(dx, dy, 0);
      groupe.add(rond);
    }
    const base = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.7), blanc);
    base.position.y = 0.05;
    groupe.add(base);
    groupe.position.set(x, y, z);
    groupe.scale.setScalar(taille);
    groupe.lookAt(0, y * 0.4, -24);
    scene.add(groupe);
  };
  nuage(-16, 34, -118, 6.5);
  nuage(22, 46, -122, 8);
  nuage(4, 60, -110, 5);
  nuage(-40, 52, -90, 7);
  nuage(46, 38, -70, 6);
  nuage(-12, 44, 62, 7);
  nuage(24, 36, 70, 5.5);

  // --- La lumière des personnages ---
  scene.traverse((objet) => { if (objet.isLight) objet.intensity = 0; });
  eclairerPersonnages(scene);

  const toile = document.createElement('canvas');
  toile.width = toile.height = 128;
  const crayon = toile.getContext('2d');
  crayon.fillStyle = 'rgba(64, 44, 150, 0.32)';
  crayon.beginPath();
  crayon.ellipse(64, 64, 25, 25, 0, 0, Math.PI * 2);
  crayon.fill();
  const rond = new THREE.CanvasTexture(toile);
  rond.colorSpace = THREE.SRGBColorSpace;
  // Les personnages arrivent et changent en cours de visite : on repasse de temps en temps.
  function convertir() {
    scene.traverse((objet) => {
      if (!objet.isMesh) return;
      objet.material = Array.isArray(objet.material) ? objet.material.map(matiereDessin) : matiereDessin(objet.material);
    });
    for (const racine of cache) {
      racine.traverse((objet) => { if (objet.isMesh && objet.name !== 'ombre douce') objet.layers.enable(CALQUE_OMBRE); });
    }
    // Sous les pieds : un rond net à la place du halo flou.
    scene.traverse((objet) => {
      if (objet.name !== 'ombre douce' || objet.material.map === rond) return;
      objet.material.map = rond;
      objet.material.needsUpdate = true;
    });
  }

  // --- L'entrée des boutiques : une pastille au sol devant chaque porte ---
  const pastille = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: '#cff933' }));
  const anneau = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 40), new THREE.MeshBasicMaterial({ color: TRAIT }));
  const fleche = new THREE.Shape();
  fleche.moveTo(0, 0.3); fleche.lineTo(0.3, -0.02); fleche.lineTo(0.11, -0.02); fleche.lineTo(0.11, -0.3); fleche.lineTo(-0.11, -0.3); fleche.lineTo(-0.11, -0.02); fleche.lineTo(-0.3, -0.02);
  const pointe = new THREE.Mesh(new THREE.ShapeGeometry(fleche), anneau.material);
  for (const lieu of monde.lieux) {
    const marque = new THREE.Group();
    marque.add(pastille.clone(), anneau.clone(), pointe.clone());
    marque.children[1].position.z = 0.006;
    marque.children[2].position.z = 0.012;
    marque.rotation.x = -Math.PI / 2;
    // La pointe montre la porte : la boutique est du côté où x est le plus grand en valeur absolue.
    marque.rotation.z = lieu.seuil.x < (lieu.zone.minX + lieu.zone.maxX) / 2 ? -Math.PI / 2 : Math.PI / 2;
    marque.position.set(lieu.seuil.x, 0.016, lieu.seuil.z);
    scene.add(marque);
  }

  // --- L'ombre du personnage : sa silhouette, photographiée depuis le soleil, puis posée au sol par la matière du sol ---
  const silhouette = new THREE.WebGLRenderTarget(512, 512, { samples: 4 });
  const oeil = new THREE.OrthographicCamera(-DEMI_OMBRE, DEMI_OMBRE, DEMI_OMBRE, -DEMI_OMBRE, 1, 60);
  oeil.layers.set(CALQUE_OMBRE);
  const plein = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const noir = new THREE.Color(0, 0, 0);
  const versImage = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const pied = new THREE.Vector3();
  communs.uSilhouette.value = silhouette.texture;
  function photographier(position) {
    if (!position) return;
    pied.set(position.x, 0.9, position.z);
    oeil.position.copy(pied).addScaledVector(SOLEIL, 30);
    oeil.lookAt(pied);
    oeil.updateMatrixWorld();
    communs.uVersSilhouette.value.copy(versImage).multiply(oeil.projectionMatrix).multiply(oeil.matrixWorldInverse);
    const fond = scene.background;
    scene.background = null;
    scene.overrideMaterial = plein;
    renderer.setRenderTarget(silhouette);
    renderer.setClearColor(noir, 1);
    renderer.clear();
    renderer.render(scene, oeil);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    scene.background = fond;
  }

  // --- Le trait ---
  const trait = creerTrait({ renderer, camera });
  const { dimensionner } = trait;

  function activer(oui) {
    actif = oui;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, oui ? 2 : 1.25));
    surChangement?.();
  }

  let passage = 0;
  function rendre(temps, position) {
    if (passage++ % 20 === 0) convertir();
    // Les couleurs de la charte sont affichées telles quelles, sans le rendu « photo » des autres écrans.
    const rendu = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    photographier(position);
    if (actif) {
      trait.rendre(scene);
    } else {
      renderer.render(scene, camera);
    }
    renderer.toneMapping = rendu;
  }

  return { activer, rendre, dimensionner, clarte: () => null, get anime() { return false; } };
}
