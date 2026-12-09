import KIT from './kit-boutique.json';

// Le plan d'une boutique que son commerçant aménage lui-même (Espace boutique, écran « Aménagement »).
//
// Ici : les règles seulement, sans 3D. Quels meubles existent, où l'on a le droit de les poser, ce qu'ils exposent.
// L'éditeur (src/espace/amenagement.js) et la boutique en 3D (src/amenagement.js) s'en servent tous les deux :
// ce que l'éditeur accepte est exactement ce que la boutique sait construire.
//
// Repère : celui des boutiques du site. Le sol est centré sur l'origine, x va vers la droite quand on entre,
// la façade et la porte sont du côté +z, le mur du fond du côté -z. Les distances sont en mètres.
//
// Un aménagement : { kit, meubles: [{ id, type, x, z, tour, articles: [identifiants] }] }
// - kit : la boutique dont on prend le mobilier (public/boutiques/<kit>/kit.glb, fabriqué par blender/boutique.py -- <boutique> kit) ;
// - x, z : où est posé le meuble ; tour : nombre de quarts de tour (0 : devant tourné vers la rue,
//   1 : adossé au mur de gauche, 2 : dos à la rue, 3 : adossé au mur de droite).
// Les tailles et les points d'accroche viennent de src/kit-boutique.json, écrit par Blender avec les modèles.

export const SALLE = { largeur: 10, profondeur: 8, hauteur: 3.2, demiPorte: 0.75 };
/** Le pas de la grille sur laquelle on déplace les meubles. */
export const PAS = 0.5;
/** La largeur du passage à garder libre : celle qu'il faut à un fauteuil roulant. */
export const PASSAGE = 0.9;
export const MAX_MEUBLES = 16;

/**
 * Les meubles proposés. `places` : combien d'articles différents le meuble expose ;
 * `expose` : 'suspendu' (sur cintre : des vêtements seulement) ou 'pose' (vêtements pliés et accessoires).
 */
export const MEUBLES = {
  portant: { nom: 'Portant', un: 'un portant', le: 'Le portant', role: 'Sur cintres. 2 articles.', places: 2, expose: 'suspendu' },
  mural: { nom: 'Présentoir mural', un: 'un présentoir mural', le: 'Le présentoir mural', role: 'À plat, sur cintres et pliés. 2 articles.', places: 2, expose: 'suspendu', haut: true },
  valet: { nom: 'Présentoir sur pied', un: 'un présentoir sur pied', le: 'Le présentoir sur pied', role: 'Une pièce de face, mise en avant.', places: 1, expose: 'suspendu' },
  table: { nom: 'Table', un: 'une table', le: 'La table', role: 'Pliés ou posés. 3 articles.', places: 3, expose: 'pose' },
  socle: { nom: 'Socle sous cloche', un: 'un socle', le: 'Le socle', role: 'Un petit article, sous verre.', places: 1, expose: 'pose' },
  buffet: { nom: 'Buffet', un: 'un buffet', le: 'Le buffet', role: 'Accessoires ou piles. 3 articles.', places: 3, expose: 'pose' },
  cabine: { nom: 'Cabine d’essayage', un: 'une cabine d’essayage', le: 'La cabine', role: 'Un rideau, un miroir.', places: 0, haut: true },
  miroir: { nom: 'Miroir sur pied', un: 'un miroir', le: 'Le miroir', role: 'Pour se voir en entier.', places: 0 },
  banc: { nom: 'Banc', un: 'un banc', le: 'Le banc', role: 'Pour s’asseoir.', places: 0 },
  plante: { nom: 'Plante', un: 'une plante', le: 'La plante', role: 'Un peu de vert.', places: 0 },
  tapis: { nom: 'Tapis', un: 'un tapis', le: 'Le tapis', role: 'Sous les meubles.', places: 0, auSol: true },
  comptoir: { nom: 'Comptoir', un: 'un comptoir', le: 'Le comptoir', role: 'Là où l’on accueille les visiteurs.', places: 0, unique: true },
};

