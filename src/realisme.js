import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import PLAN from './plan-rue.json';

// Le mode réaliste : tout ce qui s'ajoute au décor fabriqué dans Blender quand la machine suit.
//   - un grain de matière sur tous les murs, les meubles, les feuillages (une photo d'enduit, projetée partout) ;
//   - de vrais pavés photographiés au sol, avec leur relief et un reflet du ciel ;
//   - un vrai ciel, et le reflet de la rue dans les vitrines ;
//   - le vent dans les arbres et les guirlandes ;
//   - un halo autour des ampoules.
// En mode léger, rien de tout cela ne tourne : le site s'affiche comme avant, une image seulement quand il le faut.
// Les images viennent de Poly Haven (libres de droits, CC0) : public/realisme.

const SOLEIL = new THREE.Vector3(6, 34, 17).normalize(); // d'où vient le soleil, comme dans blender/rue.py
const TEINTE_SOL = '#e0d6c3';                              // la teinte du sol de la charte : les photos de pavés sont ramenées à elle
const SONDE = new THREE.Vector3(0.4, 1.7, -8);             // d'où est prise la vue de la rue qui se reflète dans les vitrines

const ENTETE_SOMMETS = /* glsl */`
#ifdef REALISME
  varying vec3 vPosMonde;
  uniform float uTemps;
  #if defined( VENT ) || defined( GUIRLANDE )
    attribute float vent;
    varying float vVent;
    varying vec3 vRepos;
  #endif
#endif
`;

const SOMMETS = /* glsl */`
#ifdef REALISME
  #ifdef VENT
    // Le feuillage : un balancement lent de toute la couronne, plus un frémissement feuille par feuille.
    vVent = vent;
    vRepos = position;
    float lent = sin( uTemps * 0.9 + position.z * 0.21 + position.x * 0.3 ) * 0.6 + sin( uTemps * 1.7 + position.z * 0.13 ) * 0.4;
    float vif = sin( uTemps * 3.1 + position.x * 2.3 + position.y * 1.9 + position.z * 2.7 );
    transformed.x += vent * ( lent * 0.06 + vif * 0.012 );
    transformed.z += vent * ( lent * 0.035 + cos( uTemps * 2.6 + position.x * 1.7 + position.y * 2.9 ) * 0.012 );
    transformed.y += vent * vif * 0.008;
  #endif
  #ifdef GUIRLANDE
    // Une guirlande se balance d'un bloc, dans le sens de la rue.
    vVent = vent;
    vRepos = position;
    float balancement = sin( uTemps * 1.25 + position.z * 0.6 ) * 0.6 + sin( uTemps * 2.1 + position.z * 1.3 ) * 0.25;
    transformed.z += vent * balancement * 0.09;
    transformed.y += vent * abs( balancement ) * 0.012;
  #endif
  vPosMonde = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
#endif
`;

const ENTETE_POINTS = /* glsl */`
#ifdef REALISME
  varying vec3 vPosMonde;
  uniform float uTemps;
  uniform sampler2D uGrain;
  uniform float uMoyenne;
  uniform samplerCube uEnv;
  uniform float uReflet;
  uniform vec3 uSoleil;
  #ifdef SOL
    uniform sampler2D uPhoto;
    uniform sampler2D uRelief;
    uniform vec3 uTeinte;
    uniform float uTaille;
  #endif
  #if defined( VENT ) || defined( GUIRLANDE )
    varying float vVent;
    varying vec3 vRepos;
  #endif
  // Un bruit doux en trois dimensions, pour le moucheté des feuilles.
  float hasard3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  float bruit( vec3 p ) {
    vec3 i = floor( p ), f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( hasard3( i ), hasard3( i + vec3( 1, 0, 0 ) ), f.x ), mix( hasard3( i + vec3( 0, 1, 0 ) ), hasard3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( hasard3( i + vec3( 0, 0, 1 ) ), hasard3( i + vec3( 1, 0, 1 ) ), f.x ), mix( hasard3( i + vec3( 0, 1, 1 ) ), hasard3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  float clarte( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
  // Lit le grain sur les trois faces d'un cube et mélange selon l'orientation de la surface : pas besoin de coordonnées.
  // flou : 0 pour le grain net, davantage pour ne garder que les grandes taches de la photo.
  float grain( vec3 p, vec3 poids, float flou ) {
    return dot( poids, vec3( texture2D( uGrain, p.zy, flou ).g, texture2D( uGrain, p.xz, flou ).g, texture2D( uGrain, p.xy, flou ).g ) ) / uMoyenne;
  }
#endif
`;

