// Ce que les commerçants règlent depuis l'Espace boutique (espace-boutique/, voir src/espace/espace.js),
// et ce que le site en retient.
//
// DÉMO : il n'y a pas de serveur. Tout est gardé dans le navigateur (localStorage) : ce qu'un commerçant publie
// se voit sur le site ouvert dans le même navigateur, pas chez les autres visiteurs. Pour brancher un vrai service
// plus tard, il suffit de remplacer `lire` et `ecrire` : le reste du fichier ne connaît que des objets.
//
// Une boutique a une « fiche » : tout ce que son commerçant peut régler (nom, histoire, logo, couleur, vendeur,
// réponses, articles). Elle existe en deux exemplaires : le `brouillon`, qu'il modifie tranquillement,
// et la version `publie`, celle que voient les visiteurs. « Publier » recopie le brouillon dans la version publiée.
//
// Ce fichier n'importe rien du site, sauf les règles d'aménagement (src/plan-boutique.js) et les formats des affiches
// (src/affiches-formats.js), des données seulement :
// produits.js s'en sert pour appliquer les fiches publiées.

import { amenagementDeDepart, amenagementSur, articlesExposes } from './plan-boutique.js';
import { FORMATS_VITRE } from './affiches-formats.js';

const CLE = 'boutik.commerce';
const CLE_SESSION = 'boutik.commerce.session';
const CLE_COMMANDES = 'boutik.commandes';
const CLE_VUES = 'boutik.vues';

/** Les formes de vêtement que le site sait dessiner (voir src/formes.js), avec leur nom. */
export const FORMES = {
  tshirt: 'T-shirt', debardeur: 'Débardeur', chemise: 'Chemise', pull: 'Pull', sweat: 'Sweat',
  veste: 'Veste', manteau: 'Manteau', robe: 'Robe', jupe: 'Jupe', pantalon: 'Pantalon', short: 'Short',
};
const BAS = ['pantalon', 'short', 'jupe'];
/** Les tailles proposées pour un type d'article ('' : un accessoire). */
export const taillesPour = (forme) => (!forme ? ['Taille unique'] : BAS.includes(forme)
  ? ['34', '36', '38', '40', '42', '44', '46']
  : ['XS', 'S', 'M', 'L', 'XL', 'XXL']);
const TAILLES_CONNUES = new Set([...taillesPour(''), ...taillesPour('jupe'), ...taillesPour('pull')]);

/** Les couleurs proposées pour la plaque du logo. Toutes laissent lire un logo clair (contraste de 4,5 au moins). */
export const COULEURS_MARQUE = [
  { nom: 'Bleu nuit', couleur: '#181d30' }, { nom: 'Violet', couleur: '#6a2bd9' }, { nom: 'Terracotta', couleur: '#a34d3f' },
  { nom: 'Ocre', couleur: '#8a5c12' }, { nom: 'Sapin', couleur: '#2f4a3c' }, { nom: 'Bleu canard', couleur: '#28606b' },
  { nom: 'Prune', couleur: '#6b2f4f' }, { nom: 'Anthracite', couleur: '#2f3035' },
];

// ---------------------------------------------------------------- Garde-fous
// Tout ce qui sort du stockage est relu ici avant d'arriver dans la page : jamais de balise, jamais de couleur
// ou d'image qui n'en soit pas une. Le site écrit ensuite ces textes sans crainte.