/** Les ambiances proposées à une boutique qui n'a pas encore son mobilier à elle. */
export const AMBIANCES = [
  { kit: 'grand-air', nom: 'Galerie', role: 'Béton clair, bois blond, métal.' },
  { kit: 'maison-colette', nom: 'Salon', role: 'Parquet, tons chauds.' },
  { kit: 'bleu-minuit', nom: 'Nuit', role: 'Murs sombres, bois foncé.' },
];
const KITS = new Set(Object.keys(KIT.marques));
/** Le mobilier qu'une boutique utilise : le sien si elle en a un, sinon l'ambiance qu'elle a choisie. */
export const kitDe = (idBoutique, choisi) => (KITS.has(idBoutique) ? idBoutique : KITS.has(choisi) ? choisi : AMBIANCES[0].kit);

const arrondi = (n) => Math.round(n * 1000) / 1000;
const demiL = SALLE.largeur / 2, demiP = SALLE.profondeur / 2;

/** Un point du meuble (repère du meuble) dans la boutique. */
export function dansLaSalle(meuble, x, z) {
  const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][meuble.tour & 3];
  return [arrondi(meuble.x + x * c + z * s), arrondi(meuble.z - x * s + z * c)];
}
/** La direction vers laquelle le devant du meuble est tourné. */
export const devantDe = (meuble) => [[0, 1], [1, 0], [0, -1], [-1, 0]][meuble.tour & 3];

function rectTourne(meuble, [x0, z0, x1, z1]) {
  const [ax, az] = dansLaSalle(meuble, x0, z0);
  const [bx, bz] = dansLaSalle(meuble, x1, z1);
  return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
}
/** La place que le meuble prend au sol : [x mini, z mini, x maxi, z maxi]. */
export const emprise = (meuble) => rectTourne(meuble, KIT.meubles[meuble.type].emprise);
export const hauteurDe = (type) => KIT.meubles[type].taille[1];

// Devant le comptoir, la place de la personne qui tient la boutique : rien d'autre ne s'y pose.
const [VX, , VZ] = KIT.meubles.comptoir.accroches.vendeur[0];
const placeVendeur = (comptoir) => rectTourne(comptoir, [VX - 0.4, KIT.meubles.comptoir.emprise[3], VX + 0.4, VZ + 0.4]);
/** Où se tient la personne qui tient la boutique. */
export const vendeurDe = (amenagement) => {
  const comptoir = amenagement.meubles.find((m) => m.type === 'comptoir');
  return comptoir ? dansLaSalle(comptoir, VX, VZ) : [2, 1.4];
};

// La zone de l'entrée : elle reste dégagée.
const ENTREE = [-1, demiP - 1.2, 1, demiP];

const seTouchent = (a, b, marge = 0.02) => a[0] < b[2] - marge && b[0] < a[2] - marge && a[1] < b[3] - marge && b[1] < a[3] - marge;

/** Remet le meuble sur la grille, et l'adosse au mur s'il en est tout près ou s'il dépasse. Renvoie une copie. */
export function caler(meuble) {
  const pose = { ...meuble, x: Math.round(meuble.x / PAS) * PAS, z: Math.round(meuble.z / PAS) * PAS, tour: meuble.tour & 3 };
  const [x0, z0, x1, z1] = emprise(pose);
  // Tout près d'un mur, le meuble s'y adosse : pas de fente où rien ne passe.
  const AIMANT = 0.3;
  if (x0 < -demiL + AIMANT) pose.x += -demiL - x0;
  else if (x1 > demiL - AIMANT) pose.x -= x1 - demiL;
  if (z0 < -demiP + AIMANT) pose.z += -demiP - z0;
  else if (z1 > demiP - AIMANT) pose.z -= z1 - demiP;
  pose.x = arrondi(pose.x);
  pose.z = arrondi(pose.z);
  return pose;
}

// ---------------------------------------------------------------- Le passage
// On quadrille le sol (10 cm) et on cherche par où passe un rond de 90 cm de diamètre, de l'entrée au comptoir.