// Après la lecture de la couleur : le grain du décor, ou la photo des pavés.
const COULEUR = /* glsl */`
#ifdef REALISME
  #ifdef DECOR
    vec3 nGrain = normalize( cross( dFdx( vPosMonde ), dFdy( vPosMonde ) ) );
    vec3 poidsGrain = pow( abs( nGrain ), vec3( 4.0 ) );
    poidsGrain /= poidsGrain.x + poidsGrain.y + poidsGrain.z;
    // Deux échelles : le grain fin de l'enduit, et de larges nuances, comme sur un vrai mur.
    float matiere = 1.0 + ( grain( vPosMonde * 0.55, poidsGrain, 0.0 ) - 1.0 ) * 1.5 + ( grain( vPosMonde * 0.11 + 0.37, poidsGrain, 5.0 ) - 1.0 ) * 5.0;
    #ifdef VENT
      // Sur le feuillage : un grain serré qui évoque les feuilles, et la lumière qui joue quand elles bougent.
      // des touffes de feuilles claires et sombres, de deux tailles, accrochées à l'arbre
      float feuilles = 0.66 + 0.42 * bruit( vRepos * 7.0 ) + 0.3 * bruit( vRepos * 19.0 );
      feuilles *= 1.0 + 0.08 * sin( uTemps * 2.3 + vRepos.x * 3.1 + vRepos.y * 4.3 + vRepos.z * 2.7 );
      matiere = mix( matiere, feuilles, step( 0.001, vVent ) );
    #endif
    diffuseColor.rgb *= clamp( matiere, 0.5, 1.4 );
  #endif
  #ifdef SOL
    vec2 uvSol = vPosMonde.xz / uTaille;
    diffuseColor.rgb = texture2D( uPhoto, uvSol ).rgb * uTeinte;
  #endif
#endif
`;

// Après la lumière : le relief des pavés et le reflet du ciel au sol, le reflet de la rue dans les vitrines.
const LUMIERE = /* glsl */`
#ifdef REALISME
  #ifdef SOL
    vec3 reliefSol = texture2D( uRelief, uvSol ).xyz * 2.0 - 1.0;
    vec3 nSol = normalize( vec3( reliefSol.x * 1.6, reliefSol.z, reliefSol.y * 1.6 ) );
    vec3 versOeilSol = normalize( cameraPosition - vPosMonde );
    // Le relief accroche le soleil : marqué en plein soleil, discret à l'ombre.
    float auSoleil = smoothstep( 0.35, 0.8, clarte( lightMapTexel.rgb ) );
    outgoingLight *= 1.08 + ( 0.3 + auSoleil ) * 0.9 * ( dot( nSol, uSoleil ) - uSoleil.y );
    // Le ciel se reflète un peu, surtout au loin, quand le regard rase le sol.
    float rasantSol = 0.04 + 0.96 * pow( 1.0 - max( dot( nSol, versOeilSol ), 0.0 ), 5.0 );
    outgoingLight += rasantSol * uReflet * 0.5 * textureLod( uEnv, reflect( - versOeilSol, nSol ), 4.5 ).rgb;
  #endif
  #ifdef VERRE
    vec3 nVerre = normalize( cross( dFdx( vPosMonde ), dFdy( vPosMonde ) ) );
    vec3 versOeilVerre = normalize( cameraPosition - vPosMonde );
    nVerre *= sign( dot( nVerre, versOeilVerre ) );
    // De face on voit au travers ; de biais la vitre devient un miroir.
    float rasantVerre = 0.12 + 0.88 * pow( 1.0 - dot( nVerre, versOeilVerre ), 4.0 );
    outgoingLight = mix( outgoingLight, textureLod( uEnv, reflect( - versOeilVerre, nVerre ), 0.7 ).rgb, 0.9 * uReflet );
    diffuseColor.a = clamp( opacity + rasantVerre * uReflet, 0.0, 0.92 );
  #endif
#endif
`;