const texte = (valeur, max) => String(valeur ?? '')
  .replace(/[\u0000-\u001f<>]/g, ' ').replace(/"/g, '”').replace(/\s+/g, ' ').trim().slice(0, max);
const couleurSure = (valeur, defaut) => (/^#[0-9a-f]{6}$/i.test(valeur) ? valeur.toLowerCase() : defaut);
const imageSure = (valeur) => (typeof valeur === 'string' && valeur.length < 700000
  && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(valeur) ? valeur : '');
const idSur = (valeur) => (/^[a-z0-9][a-z0-9-]{0,59}$/.test(valeur) ? valeur : '');

// Une entreprise, une boutique : le même SIRET n'en ouvre pas deux.
const siretPris = (donnees, siret) => Boolean(siret) && Object.values(donnees.boutiques).some((b) => b.entreprise?.siret === siret);

function articleSur(brut) {
  const id = idSur(brut?.id);
  if (!id) return null;
  const forme = Object.hasOwn(FORMES, brut.forme) ? brut.forme : '';
  const tailles = [...new Set((Array.isArray(brut.tailles) ? brut.tailles : []).filter((t) => TAILLES_CONNUES.has(t)))];
  return {
    id,
    forme,
    nom: texte(brut.nom, 60),
    prix: Math.min(9999, Math.max(0, Math.round((Number(brut.prix) || 0) * 100) / 100)),
    couleur: couleurSure(brut.couleur, '#b27ffe'),
    nomCouleur: texte(brut.nomCouleur, 30),
    description: texte(brut.description, 240),
    matiere: texte(brut.matiere, 60),
    tailles: tailles.length ? tailles : taillesPour(forme).slice(0, 1),
    photo: imageSure(brut.photo),
    masque: brut.masque === true,
  };
}

// Une affiche de la devanture : son image, son format (src/affiches-formats.js) et son cadrage (`remplir` : l'image
// couvre toute la feuille, quitte à être rognée ; sinon elle y tient entière). `a4` : l'affiche du présentoir,
// toujours en portrait. Rien : pas d'affiche à cet endroit. `sens` : l'ancien nom du format, encore lu.
const afficheSure = (brut, a4 = false) => {
  const image = imageSure(brut?.image);
  if (!image) return null;
  const format = a4 ? 'portrait' : FORMATS_VITRE.some((f) => f.id === brut.format) ? brut.format : brut.sens === 'paysage' ? 'paysage' : 'portrait';
  return { image, format, remplir: brut.remplir === true };
};
export const PLACES_AFFICHES = [
  { id: 'gauche', nom: 'Vitre de gauche', a4: false },
  { id: 'droite', nom: 'Vitre de droite', a4: false },
  { id: 'presentoir', nom: 'Présentoir devant la porte', a4: true },
];

/** Une fiche relue : ce qui manque ou ne convient pas est remplacé par une valeur sans danger. */
export function ficheSure(brut, idBoutique = '') {
  if (!brut || typeof brut !== 'object') return null;
  const logo = brut.logo?.genre === 'image' && imageSure(brut.logo.src) ? { genre: 'image', src: imageSure(brut.logo.src) }
    : brut.logo?.genre === 'origine' ? { genre: 'origine' }
      : { genre: 'initiales', texte: texte(brut.logo?.texte, 3).toUpperCase() };
  const vus = new Set();
  const articles = (Array.isArray(brut.articles) ? brut.articles : []).slice(0, 60).map(articleSur)
    .filter((a) => a && !vus.has(a.id) && vus.add(a.id));
  return {
    nom: texte(brut.nom, 40),
    genre: texte(brut.genre, 80),
    histoire: texte(brut.histoire, 400),
    logo,
    couleur: couleurSure(brut.couleur, COULEURS_MARQUE[0].couleur),
    vendeur: { nom: texte(brut.vendeur?.nom, 30) },
    reponses: {
      taille: texte(brut.reponses?.taille, 300),
      commande: texte(brut.reponses?.commande, 300),
      horaires: texte(brut.reponses?.horaires, 200),
    },
    articles,
    // L'aménagement de la boutique (écran « Aménagement »). Rien : elle garde son agencement d'origine.
    amenagement: amenagementSur(brut.amenagement, articles.filter((a) => !a.masque), idBoutique),
    // Les affiches de la devanture (carte « Affiches » de « Ma boutique ») : deux vitres en A3, le présentoir en A4.
    affiches: Object.fromEntries(PLACES_AFFICHES.map((place) => [place.id, afficheSure(brut.affiches?.[place.id], place.a4)])),
  };
}

// ---------------------------------------------------------------- Stockage

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) ?? 'null');
    if (d && typeof d === 'object' && d.boutiques && typeof d.boutiques === 'object') {
      return { comptes: Array.isArray(d.comptes) ? d.comptes : [], boutiques: d.boutiques };
    }
  } catch { /* stockage fermé ou abîmé : on repart de rien */ }
  return { comptes: [], boutiques: {} };
}