const CASE = 0.1;
const NX = Math.round(SALLE.largeur / CASE), NZ = Math.round(SALLE.profondeur / CASE);
const centre = (i, j) => [-demiL + (i + 0.5) * CASE, -demiP + (j + 0.5) * CASE];
const caseDe = (x, z) => [
  Math.min(NX - 1, Math.max(0, Math.floor((x + demiL) / CASE))),
  Math.min(NZ - 1, Math.max(0, Math.floor((z + demiP) / CASE))),
];

function parcourir(rects) {
  const r = PASSAGE / 2;
  const libre = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++) {
      const [x, z] = centre(i, j);
      // Les murs. La porte fait exception : on arrive par elle.
      const dansLaPorte = Math.abs(x) <= SALLE.demiPorte - r + 0.01 && z > demiP - r;
      let ok = dansLaPorte || (Math.abs(x) <= demiL - r && Math.abs(z) <= demiP - r);
      for (let k = 0; ok && k < rects.length; k++) {
        const [x0, z0, x1, z1] = rects[k];
        const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1);
        if (dx * dx + dz * dz < r * r - 1e-6) ok = false;
      }
      libre[j * NX + i] = ok ? 1 : 0;
    }
  }
  // Depuis la porte, de proche en proche.
  const d = new Int32Array(NX * NZ).fill(-1);
  const [i0, j0] = caseDe(0, demiP - 0.05);
  const file = [];
  if (libre[j0 * NX + i0]) {
    d[j0 * NX + i0] = 0;
    file.push(j0 * NX + i0);
  }
  for (let n = 0; n < file.length; n++) {
    const c = file[n], i = c % NX, j = (c - i) / NX;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
      const v = b * NX + a;
      if (!libre[v] || d[v] >= 0) continue;
      d[v] = d[c] + 1;
      file.push(v);
    }
  }
  /** La case atteignable la plus proche du point, à moins de `rayon` : [x, z], ou rien. */
  const pres = (x, z, rayon) => {
    const [ci, cj] = caseDe(x, z);
    const n = Math.ceil(rayon / CASE);
    let mieux = null, dMieux = rayon * rayon;
    for (let j = Math.max(0, cj - n); j <= Math.min(NZ - 1, cj + n); j++) {
      for (let i = Math.max(0, ci - n); i <= Math.min(NX - 1, ci + n); i++) {
        if (d[j * NX + i] < 0) continue;
        const [px, pz] = centre(i, j);
        const dd = (px - x) ** 2 + (pz - z) ** 2;
        if (dd <= dMieux) {
          dMieux = dd;
          mieux = [i, j];
        }
      }
    }
    return mieux;
  };
  /** Le chemin de la porte à cette case, en quelques points. */
  const chemin = ([i, j]) => {
    const points = [];
    let c = j * NX + i;
    while (c >= 0 && d[c] >= 0) {
      const ci = c % NX, cj = (c - ci) / NX;
      points.push(centre(ci, cj).map(arrondi));
      if (d[c] === 0) break;
      let suivant = -1;
      for (const [di, dj] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const a = ci + di, b = cj + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        if (d[b * NX + a] === d[c] - 1) {
          suivant = b * NX + a;
          break;
        }
      }
      c = suivant;
    }
    points.reverse();
    // On tend le fil : d'un point, on va droit au plus lointain que l'on peut rejoindre sans rien toucher.
    const droit = ([ax, az], [bx, bz]) => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CASE / 2));
      for (let k = 1; k < n; k++) {
        const [ci, cj] = caseDe(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
        if (!libre[cj * NX + ci]) return false;
      }
      return true;
    };
    const tendu = [points[0]];
    for (let n = 0; n < points.length - 1;) {
      let loin = n + 1;
      for (let m = points.length - 1; m > n + 1; m--) {
        if (droit(points[n], points[m])) {
          loin = m;
          break;
        }
      }
      tendu.push(points[loin]);
      n = loin;
    }
    return tendu;
  };
  return { pres, chemin };
}