export function creerRealisme({ renderer, scene, camera, kit, cache = [], surChangement }) {
  const dossier = `${import.meta.env.BASE_URL}realisme/`;
  const communs = {
    uTemps: { value: 0 },
    uGrain: { value: null },
    uMoyenne: { value: 0.75 },
    uEnv: { value: null },
    uReflet: { value: 0 },
    uSoleil: { value: SOLEIL },
  };
  const sols = {
    paves: { uPhoto: { value: null }, uRelief: { value: null }, uTeinte: { value: new THREE.Color(1, 1, 1) }, uTaille: { value: 3.0 } },
    dalles: { uPhoto: { value: null }, uRelief: { value: null }, uTeinte: { value: new THREE.Color(1, 1, 1) }, uTaille: { value: 2.4 } },
  };

  let actif = false;
  let images = null;          // la promesse du chargement des images, lancée à la première activation
  let pret = false;
  let composer = null;
  let ciel = null;
  const cielLeger = scene.background;
  const matieres = [];        // { matiere, definitions }
  const lueurs = [];          // { matiere, couleur }
  const verres = [];

  // --- Les matières du décor ---

  const regler = ({ matiere, definitions }) => {
    matiere.defines = actif && pret ? { REALISME: 1, ...definitions } : {};
    matiere.needsUpdate = true;
  };

  const brancher = (matiere, role, definitions, propres = {}) => {
    matiere.customProgramCacheKey = () => `realisme-${role}`;
    matiere.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, communs, propres);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${ENTETE_SOMMETS}\nvoid main() {`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SOMMETS}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${ENTETE_POINTS}\nvoid main() {`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${COULEUR}`)
        .replace('#include <envmap_fragment>', `${LUMIERE}\n#include <envmap_fragment>`);
    };
    const fiche = { matiere, definitions };
    matieres.push(fiche);
    regler(fiche);
  };

  // Quels points du haut de la rue sont du feuillage ? Ceux qui sont autour d'un arbre, au-dessus du tronc, et verts.
  function reperFeuillage(objet) {
    const geometrie = objet.geometry;
    const position = geometrie.getAttribute('position'), uv = geometrie.getAttribute('uv');
    const image = objet.material.map?.image;
    if (!image || !uv) return false;
    const T = 1024;
    const toile = document.createElement('canvas');
    toile.width = toile.height = T;
    const ctx = toile.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, T, T);
    const points = ctx.getImageData(0, 0, T, T).data;
    const vent = new Float32Array(position.count);
    const cle = (i) => `${Math.round(position.getX(i) * 500)},${Math.round(position.getY(i) * 500)},${Math.round(position.getZ(i) * 500)}`;
    const feuilles = new Set();
    const force = (i) => Math.min(1, (position.getY(i) - 2.7) / 2.6);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      if (y < 2.75 || Math.abs(x) > 3.42) continue;
      if (!PLAN.arbres.some(([ax, az]) => Math.hypot(x - ax, z - az) < 1.95)) continue;
      const k = (Math.min(T - 1, Math.floor(uv.getY(i) * T)) * T + Math.min(T - 1, Math.floor(uv.getX(i) * T))) * 4;
      const r = points[k], v = points[k + 1], b = points[k + 2];
      if (v > b * 1.25 && v >= r * 0.95) feuilles.add(cle(i));
    }
    // Le même point existe en plusieurs exemplaires (un par face) : tous doivent bouger ensemble, sinon le feuillage se déchire.
    let nombre = 0;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 2.75 || !feuilles.has(cle(i))) continue;
      vent[i] = force(i);
      nombre++;
    }
    if (!nombre) return false;
    geometrie.setAttribute('vent', new THREE.BufferAttribute(vent, 1));
    return true;
  }

  // Quels points sont sur une guirlande ? Ceux qui pendent au-dessus de la rue. Ils bougent d'autant plus qu'ils sont loin des murs.
  function repererGuirlande(objet) {
    const geometrie = objet.geometry;
    const position = geometrie.getAttribute('position');
    const vent = new Float32Array(position.count);
    let nombre = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i);
      if (y < 5.0 || y > 5.85 || Math.abs(x) > 3.2) continue;
      vent[i] = Math.max(0, 1 - (x / 3.2) ** 2);
      nombre++;
    }
    if (!nombre) return false;
    geometrie.setAttribute('vent', new THREE.BufferAttribute(vent, 1));
    return true;
  }

  kit.ecouterHabilles(({ objet, role }) => {
    const matiere = objet.material;
    if (role === 'decor') brancher(matiere, 'decor', { DECOR: 1 });
    else if (role === 'feuillage') brancher(matiere, 'feuillage', reperFeuillage(objet) ? { DECOR: 1, VENT: 1 } : { DECOR: 1 });
    else if (role === 'paves' || role === 'dalles') brancher(matiere, role, { SOL: 1 }, sols[role]);
    else if (role === 'verre') {
      brancher(matiere, 'verre', { VERRE: 1 });
      verres.push(objet);
    } else if (role === 'lueur') {
      // Les ampoules et les lanternes sont claires : elles rayonnent. Les fers forgés, sombres, ne changent pas.
      const couleur = matiere.color.clone();
      if (couleur.r * 0.21 + couleur.g * 0.72 + couleur.b * 0.07 > 0.45) {
        const fiche = { matiere, couleur };
        lueurs.push(fiche);
        allumer(fiche);
      }
      if (repererGuirlande(objet)) brancher(matiere, 'guirlande', { GUIRLANDE: 1 });
    }
    photographier();
  });

  function allumer({ matiere, couleur }) {
    matiere.color.copy(couleur).multiplyScalar(actif && pret ? 3.4 : 1);
  }

  // --- Les images ---

  const moyenne = (image) => {
    const toile = document.createElement('canvas');
    toile.width = toile.height = 32;
    const ctx = toile.getContext('2d');
    ctx.drawImage(image, 0, 0, 32, 32);
    const points = ctx.getImageData(0, 0, 32, 32).data;
    const somme = [0, 0, 0];
    for (let i = 0; i < points.length; i += 4) for (let c = 0; c < 3; c++) somme[c] += points[i + c] / 255;
    return somme.map((v) => v / (points.length / 4));
  };

  async function charger() {
    const chargeur = new THREE.TextureLoader();
    const lire = async (nom, couleur) => {
      const texture = await chargeur.loadAsync(`${dossier}${nom}.jpg`);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = couleur ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.anisotropy = kit.anisotropie;
      return texture;
    };
    const [grain, paves, pavesRelief, dalles, dallesRelief, imageCiel] = await Promise.all([
      lire('grain', false), lire('paves', true), lire('paves-relief', false), lire('dalles', true), lire('dalles-relief', false), lire('ciel', true),
    ]);
    communs.uGrain.value = grain;
    communs.uMoyenne.value = moyenne(grain.image)[1];
    // Chaque photo de sol est ramenée à la teinte de la charte : on garde ses nuances, pas sa couleur d'ensemble.
    const cible = new THREE.Color(TEINTE_SOL);
    for (const [sol, photo, relief] of [[sols.paves, paves, pavesRelief], [sols.dalles, dalles, dallesRelief]]) {
      const lineaire = moyenne(photo.image).map((v) => v ** 2.2);
      sol.uPhoto.value = photo;
      sol.uRelief.value = relief;
      sol.uTeinte.value.setRGB(cible.r / lineaire[0], cible.g / lineaire[1], cible.b / lineaire[2]);
    }
    // Le ciel : une photo à 360°, tournée pour que son soleil soit du côté d'où vient la lumière de la rue.
    imageCiel.wrapS = imageCiel.wrapT = THREE.ClampToEdgeWrapping;
    imageCiel.mapping = THREE.EquirectangularReflectionMapping;
    const toile = document.createElement('canvas');
    toile.width = 128;
    toile.height = 64;
    const ctx = toile.getContext('2d');
    ctx.drawImage(imageCiel.image, 0, 0, 128, 64);
    const points = ctx.getImageData(0, 0, 128, 32).data;
    let plusClair = 0, colonne = 64;
    for (let i = 0; i < points.length; i += 4) {
      const clarte = points[i] + points[i + 1] + points[i + 2];
      if (clarte > plusClair) {
        plusClair = clarte;
        colonne = (i / 4) % 128;
      }
    }
    ciel = { image: imageCiel, tour: ((colonne + 0.5) / 128 - 0.5) * Math.PI * 2 - Math.atan2(SOLEIL.z, SOLEIL.x) };
    pret = true;
  }

  // --- Le reflet : une vue de la rue à 360°, prise une fois le décor en place ---

  const cibleReflet = new THREE.WebGLCubeRenderTarget(512, {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const sonde = new THREE.CubeCamera(0.2, 160, cibleReflet);
  sonde.position.copy(SONDE);
  let attente = 0;
  function photographier() {
    if (!actif || !pret) return;
    // Le décor arrive morceau par morceau : on attend qu'il se soit posé.
    clearTimeout(attente);
    attente = setTimeout(() => {
      if (!actif) return;
      const visibles = [...verres, ...cache, feuilles].map((objet) => [objet, objet.visible]);
      for (const [objet] of visibles) objet.visible = false;
      communs.uEnv.value = null; // on ne lit pas l'image pendant qu'on la fabrique
      communs.uReflet.value = 0;
      sonde.update(renderer, scene);
      cartographier();
      for (const [objet, visible] of visibles) objet.visible = visible;
      communs.uEnv.value = cibleReflet.texture;
      communs.uReflet.value = 1;
      surChangement?.();
    }, 700);
  }

  // --- La lumière sur le personnage ---
  // Le décor a sa lumière peinte, mais le personnage est éclairé par le site : sans rien faire, il reste aussi clair
  // à l'ombre qu'au soleil. On relève donc une carte de la clarté du sol, vue du dessus, et on règle ses lampes dessus.

  const lampes = [];
  scene.traverse((objet) => {
    if (objet.isLight) lampes.push({ lampe: objet, base: objet.intensity });
  });
  const ambiance = scene.environmentIntensity;
  const CARTE = { minX: -13, maxX: 13, minZ: -54, maxZ: 11, pas: 0.25 };
  const colonnes = Math.round((CARTE.maxX - CARTE.minX) / CARTE.pas), rangees = Math.round((CARTE.maxZ - CARTE.minZ) / CARTE.pas);
  let clartes = null;
  let niveau = 1, dernier = 0;

  function cartographier() {
    const cible = new THREE.WebGLRenderTarget(colonnes, rangees);
    // Une vue du dessus, prise sous les plafonds et sous les feuillages : on ne voit que les sols.
    const vue = new THREE.OrthographicCamera(CARTE.minX, CARTE.maxX, -CARTE.minZ, -CARTE.maxZ, 0.05, 2.6);
    vue.position.set(0, 2.5, 0);
    vue.up.set(0, 0, -1);
    vue.lookAt(0, 0, 0);
    vue.updateMatrixWorld();
    renderer.setRenderTarget(cible);
    renderer.render(scene, vue);
    const points = new Uint8Array(colonnes * rangees * 4);
    renderer.readRenderTargetPixels(cible, 0, 0, colonnes, rangees, points);
    renderer.setRenderTarget(null);
    cible.dispose();
    clartes = new Float32Array(colonnes * rangees);
    for (let i = 0; i < clartes.length; i++) clartes[i] = (points[i * 4] * 0.2126 + points[i * 4 + 1] * 0.7152 + points[i * 4 + 2] * 0.0722) / 255;
  }

  // La clarté du sol autour d'un point, de 0 (noir) à 1 (blanc en plein soleil).
  function clarteAutour(x, z) {
    const i0 = Math.floor((x - CARTE.minX) / CARTE.pas), j0 = Math.floor((CARTE.maxZ - z) / CARTE.pas);
    let somme = 0, nombre = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        if (i < 0 || j < 0 || i >= colonnes || j >= rangees) continue;
        somme += clartes[j * colonnes + i];
        nombre++;
      }
    }
    return nombre ? somme / nombre : 0.6;
  }

  function eclairer(temps, position) {
    const voulu = actif && pret && clartes && position ? THREE.MathUtils.clamp(clarteAutour(position.x, position.z) / 0.6, 0.2, 1.1) : 1;
    const dt = Math.min(0.1, Math.max(0, temps - dernier));
    dernier = temps;
    niveau += (voulu - niveau) * Math.min(1, dt * 5);
    for (const { lampe, base } of lampes) lampe.intensity = base * niveau;
    scene.environmentIntensity = ambiance * niveau;
  }

  // --- Quelques feuilles qui tombent des arbres ---

  const NOMBRE_FEUILLES = 28;
  const forme = new THREE.Shape();
  forme.moveTo(0, -0.045);
  forme.quadraticCurveTo(0.034, -0.01, 0, 0.045);
  forme.quadraticCurveTo(-0.034, -0.01, 0, -0.045);
  const feuilles = new THREE.InstancedMesh(
    new THREE.ShapeGeometry(forme, 4),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
    NOMBRE_FEUILLES,
  );
  feuilles.frustumCulled = false;
  feuilles.visible = false;
  scene.add(feuilles);
  const tons = ['#5f8a3a', '#7a9a3f', '#4d7a34', '#9aa544', '#b79a3c'].map((ton) => new THREE.Color(ton));
  const chutes = Array.from({ length: NOMBRE_FEUILLES }, (_, i) => {
    const h = (k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1; // un hasard fixe par feuille
    const [ax, az] = PLAN.arbres[i % PLAN.arbres.length];
    feuilles.setColorAt(i, tons[i % tons.length]);
    return {
      x: ax + h(1) * 1.4, z: az + h(2) * 1.4,
      duree: 7 + Math.abs(h(3)) * 6, depart: Math.abs(h(4)) * 13, tour: 1.5 + Math.abs(h(5)) * 2.5, ampleur: 0.25 + Math.abs(h(6)) * 0.35,
    };
  });
  const pose = new THREE.Object3D();
  function fairetomber(temps) {
    for (let i = 0; i < NOMBRE_FEUILLES; i++) {
      const f = chutes[i];
      const t = ((temps + f.depart) % f.duree) / f.duree; // de 0 (dans l'arbre) à 1 (au sol)
      const repos = Math.max(0, (t - 0.8) / 0.2);          // sur la fin, la feuille est posée au sol
      const chute = Math.min(1, t / 0.8);
      const balance = (1 - repos) * f.ampleur;
      pose.position.set(
        f.x + Math.sin(temps * 1.3 + i) * balance + chute * 0.5,
        4.6 * (1 - chute) + 0.02,
        f.z + Math.cos(temps * 1.1 + i * 2.1) * balance,
      );
      if (repos > 0) pose.rotation.set(-Math.PI / 2, 0, i);
      else pose.rotation.set(temps * f.tour + i, temps * f.tour * 0.7, Math.sin(temps * 2 + i) * 0.8);
      pose.scale.setScalar(repos > 0 ? 1 - Math.max(0, repos - 0.6) / 0.4 : 1); // elle s'efface avant de repartir
      pose.updateMatrix();
      feuilles.setMatrixAt(i, pose.matrix);
    }
    feuilles.instanceMatrix.needsUpdate = true;
  }

  // --- L'affichage ---

  function dimensionner(largeur, hauteur) {
    if (!composer) return;
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(largeur, hauteur);
  }

  function appliquer() {
    const oui = actif && pret;
    for (const fiche of matieres) regler(fiche);
    for (const fiche of lueurs) allumer(fiche);
    if (oui && !composer) {
      const taille = renderer.getSize(new THREE.Vector2());
      composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(taille.x, taille.y, { type: THREE.HalfFloatType, samples: 4 }));
      composer.addPass(new RenderPass(scene, camera));
      // Seules les ampoules dépassent le seuil : le halo ne touche ni les murs, ni le ciel, ni le personnage.
      composer.addPass(new UnrealBloomPass(taille.clone(), 0.3, 0.55, 1.7));
      composer.addPass(new OutputPass());
    }
    feuilles.visible = oui;
    scene.background = oui ? ciel.image : cielLeger;
    scene.backgroundRotation.y = oui ? ciel.tour : 0;
    // En mode léger, moins de points à calculer ; en mode réaliste, toute la finesse de l'écran.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, oui ? 2 : 1.25));
    surChangement?.();
    photographier();
  }

  function activer(oui) {
    actif = oui;
    if (oui && !images) {
      images = charger().then(appliquer).catch((erreur) => {
        // Sans ses images, le mode réaliste ne s'active pas : le site reste comme en mode léger.
        console.error("Le mode réaliste n'a pas pu être chargé.", erreur);
      });
      return;
    }
    if (!oui || pret) appliquer();
  }

  function rendre(temps, position) {
    eclairer(temps, position);
    if (actif && pret && composer) {
      communs.uTemps.value = temps;
      fairetomber(temps);
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  return {
    activer, rendre, dimensionner,
    get anime() { return actif && pret; },
  };
}
