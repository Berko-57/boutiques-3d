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
const Z = new THREE.Vector3(0, 0, 1);

// Les photos de matières, une par couche. Dans l'ordre des couches de l'image empilée envoyée à la carte graphique.
const COUCHES = ['enduit', 'pierre', 'crepi', 'bois', 'ardoise', 'tuile', 'brique', 'ecorce'];
// Pour chaque genre de surface, dans l'ordre de GENRES de blender/rue.py :
// couche, taille d'un motif en mètres, force des nuances, force du relief, brillance.
const GENRES = [
  [0, 1.2, 0.8, 0.35, 0.03],   // lisse : enduit fin, peinture
  [1, 2.4, 0.9, 1.0, 0.03],    // pierre de taille
  [2, 1.5, 0.7, 0.9, 0.02],    // crépi
  [3, 1.4, 0.8, 0.8, 0.08],    // bois brut
  [3, 2.0, 0.3, 0.3, 0.22],    // boiserie peinte : le veinage se devine, la laque brille
  [4, 1.6, 0.9, 1.0, 0.16],    // ardoise
  [5, 1.4, 0.9, 1.1, 0.05],    // tuile
  [0, 0.5, 0.4, 0.3, 0.34],    // fonte
  [0, 2.0, 0.5, 0.2, 0.4],     // zinc
  [6, 1.2, 0.9, 1.0, 0.03],    // brique
  [7, 0.9, 1.0, 1.2, 0.02],    // écorce
  [0, 1.0, 0.0, 0.0, 0.02],    // feuillage : il a son propre moucheté
];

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
  precision highp sampler2DArray;
  uniform sampler2DArray uMatieres;   // une couche par matière : son relief (rouge, vert) et ses nuances (bleu)
  uniform vec4 uGenres[ 12 ];         // pour chaque genre de surface : couche, taille d'un motif en mètres, force des nuances, force du relief
  uniform float uBrillances[ 12 ];
  uniform float uMoyennes[ 8 ];
  #ifdef CARTE
    uniform sampler2D uCarte;         // de quel genre est chaque point du décor (voir blender/rue.py)
  #endif
  uniform samplerCube uEnv;
  uniform float uReflet;
  uniform vec3 uSoleil;
  #ifdef SOL
    uniform sampler2D uPhoto;
    uniform sampler2D uRelief;
    uniform sampler2D uHauteur;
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
#endif
`;

// Après la lecture de la couleur : la matière du décor (ses nuances, son relief), ou la photo des pavés.
const COULEUR = /* glsl */`
#ifdef REALISME
  #ifdef DECOR
    int genre = 0;
    #ifdef CARTE
      genre = int( texture2D( uCarte, vMapUv ).r * 12.75 + 0.5 );
    #endif
    vec4 reglage = uGenres[ genre ];
    vec3 versOeil = normalize( cameraPosition - vPosMonde );
    vec3 nGeo = normalize( cross( dFdx( vPosMonde ), dFdy( vPosMonde ) ) );
    nGeo *= sign( dot( nGeo, versOeil ) );
    // La photo de la matière est projetée par les trois côtés et mélangée selon l'orientation de la surface :
    // pas besoin de coordonnées, et les joints de pierre restent à l'horizontale.
    vec3 poids = pow( abs( nGeo ), vec3( 4.0 ) );
    poids /= poids.x + poids.y + poids.z;
    vec3 pm = vPosMonde / reglage.y;
    vec3 mx = texture( uMatieres, vec3( pm.zy, reglage.x ) ).rgb;
    vec3 my = texture( uMatieres, vec3( pm.xz, reglage.x ) ).rgb;
    vec3 mz = texture( uMatieres, vec3( pm.xy, reglage.x ) ).rgb;
    float nuance = dot( poids, vec3( mx.b, my.b, mz.b ) ) / uMoyennes[ int( reglage.x ) ];
    // Les nuances de la photo, plus de larges taches claires et sombres, comme sur un vrai mur.
    float matiere = 1.0 + ( nuance - 1.0 ) * reglage.z + ( bruit( vPosMonde * 0.7 ) - 0.5 ) * 0.22;
    // Le relief : la surface n'est plus plate, ses creux et ses bosses accrochent la lumière.
    vec2 rx = mx.rg * 2.0 - 1.0, ry = my.rg * 2.0 - 1.0, rz = mz.rg * 2.0 - 1.0;
    vec3 nDetail = normalize( nGeo + reglage.w * 1.4 * ( poids.x * vec3( 0.0, rx.y, rx.x ) + poids.y * vec3( ry.x, 0.0, ry.y ) + poids.z * vec3( rz.x, rz.y, 0.0 ) ) );
    // Au soleil, la lumière vient du soleil ; à l'ombre, du ciel, donc d'en haut.
    float auSoleilDecor = smoothstep( 0.2, 0.6, clarte( diffuseColor.rgb ) );
    vec3 versLumiere = normalize( mix( nGeo + vec3( 0.0, 0.9, 0.0 ), uSoleil, auSoleilDecor ) );
    matiere *= 1.0 + ( dot( nDetail, versLumiere ) - dot( nGeo, versLumiere ) ) * 1.3;
    // Le feuillage porte de vraies feuilles (voir plus bas) : dessous, il n'est plus que l'ombre de l'intérieur de l'arbre.
    if ( genre == 11 ) matiere = 0.58 + 0.3 * bruit( vPosMonde * 8.0 );
    diffuseColor.rgb *= clamp( matiere, 0.35, 1.6 );
  #endif
  #ifdef SOL
    vec3 versOeilSol = normalize( cameraPosition - vPosMonde );
    vec2 uvSol = vPosMonde.xz / uTaille;
    vec2 pente1 = dFdx( uvSol ), pente2 = dFdy( uvSol );
    // Les pavés ont une vraie épaisseur : on cherche, le long du regard, où il touche le relief (les joints sont en creux).
    vec2 glisse = versOeilSol.xz / max( versOeilSol.y, 0.22 ) * 0.022 / uTaille;
    // (lecture simple, au bon niveau de détail : dix lectures fines par point coûteraient trop cher)
    float niveauSol = log2( max( length( pente1 ), length( pente2 ) ) * 1024.0 );
    float profondeur = 0.0;
    for ( int i = 0; i < 6; i ++ ) {
      if ( profondeur >= 1.0 - textureLod( uHauteur, uvSol - glisse * profondeur, niveauSol ).r ) break;
      profondeur += 0.1667;
    }
    uvSol -= glisse * profondeur;
    float hauteurSol = textureLod( uHauteur, uvSol, niveauSol ).r;
    // Quelques flaques, dans les creux : le sol y est mouillé, plus sombre, et il reflète la rue.
    float flaque = smoothstep( 0.63, 0.69, bruit( vec3( vPosMonde.xz * 0.5, 2.0 ) ) * 0.8 + ( 1.0 - hauteurSol ) * 0.12 );
    diffuseColor.rgb = textureGrad( uPhoto, uvSol, pente1, pente2 ).rgb * uTeinte * ( 1.0 - 0.45 * flaque );
  #endif