// Le point où l'on se place pour regarder un meuble : devant lui, à un pas.
function devantLeMeuble(meuble, recul = 0.75) {
  const [, , , zDevant] = KIT.meubles[meuble.type].emprise;
  const [x0, , x1] = KIT.meubles[meuble.type].emprise;
  return dansLaSalle(meuble, (x0 + x1) / 2, zDevant + recul);
}

/**
 * Regarde si l'aménagement est permis.
 * Renvoie : `ok`, `problemes` (ce qui empêche de le garder, en clair), `conseils` (ce qui pourrait être mieux),
 * `enCause` (les identifiants des meubles fautifs), `chemin` (le passage de l'entrée au comptoir, pour le dessiner),
 * `postes` (pour chaque meuble : où se placer pour le regarder), `acces` (pour chaque meuble qui expose : peut-on s'en approcher ?)
 * et `approcher(x, z, rayon)` : le point le plus proche où l'on peut se tenir.
 */
export function verifier(amenagement) {
  const meubles = amenagement.meubles;
  const problemes = [];
  const conseils = [];
  const enCause = new Set();
  const nom = (m) => MEUBLES[m.type].le;
  const bas = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);

  const pleins = meubles.filter((m) => !MEUBLES[m.type].auSol);
  const places = pleins.map((m) => ({ meuble: m, rect: emprise(m) }));
  const comptoir = meubles.find((m) => m.type === 'comptoir');
  const vendeur = comptoir ? placeVendeur(comptoir) : null;

  for (const { meuble, rect } of places) {
    if (rect[0] < -demiL - 0.001 || rect[2] > demiL + 0.001 || rect[1] < -demiP - 0.001 || rect[3] > demiP + 0.001) {
      problemes.push(`${nom(meuble)} dépasse des murs.`);
      enCause.add(meuble.id);
    }
  }
  for (let a = 0; a < places.length; a++) {
    for (let b = a + 1; b < places.length; b++) {
      if (!seTouchent(places[a].rect, places[b].rect)) continue;
      problemes.push(`${nom(places[a].meuble)} et ${bas(nom(places[b].meuble))} se chevauchent.`);
      enCause.add(places[a].meuble.id).add(places[b].meuble.id);
    }
  }
  for (const { meuble, rect } of places) {
    if (seTouchent(rect, ENTREE)) {
      problemes.push(`${nom(meuble)} est devant l’entrée. L’entrée doit rester dégagée.`);
      enCause.add(meuble.id);
    }
    if (vendeur && meuble !== comptoir && seTouchent(rect, vendeur)) {
      problemes.push(`${nom(meuble)} prend la place de la personne qui tient la boutique, devant le comptoir.`);
      enCause.add(meuble.id);
    }
  }
  if (vendeur && (vendeur[0] < -demiL || vendeur[2] > demiL || vendeur[1] < -demiP || vendeur[3] > demiP)) {
    problemes.push('Le comptoir est trop près du mur : il faut de la place devant, pour la personne qui tient la boutique.');
    enCause.add(comptoir.id);
  }
  if (vendeur && seTouchent(vendeur, ENTREE)) {
    problemes.push('Le comptoir est tourné vers l’entrée, trop près : il la bouche.');
    enCause.add(comptoir.id);
  }

  const { pres, chemin } = parcourir([...places.map((p) => p.rect), ...(vendeur ? [vendeur] : [])]);
  let trace = [];
  if (comptoir) {
    const [vx, vz] = dansLaSalle(comptoir, VX, VZ);
    const arrivee = pres(vx, vz, 1.3);
    if (arrivee) trace = chemin(arrivee);
    else if (!problemes.length) {
      problemes.push(`Il n’y a plus de passage de ${PASSAGE * 100} cm entre l’entrée et le comptoir. C’est la place qu’il faut à un fauteuil roulant.`);
      enCause.add(comptoir.id);
    }
  }

  const postes = {};
  const acces = {};
  for (const m of pleins) {
    const [px, pz] = devantLeMeuble(m);
    const proche = pres(px, pz, 0.6);
    const lieu = proche ?? pres(px, pz, 3);
    postes[m.id] = lieu ? centre(...lieu).map(arrondi) : [px, pz];
    if (!MEUBLES[m.type].places) continue;
    acces[m.id] = Boolean(proche);
    if (!proche && !problemes.length) conseils.push(`${nom(m)} est difficile à approcher en fauteuil : laissez ${PASSAGE * 100} cm devant.`);
  }

  /** Le point le plus proche où l'on peut se tenir, à moins de `rayon` : [x, z], ou rien. */
  const approcher = (x, z, rayon) => {
    const lieu = pres(x, z, rayon);
    return lieu ? centre(...lieu).map(arrondi) : null;
  };
  return { ok: problemes.length === 0, problemes, conseils, enCause, chemin: trace, postes, acces, approcher };
}