/** Enregistre. Renvoie faux si le navigateur refuse (stockage plein ou fermé). */
function ecrire(donnees) {
  try {
    localStorage.setItem(CLE, JSON.stringify(donnees));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- De la boutique du site à sa fiche, et retour

const initiales = (nom) => texte(nom, 40).split(/[\s'’-]+/).filter(Boolean).slice(0, 2).map((mot) => mot[0]).join('').toUpperCase() || 'B';
export { initiales as initialesDe };

/** La fiche d'une boutique telle qu'elle est écrite dans src/produits.js : le point de départ de son commerçant. */
export function ficheDeBase(base) {
  const article = (p) => ({
    id: p.id, forme: p.forme ?? '', nom: p.nom, prix: p.prix, couleur: p.couleur ?? '#b27ffe', nomCouleur: p.nomCouleur ?? '',
    description: p.description ?? '', matiere: p.matiere ?? '', tailles: [...p.tailles], photo: '', masque: false,
  });
  return ficheSure({
    nom: base.nom, genre: base.genre, histoire: base.histoire,
    logo: base.logo ? { genre: 'origine' } : { genre: 'initiales', texte: initiales(base.nom) },
    couleur: base.plaque ?? base.accent,
    vendeur: { nom: base.vendeur?.nom },
    reponses: {},
    articles: [...base.produits, ...(base.reserve ?? [])].map(article),
  });
}

/** Une fiche vide, pour une boutique qui ouvre. */
export const ficheNeuve = ({ nom, genre, logo, couleur }) => ficheSure({
  nom, genre, histoire: '', logo, couleur, vendeur: { nom: '' }, reponses: {}, articles: [],
});

// Un article de la fiche posé sur l'article d'origine (s'il y en a un) : ce que le site affiche.
function articleDuSite(origine, a, { expose }) {
  const commun = {
    nom: a.nom, prix: a.prix, description: a.description, matiere: a.matiere, nomCouleur: a.nomCouleur,
    tailles: a.tailles,
    tailleParDefaut: a.tailles.includes(origine?.tailleParDefaut) ? origine.tailleParDefaut : a.tailles[Math.floor((a.tailles.length - 1) / 2)],
  };
  // Un article exposé garde sa forme, sa couleur et sa photo : ce sont celles du modèle 3D de la boutique.
  if (expose) return { ...origine, ...commun };
  const article = { ...origine, ...commun, id: a.id, forme: a.forme || undefined, couleur: a.couleur };
  if (a.photo) article.photo = a.photo;
  if (!a.forme) article.categorie = origine?.categorie ?? 'Accessoires';
  else delete article.categorie; // le rayon se déduit de la forme
  if (origine?.couleur && origine.couleur !== a.couleur) delete article.coloris;
  return article;
}

/**
 * La boutique que le site affiche, à partir de sa fiche. `base` est la boutique de src/produits.js,
 * ou rien pour une boutique ouverte depuis l'Espace boutique. Celle-ci s'installe dans le local à louer `local`
 * (un numéro de src/locaux.js) ; sans local libre, elle reste hors de la rue (`sansLocal`), dans la vue par marques.
 */
export function boutiqueDuSite(base, ficheBrute, id = base?.id, { local = null } = {}) {
  const fiche = ficheSure(ficheBrute);
  if (!fiche) return base;
  const installee = !base && local !== null;
  // Une boutique qui s'installe sans avoir fait son aménagement reçoit l'agencement de départ,
  // avec ses trois premiers articles aux murs.
  const enLigne = fiche.articles.filter((a) => !a.masque);
  const amenagement = fiche.amenagement
    ?? (installee ? amenagementDeDepart(id, enLigne, enLigne.slice(0, 3).map((a) => a.id)) : null);
  const parId = new Map(fiche.articles.map((a) => [a.id, a]));
  const origines = new Map([...(base?.produits ?? []), ...(base?.reserve ?? [])].map((p) => [p.id, p]));
  const exposes = new Set((base?.produits ?? []).map((p) => p.id));
  const logo = fiche.logo.genre === 'image' ? { logo: fiche.logo.src, initiales: undefined }
    : fiche.logo.genre === 'origine' && base?.logo ? { logo: base.logo, initiales: undefined }
      : { logo: undefined, initiales: fiche.logo.texte || initiales(fiche.nom) };
  const vendeur = fiche.vendeur.nom || base?.vendeur?.nom || `L’équipe ${fiche.nom}`;
  return {
    ...base,
    id,
    nom: fiche.nom || base?.nom || 'Boutique',
    genre: fiche.genre,
    histoire: fiche.histoire,
    ...logo,
    plaque: fiche.couleur,
    vendeur: { ...base?.vendeur, nom: vendeur, appel: vendeur === base?.vendeur?.nom ? base.vendeur.appel : `à ${vendeur}` },
    reponses: fiche.reponses,
    affiches: fiche.affiches,
    produits: (base?.produits ?? []).map((p) => (parId.has(p.id) ? articleDuSite(p, parId.get(p.id), { expose: true }) : p)),
    reserve: fiche.articles.filter((a) => !exposes.has(a.id) && !a.masque).map((a) => articleDuSite(origines.get(a.id), a, { expose: false })),
    sansLocal: !base && !installee,
    ...(installee ? { local } : {}),
    ...amenagee(),
  };

  // Une boutique que son commerçant a aménagée : ses articles exposés sont ceux qu'il a mis sur ses meubles,
  // avec la forme et la couleur de sa fiche (l'intérieur est reconstruit, voir src/amenagement.js).
  function amenagee() {
    if (!amenagement) return {};
    const places = articlesExposes(amenagement).filter((idArticle) => parId.has(idArticle) && !parId.get(idArticle).masque);
    const article = (a) => articleDuSite(origines.get(a.id), a, { expose: false });
    return {
      amenagement,
      produits: places.map((idArticle) => article(parId.get(idArticle))),
      reserve: fiche.articles.filter((a) => !places.includes(a.id) && !a.masque).map(article),
    };
  }
}

/**
 * Les boutiques du site, fiches publiées appliquées : `rue` (celles de src/produits.js, dans le même ordre)
 * et `nouvelles` (celles ouvertes depuis l'Espace boutique et publiées). `locaux` : les locaux à louer de la rue,
 * dans l'ordre où ils sont attribués ; la première des nouvelles prend le premier, et ainsi de suite.
 * Avec `?apercu=<id>` dans l'adresse, cette boutique-là est montrée dans son brouillon : c'est l'aperçu du commerçant.
 */
export function boutiquesDuSite(bases, locaux = []) {
  const { boutiques } = lire();
  const apercu = idApercu();
  const ficheDe = (id) => (apercu === id && boutiques[id]?.brouillon) || boutiques[id]?.publie;
  const rue = bases.map((base) => (ficheDe(base.id) ? boutiqueDuSite(base, ficheDe(base.id)) : base));
  const prises = new Set(bases.map((b) => b.id));
  const nouvelles = Object.keys(boutiques)
    .filter((id) => idSur(id) && !prises.has(id) && ficheDe(id))
    .map((id, rang) => boutiqueDuSite(null, ficheDe(id), id, { local: locaux[rang] ?? null }));
  return { rue, nouvelles };
}

const dansAdresse = (nom) => {
  try {
    return idSur(new URLSearchParams(window.location.search).get(nom) ?? '');
  } catch {
    return '';
  }
};
/** L'identifiant de la boutique montrée en aperçu (`?apercu=` dans l'adresse), ou rien. */
export const idApercu = () => dansAdresse('apercu');
/** L'identifiant de la marque sur laquelle le site doit s'ouvrir (`?marque=` dans l'adresse), ou rien. */
export const idMarqueDemandee = () => dansAdresse('marque');

/** Quand chaque boutique a publié pour la dernière fois : { id: date }. Sert à voir qu'une boutique vient de publier. */
export function datesPublication() {
  const dates = {};
  for (const [id, e] of Object.entries(lire().boutiques)) if (idSur(id) && e?.publieLe) dates[id] = String(e.publieLe);
  return dates;
}
/** La clé du stockage : le site l'écoute pour savoir qu'un commerçant a publié dans un autre onglet. */
export const CLE_COMMERCE = CLE;

// ---------------------------------------------------------------- Le bureau du commerçant

const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Ce qui change entre deux fiches, en clair : une ligne par changement. */
export function changements(avant, apres) {
  const liste = [];
  const champs = [
    ['Nom de la boutique', (f) => f.nom], ['Présentation en une ligne', (f) => f.genre], ['Histoire', (f) => f.histoire],
    ['Logo', (f) => f.logo], ['Couleur', (f) => f.couleur], ['Nom du vendeur', (f) => f.vendeur.nom],
    ['Réponse sur les tailles', (f) => f.reponses.taille], ['Réponse sur la commande', (f) => f.reponses.commande],
    ['Horaires', (f) => f.reponses.horaires], ['Aménagement de la boutique', (f) => f.amenagement],
    ...PLACES_AFFICHES.map((place) => [`Affiche : ${place.nom.toLowerCase()}`, (f) => f.affiches?.[place.id] ?? null]),
  ];
  for (const [nom, lire_] of champs) if (!pareil(lire_(avant), lire_(apres))) liste.push(nom);
  const anciens = new Map(avant.articles.map((a) => [a.id, a]));
  for (const a of apres.articles) {
    const ancien = anciens.get(a.id);
    if (!ancien) liste.push(`Nouvel article : ${a.nom}`);
    else if (!pareil(ancien, a)) liste.push(ancien.masque !== a.masque ? `${a.masque ? 'Article masqué' : 'Article remis en ligne'} : ${a.nom}` : `Article modifié : ${a.nom}`);
    anciens.delete(a.id);
  }
  for (const a of anciens.values()) liste.push(`Article supprimé : ${a.nom}`);
  return liste;
}

// Empreinte d'un mot de passe. Ce n'est PAS une protection : sans serveur, il n'y en a pas. Elle évite seulement
// de garder le mot de passe en clair et d'entrer dans la boutique d'un autre par erreur pendant la démo.
function empreinte(motDePasse, sel) {
  let h = 2166136261;
  for (const c of `${sel}:${motDePasse}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h.toString(36);
}
const courriel = (valeur) => String(valeur ?? '').trim().toLowerCase().slice(0, 120);
const auHasard = () => Math.random().toString(36).slice(2, 6);

/**
 * Le bureau d'une liste de boutiques de base : comptes, session, brouillons et publication.
 * `bases` : les boutiques de src/produits.js telles qu'elles sont écrites (avant toute fiche publiée).
 */
export function creerBureau(bases) {
  const base = (id) => bases.find((b) => b.id === id) ?? null;
  const entree = (id) => lire().boutiques[id] ?? null;
  const existe = (id) => Boolean(base(id) || entree(id)?.creee);

  /** La version que voient les visiteurs (ou rien, pour une boutique jamais publiée). */
  function publie(id) {
    const fiche = ficheSure(entree(id)?.publie);
    return fiche ?? (base(id) ? ficheDeBase(base(id)) : null);
  }
  /** La version de travail du commerçant. */
  const brouillon = (id) => ficheSure(entree(id)?.brouillon) ?? publie(id);
  // À quoi comparer le brouillon : la version publiée, ou une fiche vide pour une boutique qui n'a jamais publié.
  const reference = (id) => publie(id) ?? ficheNeuve({});

  function modifier(id, changer) {
    const donnees = lire();
    const e = donnees.boutiques[id] ?? {};
    const fiche = brouillon(id);
    changer(fiche);
    e.brouillon = ficheSure(fiche);
    if (pareil(e.brouillon, publie(id))) delete e.brouillon; // revenu au point de départ : plus rien à publier
    donnees.boutiques[id] = e;
    return ecrire(donnees);
  }

  return {
    existe,
    base,
    publie,
    brouillon,
    /** La boutique telle que le site la montrera une fois le brouillon publié. */
    apercu: (id) => boutiqueDuSite(base(id), brouillon(id), id),
    enLigne: (id) => Boolean(base(id) || entree(id)?.publie),
    publieLe: (id) => entree(id)?.publieLe ?? null,
    changements: (id) => changements(reference(id), brouillon(id)),
    modifier,
    /** Rend visible aux visiteurs ce qui est dans le brouillon. */
    publier(id) {
      const donnees = lire();
      const e = donnees.boutiques[id] ?? {};
      e.publie = brouillon(id);
      delete e.brouillon;
      e.publieLe = new Date().toISOString();
      donnees.boutiques[id] = e;
      return ecrire(donnees);
    },
    /** Oublie le brouillon : on revient à ce que voient les visiteurs. */
    abandonner(id) {
      const donnees = lire();
      if (donnees.boutiques[id]) delete donnees.boutiques[id].brouillon;
      return ecrire(donnees);
    },

    // --- Comptes (démo : gardés sur cet appareil) ---
    /**
     * Ouvre une boutique et son compte. Renvoie { id } ou { erreur }.
     * `entreprise` : { siret, nom, ville, verifie }, ce que le commerçant a confirmé (voir src/entreprise.js).
     */
    ouvrir({ prenom, email, motDePasse, fiche, entreprise }) {
      const donnees = lire();
      const adresse = courriel(email);
      if (donnees.comptes.some((c) => c.email === adresse)) return { erreur: 'email' };
      if (siretPris(donnees, entreprise?.siret)) return { erreur: 'siret' };
      const radical = texte(fiche.nom, 40).normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 24) || 'boutique';
      const id = `b-${radical}-${auHasard()}`;
      const sel = auHasard();
      donnees.comptes.push({ email: adresse, prenom: texte(prenom, 30), boutique: id, sel, empreinte: empreinte(motDePasse, sel) });
      donnees.boutiques[id] = { creee: true, brouillon: ficheSure(fiche) };
      if (entreprise?.siret) {
        donnees.boutiques[id].entreprise = { siret: texte(entreprise.siret, 14), nom: texte(entreprise.nom, 80), ville: texte(entreprise.ville, 60), verifie: Boolean(entreprise.verifie), fictive: Boolean(entreprise.fictive) };
      }
      if (!ecrire(donnees)) return { erreur: 'stockage' };
      sessionOuvrir(id);
      return { id };
    },
    /** Connexion avec une adresse et un mot de passe. Renvoie l'identifiant de la boutique, ou rien. */
    connecter(email, motDePasse) {
      const compte = lire().comptes.find((c) => c.email === courriel(email));
      if (!compte || compte.empreinte !== empreinte(motDePasse, compte.sel) || !existe(compte.boutique)) return '';
      sessionOuvrir(compte.boutique);
      return compte.boutique;
    },
    /** Entrée directe dans une boutique de la rue : c'est le compte de démonstration. */
    entrerEnDemo(id) {
      if (!base(id)) return '';
      sessionOuvrir(id);
      return id;
    },
    deconnecter: () => { try { localStorage.removeItem(CLE_SESSION); } catch { /* rien à effacer */ } },
    /** Vrai pour une boutique ouverte depuis l'Espace boutique (les boutiques d'origine de la rue ne se suppriment pas). */
    creee: (id) => Boolean(entree(id)?.creee),
    /**
     * Supprime pour de bon une boutique ouverte ici : sa fiche, son compte, les demandes reçues et ses compteurs.
     * Son local dans la rue redevient « à louer » et son SIRET peut resservir. Renvoie vrai si c'est fait.
     */
    supprimer(id) {
      const donnees = lire();
      if (!donnees.boutiques[id]?.creee) return false;
      delete donnees.boutiques[id];
      donnees.comptes = donnees.comptes.filter((c) => c.boutique !== id);
      if (!ecrire(donnees)) return false;
      try { if (localStorage.getItem(CLE_SESSION) === id) localStorage.removeItem(CLE_SESSION); } catch { /* rien à effacer */ }
      // Les demandes des visiteurs : on retire ses lignes, et les demandes qui n'en ont plus d'autre.
      const commandes = lireJson(CLE_COMMANDES, {});
      if (Array.isArray(commandes.liste)) {
        commandes.liste = commandes.liste
          .map((c) => ({ ...c, lignes: (c.lignes ?? []).filter((l) => l.boutique !== id) }))
          .filter((c) => c.lignes.length);
        commandes.etats = Object.fromEntries(Object.entries(commandes.etats ?? {}).filter(([cle]) => !cle.endsWith(`|${id}`)));
        ecrireJson(CLE_COMMANDES, commandes);
      }
      const compteurs = lireJson(CLE_VUES, {});
      ecrireJson(CLE_VUES, Object.fromEntries(Object.entries(compteurs).filter(([article]) => !article.startsWith(`${id}-`))));
      return true;
    },
    /** La boutique dont le commerçant est connecté, ou rien. */
    get session() {
      try {
        const id = idSur(localStorage.getItem(CLE_SESSION) ?? '');
        return existe(id) ? id : '';
      } catch {
        return '';
      }
    },
    /** Vrai si une boutique de l'appareil a déjà été ouverte avec ce SIRET. */
    siretPris: (siret) => siretPris(lire(), siret),
    /** L'entreprise du commerçant ({ siret, nom, ville, verifie }), ou rien pour une boutique ouverte avant le SIRET. `fictive` : une entreprise d'essai (démo). */
    entreprise: (id) => lire().boutiques[id]?.entreprise ?? null,
    /** Le prénom du commerçant, s'il a ouvert sa boutique ici. */
    prenom: (id) => lire().comptes.find((c) => c.boutique === id)?.prenom ?? '',
    /** Un identifiant libre pour un nouvel article de cette boutique. */
    idArticle: (id) => `${id}-a${auHasard()}${auHasard()}`.slice(0, 60),
  };
}

function sessionOuvrir(id) {
  try { localStorage.setItem(CLE_SESSION, id); } catch { /* navigation privée : la session vaut pour cette page */ }
}

// ---------------------------------------------------------------- Commandes et fiches regardées
// Ce que font les visiteurs sur cet appareil : c'est ce que le commerçant retrouve dans son Espace boutique.

function lireJson(cle, defaut) {
  try {
    const valeur = JSON.parse(localStorage.getItem(cle) ?? 'null');
    return valeur && typeof valeur === 'object' ? valeur : defaut;
  } catch {
    return defaut;
  }
}
function ecrireJson(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* sans stockage, rien n'est retenu */ }
}

export const ETATS_COMMANDE = ['a-preparer', 'prete', 'remise'];

/**
 * Garde la demande d'un visiteur. `lignes` : [{ id, nom, boutique, taille, prix }], `reception` : 'retrait' ou 'livraison'.
 * Avec `remplace` (l'identifiant rendu la fois d'avant), la demande est corrigée au lieu d'être ajoutée.
 */
export function enregistrerCommande({ lignes, reception, prenom }, remplace = '') {
  const donnees = lireJson(CLE_COMMANDES, {});
  const liste = Array.isArray(donnees.liste) ? donnees.liste : [];
  const numero = remplace && liste.some((c) => c.numero === remplace) ? remplace : `BK-${String(1000 + liste.length + 1)}`;
  const commande = {
    numero,
    date: new Date().toISOString(),
    reception: reception === 'livraison' ? 'livraison' : 'retrait',
    prenom: texte(prenom, 30),
    lignes: lignes.slice(0, 40).map((l) => ({ id: idSur(l.id), nom: texte(l.nom, 60), boutique: idSur(l.boutique), taille: texte(l.taille, 20), prix: Number(l.prix) || 0 })),
  };
  donnees.liste = [...liste.filter((c) => c.numero !== numero), commande].slice(-50);
  ecrireJson(CLE_COMMANDES, donnees);
  return numero;
}

/** Les demandes reçues par une boutique sur cet appareil, la plus récente d'abord, avec seulement ses articles. */
export function commandesDe(idBoutique) {
  const donnees = lireJson(CLE_COMMANDES, {});
  const etats = donnees.etats ?? {};
  return (Array.isArray(donnees.liste) ? donnees.liste : [])
    .map((c) => ({ ...c, lignes: (c.lignes ?? []).filter((l) => l.boutique === idBoutique) }))
    .filter((c) => c.lignes.length)
    .map((c) => ({ ...c, etat: ETATS_COMMANDE.includes(etats[`${c.numero}|${idBoutique}`]) ? etats[`${c.numero}|${idBoutique}`] : 'a-preparer' }))
    .reverse();
}

/** L'état d'une commande d'exemple, s'il a été changé pendant la démo. */
export const etatGarde = (numero, idBoutique) => {
  const etat = lireJson(CLE_COMMANDES, {}).etats?.[`${numero}|${idBoutique}`];
  return ETATS_COMMANDE.includes(etat) ? etat : '';
};

export function changerEtatCommande(numero, idBoutique, etat) {
  if (!ETATS_COMMANDE.includes(etat)) return;
  const donnees = lireJson(CLE_COMMANDES, {});
  donnees.etats = { ...donnees.etats, [`${numero}|${idBoutique}`]: etat };
  ecrireJson(CLE_COMMANDES, donnees);
}

/** Une fiche d'article vient d'être ouverte par un visiteur. */
export function compterVue(idProduit) {
  if (!idSur(idProduit)) return;
  const vues = lireJson(CLE_VUES, {});
  vues[idProduit] = (Number(vues[idProduit]) || 0) + 1;
  ecrireJson(CLE_VUES, vues);
}

/** Combien de fois chaque fiche a été ouverte sur cet appareil : { idProduit: nombre }. */
export const vues = () => lireJson(CLE_VUES, {});