#endif
`;

// Après la lumière : le relief des pavés et le reflet du ciel au sol, le reflet de la rue dans les vitrines.
const LUMIERE = /* glsl */`
#ifdef REALISME
  #ifdef DECOR
    // Un reflet de la rue sur ce qui brille : boiseries laquées, fonte, zinc, ardoise.
    float rasantDecor = 0.04 + 0.96 * pow( 1.0 - max( dot( nDetail, versOeil ), 0.0 ), 5.0 );
    outgoingLight += rasantDecor * uBrillances[ genre ] * uReflet * textureLod( uEnv, reflect( - versOeil, nDetail ), 3.0 ).rgb;
  #endif
  #ifdef SOL
    vec3 reliefSol = textureGrad( uRelief, uvSol, pente1, pente2 ).xyz * 2.0 - 1.0;
    vec3 nSol = normalize( mix( vec3( reliefSol.x * 1.6, reliefSol.z, reliefSol.y * 1.6 ), vec3( 0.0, 1.0, 0.0 ), flaque ) );
    // Le relief accroche le soleil : marqué en plein soleil, discret à l'ombre.
    float auSoleil = smoothstep( 0.35, 0.8, clarte( lightMapTexel.rgb ) );
    outgoingLight *= 1.08 + ( 0.3 + auSoleil ) * 0.9 * ( dot( nSol, uSoleil ) - uSoleil.y );
    // Le ciel se reflète un peu sur la pierre, surtout au loin ; dans une flaque, c'est un miroir.
    float rasantSol = 0.04 + 0.96 * pow( 1.0 - max( dot( nSol, versOeilSol ), 0.0 ), 5.0 );
    vec3 versReflet = reflect( - versOeilSol, nSol );
    outgoingLight += rasantSol * uReflet * 0.5 * ( 1.0 - flaque ) * textureLod( uEnv, versReflet, 4.5 ).rgb;
    outgoingLight += min( 1.0, rasantSol * 1.6 + 0.05 ) * uReflet * flaque * textureLod( uEnv, versReflet, 0.0 ).rgb;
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