// ---------------------------------------------------------------- Les articles sur les meubles

/** Comment un article se présente : 'suspendu' (un vêtement, sur cintre ou plié) ou 'pose' (un accessoire). */
export function genreArticle(article, kit) {
  const piece = KIT.marques[kit]?.articles[article.id];
  if (piece) return piece.genre;
  return article.forme ? 'suspendu' : 'pose';
}
/** Ce meuble peut-il exposer cet article ? Un accessoire ne va pas sur un cintre. */
export const peutExposer = (type, article, kit) => MEUBLES[type].places > 0
  && (MEUBLES[type].expose === 'pose' || genreArticle(article, kit) === 'suspendu');

/** Les articles exposés, dans l'ordre des meubles, sans doublon. */
export const articlesExposes = (amenagement) => [...new Set(amenagement.meubles.flatMap((m) => m.articles))];

// ---------------------------------------------------------------- Lecture, point de départ, ajout

let compteur = 0;
/** Un identifiant de meuble qui n'est pas encore pris. */
export function idMeuble(amenagement) {
  const pris = new Set(amenagement.meubles.map((m) => m.id));
  let id;
  do id = `m${(++compteur).toString(36)}`; while (pris.has(id));
  return id;
}

/**
 * Un aménagement relu : ce qui ne convient pas est retiré. `articles` : les articles de la boutique
 * (identifiant, forme), pour ne garder sur les meubles que ceux qui existent et qui y ont leur place.
 */