export function creerRealisme({ renderer, scene, camera, kit, cache = [], surChangement, surSaccade }) {
  const dossier = `${import.meta.env.BASE_URL}realisme/`;
  const communs = {
    uTemps: { value: 0 },
    uMatieres: { value: null },
    uGenres: { value: GENRES.map(([couche, taille, nuances, relief]) => new THREE.Vector4(couche, taille, nuances, relief)) },
    uBrillances: { value: GENRES.map((genre) => genre[4]) },
    uMoyennes: { value: COUCHES.map(() => 0.5) },
    uEnv: { value: null },
    uReflet: { value: 0 },
    uSoleil: { value: SOLEIL },
  };
  const sols = {
    paves: { uPhoto: { value: null }, uRelief: { value: null }, uHauteur: { value: null }, uTeinte: { value: new THREE.Color(1, 1, 1) }, uTaille: { value: 3.0 } },
    dalles: { uPhoto: { value: null }, uRelief: { value: null }, uHauteur: { value: null }, uTeinte: { value: new THREE.Color(1, 1, 1) }, uTaille: { value: 2.4 } },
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

  const regler = (fiche) => {
    const { matiere, definitions } = fiche;
    if (actif && pret && fiche.preparer) {
      // Ce qui demande les images du mode réaliste se fait à la première activation.
      fiche.preparer(fiche);
      fiche.preparer = null;
    }
    matiere.defines = actif && pret ? { REALISME: 1, ...definitions } : {};
    matiere.needsUpdate = true;
  };

  const cartes = { bas: { value: null }, haut: { value: null } }; // de quel genre est chaque point du décor de la rue

  const brancher = (matiere, role, definitions, propres = {}, preparer = null) => {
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
    const fiche = { matiere, definitions, preparer };
    matieres.push(fiche);
    regler(fiche);
  };

  // Les points d'une image, pour les lire depuis le code.
  const lirePoints = (image, taille = image.width) => {
    const toile = document.createElement('canvas');
    toile.width = toile.height = taille;
    const ctx = toile.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, taille, taille);
    return { points: ctx.getImageData(0, 0, taille, taille).data, taille };
  };
  // Le genre de la surface à un endroit de l'image de lumière.
  const genreEn = (carte, u, v) => {
    const T = carte.taille;
    return Math.round(carte.points[(Math.min(T - 1, Math.floor(v * T)) * T + Math.min(T - 1, Math.floor(u * T))) * 4] / 20);
  };

  // Quels points du haut de la rue sont du feuillage ? L'image des genres le dit, triangle par triangle.
  function reperFeuillage(objet, carte) {
    const geometrie = objet.geometry;
    const position = geometrie.getAttribute('position'), uv = geometrie.getAttribute('uv'), index = geometrie.getIndex();
    if (!uv || !index) return false;
    const vent = new Float32Array(position.count);
    let nombre = 0;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
      if (genreEn(carte, u, v) !== 11) continue;
      // Le bas de la couronne tient au tronc ; plus on monte, plus ça bouge.
      for (const s of [a, b, c]) vent[s] = THREE.MathUtils.clamp((position.getY(s) - 2.7) / 2.6, 0, 1);
      nombre++;
    }
    if (!nombre) return false;
    geometrie.setAttribute('vent', new THREE.BufferAttribute(vent, 1));
    return true;
  }

  // --- De vraies feuilles ---
  // Les arbres et les buis sortent de Blender en volumes lisses. On y sème des milliers de petites cartes
  // portant chacune une touffe de feuilles, teintées par la lumière peinte à cet endroit : soleil dessus, ombre dessous.

  const hasardFixe = (graine) => () => {
    graine = (graine * 1664525 + 1013904223) % 4294967296;
    return graine / 4294967296;
  };

  // L'image d'une touffe : quelques feuilles. La couleur et la découpe sont dessinées à part puis réunies,
  // pour que le bord des feuilles garde la couleur des feuilles (sinon un liseré clair apparaît autour).
  function imageFeuilles() {
    const T = 256;
    const [teinte, decoupe] = [0, 1].map(() => {
      const toile = document.createElement('canvas');
      toile.width = toile.height = T;
      return toile.getContext('2d', { willReadFrequently: true });
    });
    teinte.fillStyle = 'rgb(205, 205, 205)';
    teinte.fillRect(0, 0, T, T);
    decoupe.fillStyle = '#000';
    decoupe.fillRect(0, 0, T, T);
    const hasard = hasardFixe(11);
    for (let i = 0; i < 9; i++) {
      const x = 128 + (hasard() - 0.5) * 150, y = 128 + (hasard() - 0.5) * 150, angle = hasard() * Math.PI * 2;
      const longueur = 46 + hasard() * 22, largeur = longueur * (0.42 + hasard() * 0.12);
      const clair = 205 + Math.floor(hasard() * 50);
      for (const ctx of [teinte, decoupe]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -longueur);
        ctx.bezierCurveTo(largeur, -longueur * 0.45, largeur * 0.85, longueur * 0.5, 0, longueur);
        ctx.bezierCurveTo(-largeur * 0.85, longueur * 0.5, -largeur, -longueur * 0.45, 0, -longueur);
        if (ctx === decoupe) {
          ctx.fillStyle = '#fff';
          ctx.fill();
        } else {
          const fond = ctx.createLinearGradient(-largeur, 0, largeur, 0);
          fond.addColorStop(0, `rgb(${clair - 30}, ${clair - 30}, ${clair - 30})`);
          fond.addColorStop(0.5, `rgb(${clair}, ${clair}, ${clair})`);
          fond.addColorStop(1, `rgb(${clair - 25}, ${clair - 25}, ${clair - 25})`);
          ctx.fillStyle = fond;
          ctx.lineWidth = 6;
          ctx.strokeStyle = `rgb(${clair - 30}, ${clair - 30}, ${clair - 30})`;
          ctx.stroke(); // la couleur déborde un peu de la découpe
          ctx.fill();
          ctx.strokeStyle = 'rgba(120, 120, 120, 0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -longueur * 0.9);
          ctx.lineTo(0, longueur * 0.9);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    const points = teinte.getImageData(0, 0, T, T).data, masque = decoupe.getImageData(0, 0, T, T).data;
    for (let n = 0; n < points.length; n += 4) points[n + 3] = masque[n];
    const texture = new THREE.DataTexture(new Uint8Array(points.buffer), T, T, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = kit.anisotropie;
    texture.needsUpdate = true;
    return texture;
  }

  const matiereFeuilles = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, alphaTest: 0.4, toneMapped: false });
  matiereFeuilles.onBeforeCompile = (shader) => {
    shader.uniforms.uTemps = communs.uTemps;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uTemps;\nvoid main() {')
      .replace('#include <project_vertex>', /* glsl */`
        vec4 mvPosition = instanceMatrix * vec4( transformed, 1.0 );
        // Le même balancement que le volume de l'arbre, plus un frémissement propre à chaque touffe.
        vec3 centre = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
        float prise = clamp( ( centre.y - 2.7 ) / 2.6, 0.0, 1.0 );
        float lent = sin( uTemps * 0.9 + centre.z * 0.21 + centre.x * 0.3 ) * 0.6 + sin( uTemps * 1.7 + centre.z * 0.13 ) * 0.4;
        float vif = sin( uTemps * 3.1 + centre.x * 2.3 + centre.y * 1.9 + centre.z * 2.7 );
        mvPosition.x += prise * ( lent * 0.06 + vif * 0.012 );
        mvPosition.z += prise * ( lent * 0.035 + cos( uTemps * 2.6 + centre.x * 1.7 + centre.y * 2.9 ) * 0.012 );
        mvPosition.y += prise * vif * 0.008;
        vec3 face = normalize( mat3( instanceMatrix ) * vec3( 0.0, 0.0, 1.0 ) );
        mvPosition.xyz += face * sin( uTemps * 4.3 + centre.x * 13.0 + centre.y * 7.0 + centre.z * 17.0 ) * 0.022 * ( 0.3 + prise ) * ( uv.y + 0.3 );
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;
      `);
    // De loin, l'image des feuilles devient floue et la touffe se viderait : on la regarnit, sinon l'arbre grésille.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      diffuseColor.a *= 1.0 + 0.45 * max( 0.0, log2( max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) * 256.0 ) );
    `);
  };
  const feuillages = [];

  // Sème des touffes de feuilles sur tout ce que l'image des genres dit être du feuillage.
  function semerFeuilles(objet, carte, { parMetre, taille }) {
    const geometrie = objet.geometry;
    const position = geometrie.getAttribute('position'), uv = geometrie.getAttribute('uv'), index = geometrie.getIndex();
    if (!uv || !index || !objet.material.map?.image) return;
    matiereFeuilles.map ??= imageFeuilles();
    const teintes = lirePoints(objet.material.map.image, 2048);
    const hasard = hasardFixe(7);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), normale = new THREE.Vector3(), point = new THREE.Vector3();
    const poses = [], couleurs = [];
    const pose = new THREE.Object3D(), penche = new THREE.Quaternion(), axe = new THREE.Vector3(), couleur = new THREE.Color();
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (genreEn(carte, (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3) !== 11) continue;
      A.fromBufferAttribute(position, a);
      B.fromBufferAttribute(position, b);
      C.fromBufferAttribute(position, c);
      normale.subVectors(B, A).cross(point.subVectors(C, A));
      const surface = normale.length() / 2;
      normale.normalize();
      let nombre = surface * parMetre;
      nombre = Math.floor(nombre) + (hasard() < nombre % 1 ? 1 : 0);
      for (let k = 0; k < nombre; k++) {
        let p = hasard(), q = hasard();
        if (p + q > 1) {
          p = 1 - p;
          q = 1 - q;
        }
        const r = 1 - p - q;
        pose.position.copy(A).multiplyScalar(r).addScaledVector(B, p).addScaledVector(C, q).addScaledVector(normale, taille * (0.1 + hasard() * 0.35));
        // La touffe suit à peu près la surface, penchée au hasard, tournée au hasard.
        pose.quaternion.setFromUnitVectors(Z, normale);
        axe.set(hasard() - 0.5, hasard() - 0.5, 0).normalize();
        pose.quaternion.multiply(penche.setFromAxisAngle(axe, (hasard() - 0.5) * 1.5));
        pose.quaternion.multiply(penche.setFromAxisAngle(Z, hasard() * Math.PI * 2));
        pose.scale.setScalar(taille * (0.75 + hasard() * 0.6));
        pose.updateMatrix();
        poses.push(pose.matrix.clone());
        // Sa teinte : la lumière peinte à cet endroit, un peu plus claire ou plus jaune d'une touffe à l'autre.
        const rr = r * 0.4 + 0.2, pp = p * 0.4 + 0.2, qq = q * 0.4 + 0.2; // vers le milieu du triangle, pour ne pas déborder sur le voisin dans l'image
        const u = uv.getX(a) * rr + uv.getX(b) * pp + uv.getX(c) * qq, v = uv.getY(a) * rr + uv.getY(b) * pp + uv.getY(c) * qq;
        const T = teintes.taille, n = (Math.min(T - 1, Math.floor(v * T)) * T + Math.min(T - 1, Math.floor(u * T))) * 4;
        const eclat = 1.0 + hasard() * 0.4;
        couleur.setRGB(teintes.points[n] / 255, teintes.points[n + 1] / 255, teintes.points[n + 2] / 255, THREE.SRGBColorSpace);
        couleur.r *= eclat * (1 + hasard() * 0.25);
        couleur.g *= eclat;
        couleur.b *= eclat * 0.85;
        couleurs.push(couleur.clone());
      }
    }
    if (!poses.length) return;
    const touffes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), matiereFeuilles, poses.length);
    poses.forEach((matrice, i) => {
      touffes.setMatrixAt(i, matrice);
      touffes.setColorAt(i, couleurs[i]);
    });
    touffes.computeBoundingSphere();
    touffes.visible = actif && pret; // si la rue arrive après l'activation, personne d'autre ne les montrera
    objet.parent.add(touffes);
    feuillages.push(touffes);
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
    else if (role === 'decor-bas') {
      // Les buis en pot sont dans le décor du bas : ils reçoivent de petites feuilles serrées.
      brancher(matiere, role, { DECOR: 1, CARTE: 1 }, { uCarte: cartes.bas }, () => {
        semerFeuilles(objet, lirePoints(cartes.bas.value.image), { parMetre: 360, taille: 0.13 });
      });
    } else if (role === 'decor-haut') {
      // Le feuillage des arbres est dans le décor du haut : le vent l'agite, et il reçoit ses feuilles.
      brancher(matiere, role, { DECOR: 1, CARTE: 1 }, { uCarte: cartes.haut }, (fiche) => {
        const carte = lirePoints(cartes.haut.value.image);
        if (reperFeuillage(objet, carte)) fiche.definitions.VENT = 1;
        semerFeuilles(objet, carte, { parMetre: 75, taille: 0.26 });
      });
    } else if (role === 'paves' || role === 'dalles') brancher(matiere, role, { SOL: 1 }, sols[role]);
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
    const lireCarte = async (nom) => {
      const texture = await chargeur.loadAsync(`${import.meta.env.BASE_URL}rue/genres-${nom}.png`);
      texture.flipY = false; // même sens que les images de lumière
      texture.colorSpace = THREE.NoColorSpace;
      texture.magFilter = texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      return texture;
    };
    const images = new THREE.ImageLoader();
    const [paves, pavesRelief, pavesHauteur, dalles, dallesRelief, dallesHauteur, imageCiel, carteBas, carteHaut, photos] = await Promise.all([
      lire('paves', true), lire('paves-relief', false), lire('paves-hauteur', false),
      lire('dalles', true), lire('dalles-relief', false), lire('dalles-hauteur', false),
      lire('ciel', true), lireCarte('bas'), lireCarte('haut'),
      Promise.all(COUCHES.flatMap((nom) => [images.loadAsync(`${dossier}${nom}.jpg`), images.loadAsync(`${dossier}${nom}-relief.jpg`)])),
    ]);
    cartes.bas.value = carteBas;
    cartes.haut.value = carteHaut;
    sols.paves.uHauteur.value = pavesHauteur;
    sols.dalles.uHauteur.value = dallesHauteur;

    // Les photos de matières sont empilées en une seule image à couches. Dans chaque couche :
    // le relief dans le rouge et le vert, les nuances de la photo (sa clarté) dans le bleu.
    const T = 1024;
    const donnees = new Uint8Array(T * T * 4 * COUCHES.length);
    const planche = document.createElement('canvas');
    planche.width = planche.height = T;
    const trait = planche.getContext('2d', { willReadFrequently: true });
    for (let k = 0; k < COUCHES.length; k++) {
      trait.drawImage(photos[k * 2], 0, 0, T, T);
      const photo = trait.getImageData(0, 0, T, T).data;
      trait.drawImage(photos[k * 2 + 1], 0, 0, T, T);
      const relief = trait.getImageData(0, 0, T, T).data;
      let somme = 0;
      for (let y = 0; y < T; y++) {
        const sortie = (k * T + (T - 1 - y)) * T * 4, entree = y * T * 4; // la première ligne d'une image est en haut, celle d'une texture en bas
        for (let x = 0; x < T * 4; x += 4) {
          const nuance = photo[entree + x] * 0.2126 + photo[entree + x + 1] * 0.7152 + photo[entree + x + 2] * 0.0722;
          donnees[sortie + x] = relief[entree + x];
          donnees[sortie + x + 1] = relief[entree + x + 1];
          donnees[sortie + x + 2] = nuance;
          donnees[sortie + x + 3] = 255;
          somme += nuance;
        }
      }
      communs.uMoyennes.value[k] = somme / (T * T) / 255;
      await new Promise((suite) => setTimeout(suite)); // on laisse l'écran respirer entre deux couches
    }
    const empilees = new THREE.DataArrayTexture(donnees, T, T, COUCHES.length);
    empilees.wrapS = empilees.wrapT = THREE.RepeatWrapping;
    empilees.magFilter = THREE.LinearFilter;
    empilees.minFilter = THREE.LinearMipmapLinearFilter;
    empilees.generateMipmaps = true;
    empilees.anisotropy = kit.anisotropie;
    empilees.needsUpdate = true;
    communs.uMatieres.value = empilees;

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
      const visibles = [...verres, ...cache, feuilles, ombre].map((objet) => [objet, objet.visible]);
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

  // L'ombre du personnage : une vraie ombre portée, calculée à chaque image, sur un sol invisible qui le suit.
  // Elle n'existe qu'au soleil : à l'ombre d'un immeuble, elle s'efface.
  const soleil = lampes.map(({ lampe }) => lampe).filter((lampe) => lampe.isDirectionalLight).sort((a, b) => b.intensity - a.intensity)[0] ?? null;
  const placeSoleil = soleil ? { position: soleil.position.clone(), cible: soleil.target.position.clone() } : null;
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShadowMaterial({ opacity: 0, transparent: true, depthWrite: false }));
  ombre.rotation.x = -Math.PI / 2;
  ombre.receiveShadow = true;
  ombre.renderOrder = 1;
  ombre.visible = false;
  scene.add(ombre);
  if (soleil) {
    renderer.shadowMap.enabled = true;
    soleil.shadow.mapSize.set(1024, 1024);
    Object.assign(soleil.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 30 });
    soleil.shadow.camera.updateProjectionMatrix();
    soleil.shadow.bias = -0.0006;
    soleil.shadow.normalBias = 0.02;
    soleil.shadow.radius = 4;
    if (!soleil.target.parent) scene.add(soleil.target);
  }
  let forceOmbre = 0;
  const douces = () => cache.map((objet) => objet.getObjectByName('ombre douce')).filter(Boolean);

  function eclairer(temps, position) {
    const oui = actif && pret && clartes && position;
    const voulu = oui ? THREE.MathUtils.clamp(clarteAutour(position.x, position.z) / 0.6, 0.2, 1.1) : 1;
    const dt = Math.min(0.1, Math.max(0, temps - dernier));
    dernier = temps;
    niveau += (voulu - niveau) * Math.min(1, dt * 5);
    for (const { lampe, base } of lampes) lampe.intensity = base * niveau;
    scene.environmentIntensity = ambiance * niveau;
    if (!soleil) return;
    if (oui) {
      // Le soleil du personnage vient du même côté que celui du décor, et le suit.
      soleil.target.position.set(position.x, 0.9, position.z);
      soleil.position.copy(soleil.target.position).addScaledVector(SOLEIL, 14);
      // L'ombre tombe un peu plus loin que les pieds : c'est là qu'on regarde si le sol est au soleil.
      const auSoleil = THREE.MathUtils.smoothstep(clarteAutour(position.x - SOLEIL.x * 1.2, position.z - SOLEIL.z * 1.2), 0.16, 0.27); // à l'ombre : autour de 0,1 ; au soleil : 0,3 à 0,4
      forceOmbre += (auSoleil - forceOmbre) * Math.min(1, dt * 6);
      ombre.material.opacity = 0.46 * forceOmbre;
      ombre.position.set(position.x, 0.016, position.z);
      // Sous les pieds, l'ombre douce ne reste que comme un léger contact quand la vraie ombre est là.
      for (const douce of douces()) douce.material.opacity = 1 - 0.65 * forceOmbre;
    } else {
      for (const douce of douces()) douce.material.opacity = 1;
      soleil.position.copy(placeSoleil.position);
      soleil.target.position.copy(placeSoleil.cible);
    }
  }

  // Si l'affichage saccade pendant plusieurs secondes, on prévient : le site passera de lui-même en mode léger.
  let lentes = 0, comptees = 0, alertes = 0, avant = 0;
  function surveiller(temps) {
    const duree = temps - avant;
    avant = temps;
    if (duree <= 0 || duree > 0.25) return; // onglet caché, reprise : on ne compte pas
    comptees++;
    if (duree > 0.036) lentes++;
    if (comptees < 90) return;
    alertes = lentes > 60 ? alertes + 1 : 0;
    lentes = comptees = 0;
    if (alertes >= 3) {
      alertes = 0;
      surSaccade?.();
    }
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
    for (const touffes of feuillages) touffes.visible = oui;
    ombre.visible = oui;
    if (soleil) soleil.castShadow = oui;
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
      surveiller(temps);
      fairetomber(temps);
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  return {
    activer, rendre, dimensionner,
    clarte: (x, z) => (clartes ? clarteAutour(x, z) : null), // pour les essais
    get anime() { return actif && pret; },
  };
}