export function amenagementSur(brut, articles, idBoutique) {
  if (!brut || typeof brut !== 'object' || !Array.isArray(brut.meubles)) return null;
  const kit = kitDe(idBoutique, brut.kit);
  const parId = new Map(articles.map((a) => [a.id, a]));
  const pris = new Set();
  const meubles = [];
  for (const m of brut.meubles.slice(0, MAX_MEUBLES + 4)) {
    if (!m || !Object.hasOwn(MEUBLES, m.type) || !Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
    if (MEUBLES[m.type].unique && meubles.some((autre) => autre.type === m.type)) continue;
    if (meubles.length >= MAX_MEUBLES) break;
    const id = /^m[0-9a-z]{1,8}$/.test(m.id) && !pris.has(m.id) ? m.id : `m${meubles.length}x`;
    pris.add(id);
    const borne = (n, max) => Math.min(max, Math.max(-max, arrondi(n)));
    const choisis = [...new Set(Array.isArray(m.articles) ? m.articles : [])]
      .filter((idArticle) => parId.has(idArticle) && peutExposer(m.type, parId.get(idArticle), kit))
      .slice(0, MEUBLES[m.type].places);
    meubles.push({ id, type: m.type, x: borne(m.x, demiL), z: borne(m.z, demiP), tour: (Number(m.tour) || 0) & 3, articles: choisis });
  }
  if (!meubles.some((m) => m.type === 'comptoir')) meubles.push(caler({ id: 'mcx', type: 'comptoir', x: 3.5, z: 3, tour: 2, articles: [] }));
  return { kit, meubles };
}

/**
 * L'aménagement de départ : celui que la boutique a déjà dans la rue, refait avec les mêmes meubles.
 * `exposes` : ses articles exposés, dans l'ordre mur de gauche, mur du fond, mur de droite.
 */
export function amenagementDeDepart(idBoutique, articles, exposes = [], choisi) {
  const kit = kitDe(idBoutique, choisi);
  const parId = new Map(articles.map((a) => [a.id, a]));
  const meubles = [];
  const poser = (type, x, z, tour, ids = []) => {
    const admis = ids.filter((id) => parId.has(id) && peutExposer(type, parId.get(id), kit)).slice(0, MEUBLES[type].places);
    meubles.push({ ...caler({ id: `m${meubles.length + 1}`, type, x, z, tour }), articles: admis });
  };
  const genre = (id) => (parId.has(id) ? genreArticle(parId.get(id), kit) : '');
  const support = (id) => KIT.marques[kit]?.articles[id]?.support;
  const [gauche, fond, droite] = exposes;

  // Mur de gauche.
  if (genre(gauche) === 'pose') poser('buffet', -4.8, 0, 1, [gauche]);
  else poser('mural', -4.7, 0, 1, gauche ? [gauche] : []);
  // Mur du fond : un banc, puis un article.
  poser('banc', -1.5, -3.8, 0);
  if (genre(fond) === 'pose') poser(support(fond) ? 'buffet' : 'socle', support(fond) ? 1.5 : 2, -3.5, 0, [fond]);
  else poser('mural', 1.5, -3.7, 0, fond ? [fond] : []);
  // Mur de droite, et la cabine au fond à droite.
  if (genre(droite) === 'pose') poser(support(droite) ? 'buffet' : 'socle', 4.8, -0.5, 3, [droite]);
  else poser('mural', 4.7, -0.5, 3, droite ? [droite] : []);
  poser('cabine', 4, -3, 0);
  // Au milieu : la table sur son tapis, avec les vêtements pliés.
  poser('tapis', -0.5, -0.5, 0);
  poser('table', -0.5, -0.5, 0, exposes.filter((id) => genre(id) === 'suspendu'));
  // Près de l'entrée : le comptoir à droite, une plante à gauche.
  poser('comptoir', 3.5, 3, 2);
  poser('plante', -4.5, 3.5, 0);
  return { kit, meubles };
}

/** Où poser un nouveau meuble : la première place permise, en partant du milieu. Rien s'il n'y en a pas. */
export function placeLibre(amenagement, type) {
  const essais = [];
  for (let z = -demiP; z <= demiP; z += PAS) for (let x = -demiL; x <= demiL; x += PAS) essais.push([x, z]);
  essais.sort((a, b) => (a[0] ** 2 + (a[1] + 0.5) ** 2) - (b[0] ** 2 + (b[1] + 0.5) ** 2));
  const id = idMeuble(amenagement);
  for (const tour of [0, 1, 3, 2]) {
    for (const [x, z] of essais) {
      const meuble = { ...caler({ id, type, x, z, tour }), articles: [] };
      if (verifier({ ...amenagement, meubles: [...amenagement.meubles, meuble] }).ok) return meuble;
    }
  }
  return null;
}

/** Où est le meuble, en mots : « au fond, à gauche ». */
export function lieuEnMots(meuble) {
  const [x0, z0, x1, z1] = emprise(meuble);
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  const profondeur = z < -demiP / 2 ? 'au fond' : z > demiP / 2 ? 'près de l’entrée' : 'au milieu';
  const cote = x < -demiL * 0.4 ? 'à gauche' : x > demiL * 0.4 ? 'à droite' : (profondeur === 'au milieu' ? 'de la boutique' : 'au centre');
  return `${profondeur}, ${cote}`.replace('au milieu, de la boutique', 'au milieu de la boutique');
}

/** Vers où le meuble est tourné, en mots. */
export const sensEnMots = (meuble) => ['tourné vers l’entrée', 'tourné vers la droite', 'tourné vers le fond', 'tourné vers la gauche'][meuble.tour & 3];
