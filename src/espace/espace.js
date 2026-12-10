import '../boutik/charte.css';
import './espace.css';
import { BOUTIQUES_DE_BASE, prixFormate } from '../produits.js';
import {
  COULEURS_MARQUE, FORMES, PLACES_AFFICHES, changerEtatCommande, commandesDe, creerBureau, etatGarde, ficheNeuve, initialesDe, taillesPour, vues,
} from '../commerce.js';
import { FORMATS_VITRE, VERRE, formatVitre } from '../affiches-formats.js';
import { svgVetement } from '../formes.js';
import { picto } from '../pictos.js';
import { logoBoutik } from '../boutik/logo.js';
import { logoMarque } from '../logo-marque.js';
import { noteDe } from '../notes.js';
import { REPONSES_BOUTIK, questionsDe, repondre } from '../discussion.js';
import { ecranAmenagement } from './plan.js';
import { chercherEntreprise, chiffresSiret, entrepriseFictive, siretBienForme, siretLisible } from '../entreprise.js';

// L'Espace boutique : la page des commerçants (espace-boutique/index.html).
//
// Avant la connexion : « la porte » (se connecter, ouvrir sa boutique, ou entrer dans une boutique de la démo).
// Après : « le bureau », cinq écrans choisis par l'adresse (#articles, #boutique, #vendeur, #commandes, rien = l'accueil).
//
// Le commerçant travaille sur un brouillon. Rien ne change pour les visiteurs avant « Publier ».
// « Aperçu » ouvre le site avec son brouillon (adresse en ?apercu=). Les données sont dans src/commerce.js.
//
// DÉMO : pas de serveur. Tout est gardé sur cet appareil ; les chiffres affichés sont ceux de cet appareil.
// Règles de la charte : un seul bouton vert par écran (ici « Publier »), des mots sur chaque bouton, aplats.

const racine = document.querySelector('#espace');
const bureau = creerBureau(BOUTIQUES_DE_BASE);
const echapper = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pluriel = (n, mot, mots = `${mot}s`) => `${n} ${n > 1 ? mots : mot}`;
const SITE = import.meta.env.BASE_URL;

let id = bureau.session; // la boutique du commerçant connecté
let ouverture = null;    // le parcours « Ouvrir ma boutique » en cours : { etape, siret, entreprise, prenom, email, motDePasse, nom, genre, logo, couleur }
let travail = null;      // l'article en cours de modification (une copie, enregistrée d'un coup)

// ---------------------------------------------------------------- Petits outils

const champ = ({ id: nom, etiquette, valeur = '', type = 'text', aide = '', attributs = '', long = false, max = 0 }) => `
  <div class="bk-champ">
    <label for="${nom}">${etiquette}</label>
    ${aide ? `<p class="bk-aide" id="${nom}-aide">${aide}</p>` : ''}
    ${long
    ? `<textarea id="${nom}" rows="4" ${max ? `maxlength="${max}"` : ''} ${aide ? `aria-describedby="${nom}-aide"` : ''} ${attributs}>${echapper(valeur)}</textarea>`
    : `<input id="${nom}" type="${type}" value="${echapper(valeur)}" ${max ? `maxlength="${max}"` : ''} ${aide ? `aria-describedby="${nom}-aide"` : ''} ${attributs}>`}
    <p class="bk-erreur-champ" id="${nom}-erreur" role="alert"></p>
  </div>`;

/** Écrit les erreurs sous leurs champs et pose le curseur sur le premier. Renvoie vrai s'il n'y en a aucune. */
function montrerErreurs(erreurs) {
  racine.querySelectorAll('.bk-erreur-champ').forEach((p) => { p.textContent = ''; });
  racine.querySelectorAll('[aria-invalid]').forEach((c) => c.removeAttribute('aria-invalid'));
  const noms = Object.keys(erreurs);
  for (const nom of noms) {
    racine.querySelector(`#${nom}-erreur`).innerHTML = `${picto('alerte', { taille: 20 })}<span>${erreurs[nom]}</span>`;
    racine.querySelector(`#${nom}`)?.setAttribute('aria-invalid', 'true');
  }
  if (noms.length) racine.querySelector(`#${noms[0]}`)?.focus();
  return noms.length === 0;
}

let minuterieAnnonce = 0;
function annoncer(message, { erreur = false } = {}) {
  const zone = document.querySelector('#es-annonce');
  clearTimeout(minuterieAnnonce);
  zone.textContent = message;
  zone.dataset.visible = '';
  zone.classList.toggle('erreur', erreur);
  minuterieAnnonce = setTimeout(() => { delete zone.dataset.visible; }, 5200);
}

/** Réduit une image choisie par le commerçant, pour qu'elle tienne dans le navigateur. */
async function reduire(fichier, cote, { fond = '' } = {}) {
  if (!fichier?.type.startsWith('image/')) throw new Error('pas une image');
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, cote / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle));
  toile.height = Math.max(1, Math.round(image.height * echelle));
  const dessin = toile.getContext('2d');
  if (fond) {
    dessin.fillStyle = fond;
    dessin.fillRect(0, 0, toile.width, toile.height);
  }
  dessin.drawImage(image, 0, 0, toile.width, toile.height);
  return fond ? toile.toDataURL('image/jpeg', 0.82) : toile.toDataURL('image/png');
}
// L'image d'une affiche : réduite pour tenir dans le navigateur, sur fond blanc. Le format et le cadrage se règlent
// ensuite, sans la redonner : c'est l'image entière qui est gardée.
async function preparerAffiche(fichier) {
  if (!fichier?.type.startsWith('image/')) throw new Error('pas une image');
  const image = await createImageBitmap(fichier);
  const toile = document.createElement('canvas');
  const dessin = toile.getContext('2d');
  let url = '';
  for (const cote of [1200, 900, 640]) { // on réduit encore si l'image pèse trop
    const echelle = Math.min(1, cote / Math.max(image.width, image.height));
    toile.width = Math.max(1, Math.round(image.width * echelle));
    toile.height = Math.max(1, Math.round(image.height * echelle));
    dessin.fillStyle = '#ffffff';
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(image, 0, 0, toile.width, toile.height);
    url = toile.toDataURL('image/jpeg', 0.8);
    if (url.length < 420000) break;
  }
  return { image: url, large: image.width >= image.height };
}
const IMAGE_ILLISIBLE = 'Cette image n’a pas pu être lue. Essayez un fichier JPG ou PNG.';
const PLUS_DE_PLACE = 'Le navigateur n’a plus de place pour enregistrer. Retirez une photo, puis réessayez.';

// L'image d'un article : sa photo (la sienne, ou celle du site), sinon le dessin de sa forme.
function visuelArticle(a, origine) {
  const photo = a.photo || origine?.photo;
  if (photo) return `<img src="${photo.startsWith('data:') ? photo : SITE + photo}" alt="">`;
  if (a.forme) return svgVetement(a.forme, a.couleur);
  return `<span class="es-sans-image">${picto('image', { taille: 32 })}</span>`;
}
const origineDe = (idArticle) => {
  const base = bureau.base(id);
  return [...(base?.produits ?? []), ...(base?.reserve ?? [])].find((p) => p.id === idArticle) ?? null;
};
// Exposé dans la boutique en 3D : sur un meuble de l'aménagement, ou, sans aménagement, dans l'agencement d'origine.
const estExpose = (idArticle) => {
  const amenagement = bureau.brouillon(id).amenagement;
  return amenagement ? amenagement.meubles.some((m) => m.articles.includes(idArticle)) : Boolean(bureau.base(id)?.produits.some((p) => p.id === idArticle));
};
// Dans l'agencement d'origine, la forme, la couleur et la photo d'un article exposé sont celles du modèle 3D : on n'y touche pas.
const estFige = (idArticle) => !bureau.brouillon(id).amenagement && estExpose(idArticle);

// Le nuancier de la couleur de marque. Une couleur d'origine qui n'est pas dans la liste y est ajoutée.
function nuancier(nom, choisie) {
  const couleurs = COULEURS_MARQUE.some((c) => c.couleur === choisie) ? COULEURS_MARQUE : [{ nom: 'Couleur actuelle', couleur: choisie }, ...COULEURS_MARQUE];
  return `
    <fieldset class="bk-groupe">
      <legend>Couleur de la marque</legend>
      <p class="bk-aide">Le fond de votre logo, partout sur Boutik.</p>
      <div class="es-nuancier">
        ${couleurs.map((c) => `
          <label title="${c.nom}">
            <input type="radio" name="${nom}" value="${c.couleur}" ${c.couleur === choisie ? 'checked' : ''}>
            <span class="es-pastille" style="background:${c.couleur}"></span>
            <span class="bk-masque">${c.nom}</span>
          </label>`).join('')}
      </div>
    </fieldset>`;
}

// Le choix du logo : celui d'origine (s'il y en a un), des initiales, ou une image.
function choixLogo(logo, { origine = false } = {}) {
  const option = (genre, nom) => `<label><input type="radio" name="logo-genre" value="${genre}" ${logo.genre === genre ? 'checked' : ''}>${nom}</label>`;
  return `
    <fieldset class="bk-groupe">
      <legend>Logo</legend>
      <div class="bk-choix">
        ${origine ? option('origine', 'Logo actuel') : ''}
        ${option('initiales', 'Mes initiales')}
        ${option('image', 'Une image')}
      </div>
      <div class="es-logo-reglage" ${logo.genre === 'initiales' ? '' : 'hidden'} data-pour="initiales">
        ${champ({ id: 'logo-texte', etiquette: 'Initiales', valeur: logo.texte ?? '', aide: 'Une à trois lettres.', max: 3, attributs: 'autocapitalize="characters" class="es-court"' })}
      </div>
      <div class="es-logo-reglage" ${logo.genre === 'image' ? '' : 'hidden'} data-pour="image">
        <label class="bk-bouton es-fichier">${picto('image')}Choisir une image<input type="file" id="logo-fichier" accept="image/png,image/jpeg,image/webp"></label>
        <p class="bk-aide">Un logo clair sur fond transparent rend le mieux. Format PNG ou JPG.</p>
        <p class="bk-erreur-champ" id="logo-fichier-erreur" role="alert"></p>
      </div>
    </fieldset>`;
}

// ---------------------------------------------------------------- La porte : avant la connexion

function afficherPorte() {
  document.title = 'Espace boutique · Boutik';
  racine.innerHTML = `
    <header class="es-barre es-barre-porte">
      <a class="es-logo-boutik" href="${SITE}" aria-label="Boutik : revenir au site">${logoBoutik({ hauteur: 26, marge: false })}</a>
      <a class="bk-lien" href="${SITE}">${picto('fleche-gauche')}Revenir au site</a>
    </header>
    <main class="es-porte" id="contenu">
      <section class="es-porte-accroche">
        <p class="es-surtitre">Espace boutique</p>
        <h1 tabindex="-1">Votre boutique, dans le village.</h1>
        <p>Ajoutez vos articles, racontez votre histoire, aménagez votre boutique. Vous publiez quand tout est prêt.</p>
      </section>
      <!-- Deux choix, nommés par la situation de la personne. Le seul bouton vert : ouvrir sa boutique. -->
      <section class="es-carte es-porte-choix" aria-labelledby="es-ouvrir-titre">
        <h2 id="es-ouvrir-titre">Je n’ai pas encore de boutique</h2>
        <p>Trois étapes : vous, votre boutique, votre logo. Rien n’est visible tant que vous n’avez pas publié.</p>
        <a class="bk-bouton principal" href="#ouvrir">${picto('boutique')}Ouvrir ma boutique</a>
      </section>
      <section class="es-carte es-porte-choix" aria-labelledby="es-connexion-titre">
        <h2 id="es-connexion-titre">J’ai déjà une boutique</h2>
        <form id="es-connexion" novalidate>
          ${champ({ id: 'c-email', etiquette: 'Adresse e-mail', type: 'email', attributs: 'autocomplete="email" required' })}
          ${champ({ id: 'c-motdepasse', etiquette: 'Mot de passe', type: 'password', attributs: 'autocomplete="current-password" required' })}
          <button type="submit" class="bk-bouton fonce">Me connecter</button>
        </form>
      </section>
      <section class="es-porte-demo" aria-labelledby="es-demo-titre">
        <h2 id="es-demo-titre">Juste pour voir ? Entrez dans une boutique de la démo</h2>
        <ul class="es-demos">
          ${BOUTIQUES_DE_BASE.map((b) => `
            <li><button type="button" class="es-demo" data-demo="${b.id}">
              ${logoMarque(bureau.apercu(b.id))}
              <span><b>${echapper(bureau.brouillon(b.id).nom)}</b><small>Entrer sans mot de passe</small></span>
              ${picto('fleche-droite')}
            </button></li>`).join('')}
        </ul>
        <p class="bk-aide">Démo : il n’y a pas de serveur. Les comptes et les boutiques sont gardés sur cet appareil.</p>
      </section>
    </main>`;
}

// La première étape demande le SIRET : pas de boutique sans une vraie entreprise, en activité (voir src/entreprise.js).
const ETAPES = ['Votre entreprise', 'Vous', 'Votre boutique', 'Votre logo'];
const DERNIERE = ETAPES.length - 1;

// L'entreprise trouvée pour le SIRET donné, que le commerçant confirme avant de continuer.
function carteEntreprise(e) {
  return `<div class="es-entreprise" id="o-entreprise" tabindex="-1">
      ${e.fictive
    ? `<p class="es-entreprise-nom"><b>Entreprise fictive</b></p>
       <p>Pour la démonstration : son SIRET est inventé (${siretLisible(e.siret)}) et rien n’est vérifié.</p>`
    : e.verifie
    ? `<p class="es-entreprise-nom">${picto('valide', { taille: 22 })}<b>${echapper(e.nom)}</b></p>
       <p>${e.ville ? `${echapper(e.ville)} · ` : ''}Entreprise en activité · SIRET ${siretLisible(e.siret)}</p>`
    : `<p class="es-entreprise-nom"><b>SIRET ${siretLisible(e.siret)}</b></p>
       <p>L’annuaire des entreprises ne répond pas pour l’instant. Votre numéro est bien formé : il sera vérifié plus tard.</p>`}
      <button type="button" class="bk-lien" data-changer-siret>${e.fictive ? 'Donner un vrai SIRET' : 'Ce n’est pas mon entreprise : changer de numéro'}</button>
    </div>
    <p class="bk-aide">Démo : sur le vrai site, l’équipe Boutik valide chaque boutique avant qu’elle apparaisse dans le village. Ici, elle est acceptée tout de suite.</p>`;
}

function afficherOuverture() {
  ouverture ??= { etape: 0, siret: '', entreprise: null, prenom: '', email: '', motDePasse: '', nom: '', genre: '', logo: { genre: 'initiales', texte: '' }, couleur: COULEURS_MARQUE[0].couleur };
  const o = ouverture;
  document.title = 'Ouvrir ma boutique · Boutik';
  const corps = [
    // (DÉMO : le lien « entreprise fictive » permet d'essayer sans SIRET. À retirer sur le vrai site.)
    () => (o.entreprise ? carteEntreprise(o.entreprise) : `${champ({
      id: 'o-siret', etiquette: 'Numéro de SIRET de votre entreprise', valeur: o.siret,
      aide: '14 chiffres. Il figure sur votre Kbis ou votre avis de situation. Nous le vérifions dans l’annuaire officiel des entreprises.',
      attributs: 'inputmode="numeric" autocomplete="off" required', max: 20,
    })}
      <p class="es-fictif">Démo : pas de SIRET sous la main ? <button type="button" class="bk-lien" data-siret-fictif>Essayer avec une entreprise fictive</button></p>`),
    () => `
      ${champ({ id: 'o-prenom', etiquette: 'Votre prénom', valeur: o.prenom, attributs: 'autocomplete="given-name" required', max: 30 })}
      ${champ({ id: 'o-email', etiquette: 'Adresse e-mail', type: 'email', valeur: o.email, attributs: 'autocomplete="email" required' })}
      ${champ({ id: 'o-motdepasse', etiquette: 'Mot de passe', type: 'password', valeur: o.motDePasse, aide: '8 caractères au minimum.', attributs: 'autocomplete="new-password" minlength="8" required' })}`,
    () => `
      ${champ({ id: 'o-nom', etiquette: 'Nom de la boutique', valeur: o.nom, attributs: 'required', max: 40 })}
      ${champ({ id: 'o-genre', etiquette: 'En une ligne', valeur: o.genre, aide: 'Ce que vous vendez, en quelques mots. Exemple : « Maille et lin, fabriqués en France ».', max: 80 })}`,
    () => `
      <div class="es-apercu-marque" id="o-apercu"></div>
      ${choixLogo(o.logo)}
      ${nuancier('couleur', o.couleur)}`,
  ][o.etape]();
  racine.innerHTML = `
    <header class="es-barre es-barre-porte">
      <a class="es-logo-boutik" href="${SITE}" aria-label="Boutik : revenir au site">${logoBoutik({ hauteur: 26, marge: false })}</a>
      <a class="bk-lien" href="#">${picto('fermer')}Abandonner</a>
    </header>
    <main class="es-porte es-ouverture" id="contenu">
      <form class="es-carte" id="es-ouverture" novalidate>
        <ol class="es-etapes" aria-hidden="true">${ETAPES.map((nom, i) => `<li class="${i === o.etape ? 'ici' : i < o.etape ? 'faite' : ''}"><span>${i < o.etape ? picto('valide', { taille: 18 }) : i + 1}</span>${nom}</li>`).join('')}</ol>
        <h1 tabindex="-1"><span class="bk-masque">Ouvrir ma boutique, étape ${o.etape + 1} sur ${ETAPES.length} : </span>${ETAPES[o.etape]}</h1>
        ${corps}
        <div class="es-actions">
          <button type="submit" class="bk-bouton principal">${o.etape === DERNIERE ? 'Ouvrir ma boutique' : o.etape === 0 ? (o.entreprise ? (o.entreprise.fictive ? 'Continuer avec l’entreprise fictive' : 'C’est mon entreprise, continuer') : 'Vérifier ce numéro') : 'Continuer'}${picto('fleche-droite')}</button>
          ${o.etape > 0 ? `<button type="button" class="bk-bouton" data-retour-etape>${picto('fleche-gauche')}Retour</button>` : ''}
        </div>
        <p class="bk-aide">Démo : votre compte et votre boutique sont gardés sur cet appareil. Seul le SIRET est envoyé, à l’annuaire officiel, pour le vérifier.</p>
      </form>
    </main>`;
  if (o.etape === DERNIERE) majApercuOuverture();
}

function majApercuOuverture() {
  const o = ouverture;
  const cadre = racine.querySelector('#o-apercu');
  if (!cadre) return;
  const logo = o.logo.genre === 'image' && o.logo.src ? { logo: o.logo.src } : { initiales: echapper(o.logo.texte || initialesDe(o.nom)) };
  cadre.innerHTML = `${logoMarque({ ...logo, plaque: o.couleur })}<p><b>${echapper(o.nom)}</b><small>${echapper(o.genre)}</small></p>`;
}

// Étape « Votre entreprise » : la clé du numéro, puis l'annuaire. Renvoie vrai quand l'entreprise est retenue
// (elle s'affiche alors, et le commerçant la confirme avec le même bouton).
async function verifierSiret() {
  const o = ouverture;
  o.siret = chiffresSiret(racine.querySelector('#o-siret').value);
  const refus = (message) => { montrerErreurs({ 'o-siret': message }); return false; };
  if (o.siret.length !== 14) return refus('Un SIRET a 14 chiffres. Vérifiez votre numéro.');
  if (!siretBienForme(o.siret)) return refus('Ce numéro n’est pas un SIRET : un chiffre est sans doute faux. Vérifiez-le sur votre Kbis.');
  if (bureau.siretPris(o.siret)) return refus('Une boutique existe déjà pour cette entreprise. Connectez-vous à son compte.');
  const bouton = racine.querySelector('#es-ouverture button[type="submit"]');
  bouton.disabled = true;
  bouton.firstChild.textContent = 'Vérification…';
  const trouve = await chercherEntreprise(o.siret);
  if (ouverture !== o || o.etape !== 0) return false; // la personne est partie pendant la recherche
  bouton.disabled = false;
  bouton.firstChild.textContent = 'Vérifier ce numéro';
  if (trouve.etat === 'inconnu') return refus('L’annuaire des entreprises ne connaît pas ce SIRET. Vérifiez votre numéro.');
  if (trouve.etat === 'trouve' && !trouve.active) return refus(`L’annuaire indique que cet établissement est fermé${trouve.nom ? ` (${echapper(trouve.nom)})` : ''}. Il faut une entreprise en activité pour ouvrir une boutique.`);
  o.entreprise = trouve.etat === 'trouve'
    ? { siret: o.siret, nom: trouve.nom, ville: trouve.ville, verifie: true }
    : { siret: o.siret, nom: '', ville: '', verifie: false };
  return true;
}

async function validerOuverture() {
  const o = ouverture;
  const v = (nom) => racine.querySelector(`#${nom}`)?.value.trim() ?? '';
  if (o.etape === 0) {
    if (!o.entreprise) {
      if (!(await verifierSiret())) return;
      afficherOuverture();
      racine.querySelector('#o-entreprise').focus();
      return;
    }
    // Le nom de l'entreprise sert de premier nom de boutique, à changer librement à l'étape suivante.
    if (!o.nom && !o.entreprise.fictive) o.nom = o.entreprise.nom.slice(0, 40);
  } else if (o.etape === 1) {
    Object.assign(o, { prenom: v('o-prenom'), email: v('o-email'), motDePasse: racine.querySelector('#o-motdepasse').value });
    const erreurs = {};
    if (!o.prenom) erreurs['o-prenom'] = 'Indiquez votre prénom.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) erreurs['o-email'] = 'Indiquez une adresse e-mail, comme nom@exemple.fr.';
    if (o.motDePasse.length < 8) erreurs['o-motdepasse'] = 'Choisissez un mot de passe d’au moins 8 caractères.';
    if (!montrerErreurs(erreurs)) return;
  } else if (o.etape === 2) {
    Object.assign(o, { nom: v('o-nom'), genre: v('o-genre') });
    if (!montrerErreurs(o.nom ? {} : { 'o-nom': 'Indiquez le nom de votre boutique.' })) return;
    if (!o.logo.texte) o.logo.texte = initialesDe(o.nom);
  } else {
    const logo = o.logo.genre === 'image' && o.logo.src ? o.logo : { genre: 'initiales', texte: o.logo.texte || initialesDe(o.nom) };
    const resultat = bureau.ouvrir({ prenom: o.prenom, email: o.email, motDePasse: o.motDePasse, entreprise: o.entreprise, fiche: ficheNeuve({ nom: o.nom, genre: o.genre, logo, couleur: o.couleur }) });
    if (resultat.erreur === 'siret') {
      Object.assign(o, { etape: 0, entreprise: null });
      afficherOuverture();
      montrerErreurs({ 'o-siret': 'Une boutique existe déjà pour cette entreprise. Connectez-vous à son compte.' });
      return;
    }
    if (resultat.erreur === 'email') {
      o.etape = 1;
      afficherOuverture();
      montrerErreurs({ 'o-email': 'Un compte existe déjà avec cette adresse. Connectez-vous, ou choisissez-en une autre.' });
      return;
    }
    if (resultat.erreur) return annoncer(PLUS_DE_PLACE, { erreur: true });
    id = resultat.id;
    ouverture = null;
    window.location.hash = '';
    afficher();
    annoncer('Votre boutique est ouverte. Elle n’est pas encore en ligne : ajoutez vos articles, puis publiez.');
    return;
  }
  o.etape += 1;
  afficherOuverture();
  racine.querySelector('h1').focus();
}

// ---------------------------------------------------------------- Le bureau : la barre, le menu, l'état du brouillon

const ECRANS = [
  { hash: '', nom: 'Accueil', icone: 'maison' },
  { hash: 'articles', nom: 'Articles', icone: 'vetement' },
  { hash: 'boutique', nom: 'Ma boutique', icone: 'boutique' },
  { hash: 'amenagement', nom: 'Aménagement', icone: 'plan' },
  { hash: 'vendeur', nom: 'Mon vendeur', icone: 'message' },
  { hash: 'commandes', nom: 'Commandes et avis', icone: 'paquet' },
];

// Ce qui empêche de publier, en clair.
function manques() {
  const fiche = bureau.brouillon(id);
  const liste = [];
  if (!fiche.nom) liste.push('le nom de la boutique');
  if (!bureau.base(id) && !fiche.articles.some((a) => !a.masque)) liste.push('au moins un article en ligne');
  return liste;
}

function majBarre() {
  const nombre = bureau.changements(id).length;
  const enLigne = bureau.enLigne(id);
  const etat = racine.querySelector('#es-etat');
  if (!etat) return;
  etat.className = `es-etat ${nombre ? 'brouillon' : 'a-jour'}`;
  etat.innerHTML = nombre
    ? `${picto('crayon', { taille: 20 })}<span><b>${enLigne ? 'Brouillon' : 'Pas encore en ligne'}</b> · ${pluriel(nombre, 'modification')} à publier</span>`
    : `${picto('valide', { taille: 20 })}<span><b>En ligne</b> · tout est publié</span>`;
  racine.querySelector('#es-publier').disabled = nombre === 0;
  // Un seul bouton pour regarder comme un visiteur : le brouillon s'il y a des changements, sinon la boutique en ligne.
  const voir = racine.querySelector('#es-voir');
  voir.href = nombre ? `${SITE}?apercu=${id}` : `${SITE}?marque=${id}`;
  voir.innerHTML = `${picto('oeil')}${nombre ? 'Aperçu' : 'Voir sur le site'}`;
  voir.title = nombre ? 'Voir le brouillon comme un visiteur, dans un nouvel onglet' : 'Voir votre boutique comme un visiteur, dans un nouvel onglet';
  const apercu = bureau.apercu(id);
  racine.querySelector('#es-marque').innerHTML = `${logoMarque(apercu)}<span><b>${echapper(apercu.nom)}</b><small>Espace boutique</small></span>`;
}

// Le menu et les aperçus se collent juste sous la barre : sa hauteur change avec la largeur de l'écran.
function majHauteur() {
  const barre = racine.querySelector('.es-barre');
  if (barre) document.documentElement.style.setProperty('--es-haut-barre', `${barre.offsetHeight}px`);
}
window.addEventListener('resize', majHauteur);

function afficherBureau(ecran, argument) {
  racine.innerHTML = `
    <a class="es-evitement" href="#contenu">Aller au contenu</a>
    <header class="es-barre">
      <a class="es-marque" id="es-marque" href="#"></a>
      <p class="es-etat" id="es-etat" role="status"></p>
      <div class="es-barre-actions">
        <a class="bk-bouton" id="es-voir" href="${SITE}" target="_blank" rel="noopener"></a>
        <button type="button" class="bk-bouton principal" id="es-publier">Publier</button>
      </div>
    </header>
    <div class="es-corps">
      <nav class="es-nav" aria-label="Espace boutique">
        <ul>
          ${ECRANS.map((e) => `<li><a href="#${e.hash}" ${e.hash === ecran.hash ? 'aria-current="page"' : ''}>${picto(e.icone)}<span>${e.nom}</span></a></li>`).join('')}
        </ul>
        <ul class="es-nav-bas">
          <li><a href="${SITE}">${picto('fleche-gauche')}<span>Revenir au site</span></a></li>
          <li><button type="button" data-deconnexion>${picto('deconnexion')}<span>Se déconnecter</span></button></li>
        </ul>
      </nav>
      <main id="contenu" class="es-contenu" tabindex="-1"></main>
    </div>`;
  document.title = `${ecran.nom} · ${bureau.brouillon(id).nom || 'Espace boutique'} · Boutik`;
  majBarre();
  majHauteur();
  ecran.afficher(racine.querySelector('#contenu'), argument);
  racine.querySelector('.es-nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// ---------------------------------------------------------------- Écran : accueil (tableau de bord)

const virgule = (nombre) => nombre.toFixed(1).replace('.', ',');

function ecranAccueil(zone) {
  const fiche = bureau.brouillon(id);
  const publie = bureau.enLigne(id) ? bureau.publie(id) : null;
  const base = bureau.base(id);
  const enLigne = publie ? publie.articles.filter((a) => !a.masque) : [];
  const etapes = [
    { nom: 'Un nom et une présentation', fait: Boolean(fiche.nom && fiche.genre), hash: 'boutique' },
    { nom: 'Votre histoire, en deux ou trois phrases', fait: fiche.histoire.length >= 40, hash: 'boutique' },
    { nom: 'Trois articles au moins', fait: fiche.articles.filter((a) => !a.masque).length >= 3, hash: 'articles' },
    { nom: 'Une réponse de votre vendeur', fait: Object.values(fiche.reponses).some(Boolean), hash: 'vendeur' },
    { nom: 'Tout est publié', fait: bureau.enLigne(id) && bureau.changements(id).length === 0, hash: '' },
  ];
  const faites = etapes.filter((e) => e.fait).length;

  // Les chiffres : seulement ce qui est compté pour de vrai sur cet appareil. La note garde ses avis d'exemple, signalés.
  const note = noteDe(id);
  const aPreparer = commandesDe(id).filter((c) => c.etat === 'a-preparer').length;
  const compteurs = vues();
  const regardes = enLigne.map((a) => ({ nom: a.nom, vues: Number(compteurs[a.id]) || 0 })).filter((a) => a.vues > 0).sort((a, b) => b.vues - a.vues);
  const totalVues = regardes.reduce((somme, a) => somme + a.vues, 0);
  const tuile = (libelle, valeur, detail = '') => `<li class="es-tuile"><p class="es-tuile-libelle">${libelle}</p><p class="es-tuile-valeur">${valeur}</p>${detail ? `<p class="es-tuile-detail">${detail}</p>` : ''}</li>`;
  const prenom = bureau.prenom(id);
  const entreprise = bureau.entreprise(id);

  zone.innerHTML = `
    <h1 tabindex="-1">${prenom ? `Bonjour ${echapper(prenom)}` : 'Bonjour'}</h1>
    ${entreprise ? `<p class="es-entreprise-ligne">${entreprise.fictive ? 'Entreprise fictive, pour la démonstration' : `${entreprise.nom ? `${echapper(entreprise.nom)} · ` : ''}SIRET ${siretLisible(entreprise.siret)} · ${entreprise.verifie ? 'vérifié dans l’annuaire des entreprises' : 'à vérifier'}`}</p>` : ''}
    <section class="es-carte" aria-labelledby="es-pret-titre">
      <h2 id="es-pret-titre">${faites === etapes.length ? 'Votre boutique est prête' : `Votre boutique est prête à ${Math.round(faites / etapes.length * 100)} %`}</h2>
      <div class="es-jauge" role="img" aria-label="${faites} étapes faites sur ${etapes.length}"><span style="width:${faites / etapes.length * 100}%"></span></div>
      <ul class="es-liste-etapes">
        ${etapes.map((e) => `
          <li class="${e.fait ? 'faite' : ''}">
            <span class="es-coche">${e.fait ? picto('valide', { taille: 18 }) : ''}</span>
            <span>${e.nom}<span class="bk-masque">${e.fait ? ' : fait' : ' : à faire'}</span></span>
            ${e.fait || !e.hash ? '' : `<a class="bk-lien" href="#${e.hash}">Compléter<span class="bk-masque"> : ${e.nom}</span></a>`}
          </li>`).join('')}
      </ul>
    </section>
    <section aria-labelledby="es-chiffres-titre">
      <h2 id="es-chiffres-titre">Vos chiffres</h2>
      <ul class="es-tuiles">
        ${tuile('Articles en ligne', enLigne.length, publie ? '' : 'Rien n’est encore publié')}
        ${tuile('Note des visiteurs', note.moyenne === null ? '–' : `${virgule(note.moyenne)}<small> sur 5</small>`,
    note.moyenne === null ? 'Pas encore d’avis' : `${pluriel(note.nombre, 'avis', 'avis')}${base?.avis ? `, dont ${base.avis.nombre} d’exemple` : ''}`)}
        ${tuile('Demandes à préparer', aPreparer, 'Reçues sur cet appareil')}
        ${tuile('Fiches ouvertes', totalVues, 'Sur cet appareil')}
      </ul>
    </section>
    <section class="es-carte" aria-labelledby="es-regardes-titre">
      <h2 id="es-regardes-titre">Vos articles les plus regardés</h2>
      ${regardes.length ? `
        <ol class="es-classement">
          ${regardes.slice(0, 5).map((a) => `
            <li>
              <span class="es-classement-nom">${echapper(a.nom)}</span>
              <span class="es-classement-barre" aria-hidden="true"><span style="width:${Math.max(4, a.vues / regardes[0].vues * 100)}%"></span></span>
              <span class="es-classement-valeur">${pluriel(a.vues, 'ouverture')}</span>
            </li>`).join('')}
        </ol>`
    : '<p class="es-vide">Personne n’a encore ouvert vos fiches sur cet appareil. Ouvrez un de vos articles sur le site : il apparaîtra ici.</p>'}
    </section>
    <p class="bk-aide">Démo : sans serveur, ces chiffres comptent seulement ce qui se passe sur cet appareil.</p>`;
}

// ---------------------------------------------------------------- Écran : articles

function rayonDe(a) {
  if (!a.forme) return origineDe(a.id)?.categorie ?? 'Accessoires';
  return FORMES[a.forme];
}

function ecranArticles(zone) {
  const fiche = bureau.brouillon(id);
  const exposes = fiche.articles.filter((a) => estExpose(a.id)).length;
  const puce = (a) => (estExpose(a.id) ? '<span class="es-puce violet">Exposé en 3D</span>'
    : a.masque ? '<span class="es-puce gris">Masqué</span>' : '<span class="es-puce">En ligne</span>');
  zone.innerHTML = `
    <div class="es-tete">
      <h1 tabindex="-1">Articles</h1>
      <a class="bk-bouton fonce" href="#article/nouveau">${picto('plus')}Ajouter un article</a>
    </div>
    ${fiche.articles.length ? `
      <p class="es-compte">${pluriel(fiche.articles.length, 'article')}${exposes ? `, dont ${exposes} ${exposes > 1 ? 'exposés' : 'exposé'} dans votre boutique 3D` : ''}.</p>
      <ul class="es-articles">
        ${fiche.articles.map((a) => `
          <li><a class="es-article" href="#article/${a.id}">
            <span class="es-vignette">${visuelArticle(a, origineDe(a.id))}</span>
            <span class="es-article-texte"><b>${echapper(a.nom)}</b><small>${echapper(rayonDe(a))} · ${prixFormate(a.prix)}</small></span>
            ${puce(a)}
            <span class="es-modifier">Modifier${picto('fleche-droite', { taille: 20 })}</span>
          </a></li>`).join('')}
      </ul>`
    : `<div class="es-carte es-vide"><p>Aucun article pour l’instant. Ajoutez le premier : un type de vêtement, une couleur, un prix, et c’est prêt.</p></div>`}`;
}

function ecranArticle(zone, idArticle) {
  const fiche = bureau.brouillon(id);
  const existant = fiche.articles.find((a) => a.id === idArticle);
  if (idArticle !== 'nouveau' && !existant) {
    window.location.hash = 'articles';
    return;
  }
  travail = existant ? structuredClone(existant)
    : { id: bureau.idArticle(id), forme: 'tshirt', nom: '', prix: 0, couleur: '#b27ffe', nomCouleur: '', description: '', matiere: '', tailles: ['S', 'M', 'L'], photo: '', masque: false };
  const expose = estFige(travail.id);
  const fige = expose ? 'disabled' : '';
  zone.innerHTML = `
    <a class="bk-lien es-retour" href="#articles">${picto('fleche-gauche')}Tous les articles</a>
    <h1 tabindex="-1">${existant ? echapper(existant.nom) : 'Nouvel article'}</h1>
    ${expose ? `<p class="es-info">${picto('cube')}<span>Cet article est exposé dans votre boutique 3D, dans son agencement d’origine : son type, sa couleur et sa photo ne se changent pas. Pour les changer, <a class="bk-lien" href="#amenagement">aménagez votre boutique</a>.</span></p>` : ''}
    <div class="es-deux">
      <form class="es-carte es-formulaire" id="es-article" novalidate>
        <div class="bk-champ">
          <label for="a-forme">Type d’article</label>
          <select id="a-forme" ${fige}>
            ${Object.entries(FORMES).map(([forme, nom]) => `<option value="${forme}" ${travail.forme === forme ? 'selected' : ''}>${nom}</option>`).join('')}
            <option value="" ${travail.forme ? '' : 'selected'}>Accessoire ou autre (avec une photo)</option>
          </select>
        </div>
        <div class="es-couleur">
          <div class="bk-champ">
            <label for="a-couleur">Couleur</label>
            <input type="color" id="a-couleur" value="${travail.couleur}" ${fige}>
          </div>
          ${champ({ id: 'a-nomcouleur', etiquette: 'Nom de la couleur', valeur: travail.nomCouleur, max: 30, attributs: 'placeholder="Exemple : Écru"' })}
        </div>
        <div class="bk-champ">
          <span class="es-etiquette" id="a-photo-nom">Photo <span class="es-option" id="a-photo-option"></span></span>
          <div class="es-photo">
            <label class="bk-bouton es-fichier ${expose ? 'inactif' : ''}">${picto('image')}Choisir une photo<input type="file" id="a-photo" accept="image/png,image/jpeg,image/webp" aria-labelledby="a-photo-nom" ${fige}></label>
            <button type="button" class="bk-lien" id="a-photo-retirer" hidden>Retirer la photo</button>
          </div>
          <p class="bk-aide">Sans photo, l’article est montré par un dessin de son type, à sa couleur.</p>
          <p class="bk-erreur-champ" id="a-photo-erreur" role="alert"></p>
        </div>
        ${champ({ id: 'a-nom', etiquette: 'Nom de l’article', valeur: travail.nom, max: 60, attributs: 'required' })}
        <div class="bk-champ">
          <label for="a-prix">Prix</label>
          <div class="bk-avec-unite es-court"><input id="a-prix" type="text" inputmode="decimal" value="${travail.prix ? String(travail.prix).replace('.', ',') : ''}" required><span>€</span></div>
          <p class="bk-erreur-champ" id="a-prix-erreur" role="alert"></p>
        </div>
        ${champ({ id: 'a-description', etiquette: 'Description', valeur: travail.description, long: true, max: 240, aide: 'Une ou deux phrases : la coupe, les détails.' })}
        ${champ({ id: 'a-matiere', etiquette: 'Matière', valeur: travail.matiere, max: 60, attributs: 'placeholder="Exemple : Coton biologique"' })}
        <fieldset class="bk-groupe">
          <legend>Tailles proposées</legend>
          <div class="es-tailles" id="a-tailles"></div>
          <p class="bk-erreur-champ" id="a-tailles-erreur" role="alert"></p>
        </fieldset>
        <label class="es-case ${expose ? 'inactif' : ''}">
          <input type="checkbox" id="a-visible" ${travail.masque ? '' : 'checked'} ${fige}>
          <span><b>Montrer cet article aux visiteurs</b><small>${expose ? 'Un article exposé en 3D reste visible.' : 'Décochez pour le garder de côté sans le supprimer.'}</small></span>
        </label>
        <div class="es-actions">
          <button type="submit" class="bk-bouton fonce">${picto('valide')}Enregistrer l’article</button>
          <a class="bk-bouton" href="#articles">Annuler</a>
          ${existant && !expose ? `<button type="button" class="bk-lien es-danger" data-supprimer>${picto('corbeille')}Supprimer</button>` : ''}
        </div>
        <p class="bk-aide">L’article est enregistré dans votre brouillon. Les visiteurs le voient après « Publier ».</p>
      </form>
      <aside class="es-apercu-article" aria-label="Aperçu de l’article">
        <p class="es-surtitre">Aperçu</p>
        <div class="es-fiche-apercu" id="a-apercu"></div>
      </aside>
    </div>`;
  majTailles();
  majApercuArticle();
}

function majTailles() {
  const proposees = taillesPour(travail.forme);
  travail.tailles = travail.tailles.filter((t) => proposees.includes(t));
  if (!travail.tailles.length) travail.tailles = proposees.length === 1 ? [...proposees] : proposees.slice(1, 4);
  racine.querySelector('#a-tailles').innerHTML = proposees.map((t) => `
    <label><input type="checkbox" name="a-taille" value="${t}" ${travail.tailles.includes(t) ? 'checked' : ''}>${t}</label>`).join('');
}

function majApercuArticle() {
  const origine = origineDe(travail.id);
  racine.querySelector('#a-apercu').innerHTML = `
    <span class="es-fiche-image">${visuelArticle(travail, origine)}</span>
    <span class="es-fiche-marque">${echapper(bureau.brouillon(id).nom)}</span>
    <span class="es-fiche-nom">${echapper(travail.nom || 'Nom de l’article')}</span>
    <span class="es-fiche-prix">${prixFormate(travail.prix)}</span>
    <span class="es-fiche-detail">${echapper([travail.matiere, travail.nomCouleur].filter(Boolean).join(' · '))}</span>`;
  racine.querySelector('#a-photo-retirer').hidden = !travail.photo;
  racine.querySelector('#a-photo-option').textContent = travail.forme ? '(facultative)' : '(nécessaire pour un accessoire)';
  racine.querySelector('#a-couleur').closest('.bk-champ').hidden = !travail.forme;
}

const lirePrix = (valeur) => Number(String(valeur).replace(',', '.').replace(/[^\d.]/g, ''));

function lireArticle() {
  const v = (nom) => racine.querySelector(`#${nom}`).value;
  Object.assign(travail, {
    forme: v('a-forme'), couleur: v('a-couleur'), nomCouleur: v('a-nomcouleur').trim(), nom: v('a-nom').trim(),
    prix: lirePrix(v('a-prix')) || 0, description: v('a-description').trim(), matiere: v('a-matiere').trim(),
    tailles: [...racine.querySelectorAll('input[name="a-taille"]:checked')].map((c) => c.value),
    masque: !racine.querySelector('#a-visible').checked,
  });
}

function enregistrerArticle() {
  lireArticle();
  const erreurs = {};
  if (!travail.forme && !travail.photo && !origineDe(travail.id)?.photo) erreurs['a-photo'] = 'Ajoutez une photo : un accessoire n’a pas de dessin.';
  if (!travail.nom) erreurs['a-nom'] = 'Donnez un nom à l’article.';
  if (!(travail.prix > 0)) erreurs['a-prix'] = 'Indiquez un prix en euros, comme 49 ou 49,90.';
  else if (travail.prix > 9999) erreurs['a-prix'] = 'Le prix ne peut pas dépasser 9 999 €.';
  if (!travail.tailles.length) erreurs['a-tailles'] = 'Cochez au moins une taille.';
  if (!montrerErreurs(erreurs)) return;
  const article = travail;
  const ok = bureau.modifier(id, (fiche) => {
    const rang = fiche.articles.findIndex((a) => a.id === article.id);
    if (rang >= 0) fiche.articles[rang] = article;
    else fiche.articles.push(article);
  });
  if (!ok) return annoncer(PLUS_DE_PLACE, { erreur: true });
  window.location.hash = 'articles';
  annoncer(`« ${article.nom} » est enregistré dans votre brouillon.`);
}

// ---------------------------------------------------------------- Écran : ma boutique (identité et histoire)

function ecranBoutique(zone) {
  const fiche = bureau.brouillon(id);
  zone.innerHTML = `
    <h1 tabindex="-1">Ma boutique</h1>
    <div class="es-deux">
      <form class="es-carte es-formulaire" id="es-boutique" novalidate>
        ${champ({ id: 'b-nom', etiquette: 'Nom de la boutique', valeur: fiche.nom, max: 40, attributs: 'data-auto="nom" required' })}
        ${champ({ id: 'b-genre', etiquette: 'En une ligne', valeur: fiche.genre, max: 80, aide: 'Ce que vous vendez, en quelques mots.', attributs: 'data-auto="genre"' })}
        ${champ({ id: 'b-histoire', etiquette: 'Votre histoire', valeur: fiche.histoire, long: true, max: 400, aide: 'Deux ou trois phrases. Les visiteurs la lisent sur votre page, et votre vendeur la raconte.', attributs: 'data-auto="histoire"' })}
        ${choixLogo(fiche.logo, { origine: Boolean(bureau.base(id)?.logo) })}
        ${nuancier('couleur', fiche.couleur)}
        <p class="es-enregistre" id="es-enregistre" role="status"></p>
      </form>
      <aside class="es-apercu-article" aria-label="Aperçu de votre page">
        <p class="es-surtitre">Aperçu</p>
        <div class="es-fiche-apercu es-page-apercu" id="b-apercu"></div>
      </aside>
    </div>
    <section class="es-carte es-affiches" id="es-affiches" aria-labelledby="es-affiches-titre"></section>
    ${bureau.creee(id) ? `
    <section class="es-carte es-suppression" aria-labelledby="es-suppression-titre">
      <h2 id="es-suppression-titre">Supprimer ma boutique</h2>
      <p>Votre boutique quitte le village. Vos articles, vos demandes et votre compte commerçant sont effacés. C’est définitif.</p>
      <button type="button" class="bk-bouton es-bouton-danger" data-supprimer>${picto('corbeille')}Supprimer ma boutique</button>
    </section>` : ''}`;
  majApercuBoutique();
  majAffiches();
}

// La carte « Affiches de la devanture » : une affiche par vitre (A3 portrait ou paysage, un carreau entier, toute la
// vitre) et une affiche A4 sur le présentoir devant la porte. Chaque vitre est dessinée à l'échelle, avec son affiche
// là où elle sera dans la rue. À l'arrivée d'une image, le format suit son sens ; le commerçant le change ensuite.
const pourCent = (part) => `${(part * 100).toFixed(2)}%`;
function apercuAffiche(place, affiche) {
  const image = affiche ? `<img src="${affiche.image}" class="${affiche.remplir ? 'remplir' : ''}" alt="">` : '';
  if (place.a4) return `<div class="es-chevalet"><div class="es-pose ${affiche ? '' : 'vide'}">${image || '<span>A4</span>'}</div></div>`;
  const format = formatVitre(affiche?.format ?? 'paysage');
  const largeur = VERRE.x2 - VERRE.x1, hauteur = VERRE.y2 - VERRE.y1;
  const gauche = (format.x - format.largeur / 2 - VERRE.x1) / largeur; // sur la vitre de droite ; celle de gauche est son miroir
  const cote = place.id === 'gauche' ? 1 - gauche - format.largeur / largeur : gauche;
  const style = `left:${pourCent(cote)};top:${pourCent((VERRE.y2 - format.y - format.hauteur / 2) / hauteur)};width:${pourCent(format.largeur / largeur)};height:${pourCent(format.hauteur / hauteur)}`;
  return `<div class="es-vitrine"><div class="es-pose ${affiche ? '' : 'vide'} ${format.plein ? 'plein' : ''}" style="${style}">${image || '<span>A3</span>'}</div></div>`;
}
function majAffiches() {
  const affiches = bureau.brouillon(id).affiches;
  racine.querySelector('#es-affiches').innerHTML = `
    <h2 id="es-affiches-titre">Affiches de la devanture</h2>
    <p>Une promotion, une nouveauté, vos horaires : les visiteurs voient vos affiches depuis l’allée. Comme le reste, elles sont en ligne après « Publier ».</p>
    <ul class="es-affiches-liste">
      ${PLACES_AFFICHES.map((place) => {
    const affiche = affiches[place.id];
    return `
        <li class="es-affiche">
          <div class="es-affiche-apercu" aria-hidden="true">${apercuAffiche(place, affiche)}</div>
          <h3 id="affiche-${place.id}-nom">${place.nom}</h3>
          ${affiche ? '' : `<p class="bk-aide">${place.a4 ? 'Une affiche A4, en portrait.' : 'Une affiche A3, un carreau ou toute la vitre : vous choisissez après avoir donné l’image.'}</p>`}
          ${affiche && !place.a4 ? `
          <fieldset class="bk-groupe es-affiche-format">
            <legend>Format</legend>
            <div class="bk-choix">
              ${FORMATS_VITRE.map((f) => `<label><input type="radio" name="affiche-format-${place.id}" value="${f.id}" data-affiche-format="${place.id}" ${affiche.format === f.id ? 'checked' : ''}>${f.nom}</label>`).join('')}
            </div>
          </fieldset>` : ''}
          ${affiche ? `
          <label class="es-case">
            <input type="checkbox" data-affiche-remplir="${place.id}" ${affiche.remplir ? 'checked' : ''}>
            <span><b>Remplir toute ${!place.a4 && formatVitre(affiche.format).plein ? 'la surface' : 'la feuille'}</b><small>${affiche.remplir ? 'Ce qui dépasse est rogné sur les bords.' : 'Votre image est entière, avec une marge blanche si besoin.'}</small></span>
          </label>` : ''}
          <div class="es-affiche-gestes">
            <label class="bk-bouton es-fichier">${picto('image')}${affiche ? 'Changer l’image' : 'Choisir une image'}<input type="file" data-affiche="${place.id}" accept="image/png,image/jpeg,image/webp" aria-labelledby="affiche-${place.id}-nom"></label>
            ${affiche ? `<button type="button" class="bk-lien es-danger" data-retirer-affiche="${place.id}">Retirer<span class="bk-masque"> l’affiche : ${place.nom}</span></button>` : ''}
          </div>
          <p class="bk-erreur-champ" id="affiche-${place.id}-erreur" role="alert"></p>
        </li>`;
  }).join('')}
    </ul>
    <p class="bk-aide">Format JPG ou PNG.</p>`;
}

function majApercuBoutique() {
  const cadre = racine.querySelector('#b-apercu');
  if (!cadre) return;
  const b = bureau.apercu(id);
  cadre.innerHTML = `
    ${logoMarque(b)}
    <span class="es-fiche-nom">${echapper(b.nom)}</span>
    <span class="es-fiche-detail">${echapper(b.genre)}</span>
    <span class="es-fiche-histoire">${echapper(b.histoire) || 'Votre histoire s’affichera ici.'}</span>`;
}

// ---------------------------------------------------------------- Écran : mon vendeur

function ecranVendeur(zone) {
  const fiche = bureau.brouillon(id);
  const base = bureau.base(id);
  const question = (nom, etiquette, defaut, aide) => champ({
    id: `v-${nom}`, etiquette, valeur: fiche.reponses[nom], long: true, max: nom === 'horaires' ? 200 : 300, aide,
    attributs: `data-auto="reponses.${nom}" ${defaut ? `placeholder="${echapper(defaut)}"` : ''}`,
  });
  zone.innerHTML = `
    <h1 tabindex="-1">Mon vendeur</h1>
    <p class="es-chapeau">${base
    ? 'Dans votre boutique 3D, une personne se tient derrière le comptoir. Les visiteurs lui posent des questions : voici ce qu’elle répond.'
    : 'Une fois votre boutique publiée, une personne se tient derrière son comptoir, dans le village. Les visiteurs lui posent des questions : voici ce qu’elle répond.'}</p>
    <div class="es-deux">
      <form class="es-carte es-formulaire" id="es-vendeur" novalidate>
        ${champ({ id: 'v-nom', etiquette: 'Son nom', valeur: fiche.vendeur.nom, max: 30, aide: 'Un prénom, ou « L’équipe » suivi du nom de la boutique.', attributs: 'data-auto="vendeur.nom"' })}
        <div class="es-question-fixe">
          <p><b>« Quelle est l’histoire de la marque ? »</b></p>
          <p>${fiche.histoire ? echapper(fiche.histoire) : 'Vous n’avez pas encore écrit votre histoire.'}</p>
          <a class="bk-lien" href="#boutique">${picto('crayon', { taille: 20 })}${fiche.histoire ? 'Modifier l’histoire' : 'Écrire l’histoire'}</a>
        </div>
        ${question('taille', '« Comment choisir ma taille ? »', REPONSES_BOUTIK.taille, 'Laissez vide pour garder la réponse de Boutik, écrite en gris.')}
        ${question('commande', '« Comment recevoir ma commande ? »', REPONSES_BOUTIK.commande, 'Laissez vide pour garder la réponse de Boutik, écrite en gris.')}
        ${question('horaires', '« Quels sont vos horaires ? »', '', 'Si vous écrivez vos horaires, cette question est proposée aux visiteurs.')}
        <p class="es-enregistre" id="es-enregistre" role="status"></p>
      </form>
      <aside class="es-carte es-essai" aria-labelledby="es-essai-titre">
        <h2 id="es-essai-titre">Essayer la discussion</h2>
        <p class="bk-aide">Posez une question comme un visiteur. La réponse vient de votre brouillon.</p>
        <ul class="es-fil" id="es-fil" aria-live="polite"></ul>
        <div class="es-questions" id="es-questions"></div>
      </aside>
    </div>`;
  majQuestions();
}

function majQuestions() {
  const zone = racine.querySelector('#es-questions');
  if (zone) zone.innerHTML = questionsDe(bureau.apercu(id)).map((q) => `<button type="button" class="es-question" data-question="${q.id}">${q.texte}</button>`).join('');
}

async function essayerQuestion(idQuestion) {
  const boutique = bureau.apercu(id);
  const question = questionsDe(boutique).find((q) => q.id === idQuestion);
  if (!question) return;
  const { texte } = await repondre(boutique, { question });
  const fil = racine.querySelector('#es-fil');
  const bulle = (classe, contenu) => { const li = document.createElement('li'); li.className = classe; li.textContent = contenu; return li; };
  fil.replaceChildren(bulle('client', question.texte), bulle('vendeur', texte || 'Votre vendeur n’a pas encore de réponse à cette question.'));
}

// ---------------------------------------------------------------- Écran : commandes et avis

const NOMS_ETAT = { 'a-preparer': 'À préparer', prete: 'Prête', remise: 'Terminée' };

// Deux demandes d'exemple pour les boutiques d'exemple (celles qui ont des avis d'exemple). Jamais pour une vraie marque.
function commandesExemple() {
  const base = bureau.base(id);
  if (!base?.avis) return [];
  const [a, b = a, c = a] = base.produits;
  const ligne = (p) => ({ id: p.id, nom: p.nom, taille: p.tailleParDefaut, prix: p.prix });
  return [
    { numero: 'EX-2', exemple: true, prenom: 'Camille', reception: 'retrait', lignes: [ligne(a)] },
    { numero: 'EX-1', exemple: true, prenom: 'Mehdi', reception: 'livraison', lignes: [ligne(b), ligne(c)] },
  ].map((commande) => ({ ...commande, etat: etatGarde(commande.numero, id) || 'a-preparer' }));
}

function ecranCommandes(zone) {
  const commandes = [...commandesDe(id), ...commandesExemple()];
  const base = bureau.base(id);
  const note = noteDe(id);
  const suite = (c) => (c.etat === 'a-preparer' ? ['prete', 'Marquer comme prête']
    : c.etat === 'prete' ? ['remise', c.reception === 'retrait' ? 'Marquer comme remise au client' : 'Marquer comme expédiée'] : null);
  zone.innerHTML = `
    <h1 tabindex="-1">Commandes et avis</h1>
    <section aria-labelledby="es-demandes-titre">
      <h2 id="es-demandes-titre">Demandes des visiteurs</h2>
      ${commandes.length ? `
        <ul class="es-commandes">
          ${commandes.map((c) => {
    const total = c.lignes.reduce((somme, l) => somme + l.prix, 0);
    const prochaine = suite(c);
    return `
            <li class="es-carte es-commande">
              <div class="es-commande-tete">
                <h3>${c.exemple ? 'Exemple' : `Demande ${c.numero}`}${c.prenom ? ` · ${echapper(c.prenom)}` : ''}</h3>
                <span class="es-puce ${c.etat === 'remise' ? 'gris' : c.etat === 'prete' ? 'violet' : ''}">${NOMS_ETAT[c.etat]}</span>
              </div>
              <p class="es-commande-mode">${picto(c.reception === 'retrait' ? 'boutique' : 'livraison', { taille: 20 })}${c.reception === 'retrait' ? 'Retrait en boutique' : 'Livraison à domicile'}${c.exemple ? '' : ` · ${new Date(c.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}</p>
              <ul class="es-lignes">
                ${c.lignes.map((l) => `<li><span>${echapper(l.nom)} · ${l.taille.startsWith('Taille') ? echapper(l.taille) : `Taille ${echapper(l.taille)}`}</span><span>${prixFormate(l.prix)}</span></li>`).join('')}
                <li class="es-total"><span>Total</span><span>${prixFormate(total)}</span></li>
              </ul>
              ${prochaine ? `<button type="button" class="bk-bouton" data-etat="${prochaine[0]}" data-commande="${c.numero}">${prochaine[1]}</button>` : ''}
            </li>`;
  }).join('')}
        </ul>`
    : '<p class="es-carte es-vide">Aucune demande pour l’instant. Quand un visiteur valide son panier sur cet appareil, sa demande arrive ici.</p>'}
      <p class="bk-aide">Démo : rien n’est payé. Les demandes sont celles validées sur cet appareil${base?.avis ? ', plus deux exemples' : ''}.</p>
    </section>
    <section class="es-carte" aria-labelledby="es-avis-titre">
      <h2 id="es-avis-titre">Avis</h2>
      ${note.moyenne === null
    ? '<p class="es-vide">Pas encore d’avis. Les visiteurs notent votre boutique depuis sa page, de une à cinq étoiles.</p>'
    : `<p class="es-note"><b>${virgule(note.moyenne)}</b> sur 5</p>
       <p>${pluriel(note.nombre, 'avis', 'avis')}${base?.avis ? `, dont ${base.avis.nombre} d’exemple` : ''}.</p>
       <p>${note.mienne ? `Note donnée sur cet appareil : ${note.mienne} sur 5.` : 'Personne n’a encore noté votre boutique sur cet appareil.'}</p>`}
    </section>`;
}

// ---------------------------------------------------------------- Publier

function ouvrirDialogue(contenu) {
  const dialogue = document.querySelector('#es-dialogue');
  dialogue.innerHTML = contenu;
  dialogue.showModal();
  dialogue.querySelector('h2').focus();
}

function demanderPublication() {
  const manquants = manques();
  if (manquants.length) {
    ouvrirDialogue(`
      <h2 tabindex="-1">Encore une chose avant de publier</h2>
      <p>Il manque ${new Intl.ListFormat('fr', { type: 'conjunction' }).format(manquants)}.</p>
      <div class="es-actions"><button type="button" class="bk-bouton fonce" data-fermer>J’ai compris</button></div>`);
    return;
  }
  const liste = bureau.changements(id);
  ouvrirDialogue(`
    <h2 tabindex="-1">Publier ${pluriel(liste.length, 'modification')} ?</h2>
    <p>Les visiteurs verront tout de suite :</p>
    <ul class="es-changements">
      ${liste.slice(0, 8).map((ligne) => `<li>${echapper(ligne)}</li>`).join('')}
      ${liste.length > 8 ? `<li>et ${pluriel(liste.length - 8, 'autre modification', 'autres modifications')}</li>` : ''}
    </ul>
    <div class="es-actions">
      <button type="button" class="bk-bouton fonce" data-publier>${picto('valide')}Publier maintenant</button>
      <button type="button" class="bk-bouton" data-fermer>Pas encore</button>
    </div>
    ${bureau.enLigne(id) ? '<button type="button" class="bk-lien es-danger" data-abandonner>Annuler mes modifications</button>' : ''}`);
}

// ---------------------------------------------------------------- Supprimer la boutique

// Un geste définitif : on redit ce qui part, et le bouton par défaut est celui qui garde la boutique.
function demanderSuppression() {
  const aPreparer = commandesDe(id).filter((c) => c.etat === 'a-preparer').length;
  ouvrirDialogue(`
    <h2 tabindex="-1">Supprimer « ${echapper(bureau.brouillon(id).nom)} » ?</h2>
    <p>Votre boutique quitte le village tout de suite. Vos articles, vos demandes et votre compte commerçant sont effacés.</p>
    ${aPreparer ? `<p><b>Il vous reste ${pluriel(aPreparer, 'demande')} à préparer.</b></p>` : ''}
    <p>Cette action est définitive.</p>
    <div class="es-actions">
      <button type="button" class="bk-bouton fonce" data-fermer>Garder ma boutique</button>
      <button type="button" class="bk-bouton es-bouton-danger" data-supprimer-sure>${picto('corbeille')}Supprimer définitivement</button>
    </div>`);
}

// ---------------------------------------------------------------- Aiguillage et gestes

const ROUTES = {
  '': { ...ECRANS[0], afficher: ecranAccueil },
  articles: { ...ECRANS[1], afficher: ecranArticles },
  article: { ...ECRANS[1], afficher: ecranArticle },
  boutique: { ...ECRANS[2], afficher: ecranBoutique },
  amenagement: {
    ...ECRANS[3],
    afficher: (zone) => ecranAmenagement(zone, {
      bureau, id, annoncer, echapper, apres: apresEnregistrement, visuel: (a) => visuelArticle(a, origineDe(a.id)),
    }),
  },
  vendeur: { ...ECRANS[4], afficher: ecranVendeur },
  commandes: { ...ECRANS[5], afficher: ecranCommandes },
};

function afficher({ viser = false } = {}) {
  const [nom, argument] = window.location.hash.slice(1).split('/');
  travail = null;
  if (!id) {
    if (nom === 'ouvrir') afficherOuverture();
    else {
      ouverture = null;
      afficherPorte();
    }
  } else {
    afficherBureau(ROUTES[nom] ?? ROUTES[''], argument);
  }
  window.scrollTo(0, 0);
  if (viser) racine.querySelector('h1')?.focus({ preventScroll: true });
}
window.addEventListener('hashchange', () => afficher({ viser: true }));

// Les champs marqués `data-auto` s'enregistrent tout seuls dans le brouillon, un instant après la frappe.
let minuterieAuto = 0;
function enregistrerAuto(cible) {
  const [premier, second] = cible.dataset.auto.split('.');
  const ok = bureau.modifier(id, (fiche) => {
    if (second) fiche[premier][second] = cible.value;
    else fiche[premier] = cible.value;
  });
  apresEnregistrement(ok);
}
function apresEnregistrement(ok) {
  if (!ok) return annoncer(PLUS_DE_PLACE, { erreur: true });
  majBarre();
  majApercuBoutique();
  majQuestions();
  const etat = racine.querySelector('#es-enregistre');
  if (etat) etat.innerHTML = `${picto('valide', { taille: 20 })}Enregistré dans votre brouillon`;
  return undefined;
}

racine.addEventListener('input', (event) => {
  const cible = event.target;
  if (cible.dataset.auto) {
    clearTimeout(minuterieAuto);
    minuterieAuto = setTimeout(() => enregistrerAuto(cible), 250);
  } else if (cible.id === 'logo-texte') {
    cible.value = cible.value.toUpperCase();
    if (ouverture) {
      ouverture.logo = { genre: 'initiales', texte: cible.value.trim() };
      majApercuOuverture();
    } else apresEnregistrement(bureau.modifier(id, (fiche) => { fiche.logo = { genre: 'initiales', texte: cible.value.trim() }; }));
  } else if (travail && cible.closest('#es-article') && cible.type !== 'file') {
    lireArticle();
    if (cible.id === 'a-forme') majTailles();
    majApercuArticle();
  }
});

racine.addEventListener('change', async (event) => {
  const cible = event.target;
  if (cible.dataset.affiche) {
    const place = cible.dataset.affiche;
    try {
      const { image, large } = await preparerAffiche(cible.files[0]);
      // Une image qui en remplace une autre garde le format déjà choisi ; sinon, le format suit le sens de l'image.
      const avant = bureau.brouillon(id).affiches[place];
      const affiche = { image, format: avant?.format ?? (large ? 'paysage' : 'portrait'), remplir: avant?.remplir ?? false };
      const ok = bureau.modifier(id, (fiche) => { fiche.affiches[place] = affiche; });
      if (!ok) return montrerErreurs({ [`affiche-${place}`]: PLUS_DE_PLACE });
      apresEnregistrement(ok);
      majAffiches();
      racine.querySelector(`[data-affiche="${place}"]`).focus();
      annoncer(place === 'presentoir' ? 'Affiche ajoutée sur le présentoir.' : `Affiche ajoutée : ${formatVitre(affiche.format).nom}.`);
    } catch {
      montrerErreurs({ [`affiche-${place}`]: IMAGE_ILLISIBLE });
    }
    return;
  }
  if (cible.dataset.afficheFormat || cible.dataset.afficheRemplir) {
    const place = cible.dataset.afficheFormat ?? cible.dataset.afficheRemplir;
    const format = cible.dataset.afficheFormat ? cible.value : null;
    apresEnregistrement(bureau.modifier(id, (fiche) => {
      const affiche = fiche.affiches[place];
      if (!affiche) return;
      // Une affiche qui couvre un carreau ou la vitre remplit sa surface, sauf si le commerçant le décoche ensuite.
      if (format) Object.assign(affiche, { format, remplir: Boolean(formatVitre(format).plein) });
      else affiche.remplir = cible.checked;
    }));
    majAffiches();
    racine.querySelector(format ? `[data-affiche-format="${place}"]:checked` : `[data-affiche-remplir="${place}"]`)?.focus();
    return;
  }
  if (cible.dataset.auto) {
    clearTimeout(minuterieAuto);
    enregistrerAuto(cible);
  } else if (cible.name === 'couleur') {
    if (ouverture) {
      ouverture.couleur = cible.value;
      majApercuOuverture();
    } else apresEnregistrement(bureau.modifier(id, (fiche) => { fiche.couleur = cible.value; }));
  } else if (cible.name === 'logo-genre') {
    racine.querySelectorAll('.es-logo-reglage').forEach((bloc) => { bloc.hidden = bloc.dataset.pour !== cible.value; });
    const actuel = ouverture ? ouverture.logo : bureau.brouillon(id).logo;
    const nom = ouverture ? ouverture.nom : bureau.brouillon(id).nom;
    // « Une image » ne change rien tant qu'aucune image n'est choisie.
    const logo = cible.value === 'initiales' ? { genre: 'initiales', texte: racine.querySelector('#logo-texte').value.trim() || initialesDe(nom) }
      : cible.value === 'origine' ? { genre: 'origine' } : actuel;
    if (cible.value === 'initiales') racine.querySelector('#logo-texte').value = logo.texte;
    if (ouverture) {
      ouverture.logo = cible.value === 'image' ? { ...actuel, genre: 'image' } : logo;
      majApercuOuverture();
    } else if (logo !== actuel) apresEnregistrement(bureau.modifier(id, (fiche) => { fiche.logo = logo; }));
  } else if (cible.id === 'logo-fichier') {
    try {
      const logo = { genre: 'image', src: await reduire(cible.files[0], 256) };
      racine.querySelector('#logo-fichier-erreur').textContent = '';
      if (ouverture) {
        ouverture.logo = logo;
        majApercuOuverture();
      } else apresEnregistrement(bureau.modifier(id, (fiche) => { fiche.logo = logo; }));
    } catch {
      racine.querySelector('#logo-fichier-erreur').textContent = IMAGE_ILLISIBLE;
    }
  } else if (cible.id === 'a-photo' && travail) {
    try {
      travail.photo = await reduire(cible.files[0], 720, { fond: '#ffffff' });
      racine.querySelector('#a-photo-erreur').textContent = '';
    } catch {
      racine.querySelector('#a-photo-erreur').textContent = IMAGE_ILLISIBLE;
    }
    cible.value = '';
    majApercuArticle();
  }
});

racine.addEventListener('submit', (event) => {
  event.preventDefault();
  const formulaire = event.target.id;
  if (formulaire === 'es-connexion') {
    const trouve = bureau.connecter(racine.querySelector('#c-email').value, racine.querySelector('#c-motdepasse').value);
    if (!trouve) return montrerErreurs({ 'c-email': 'Adresse ou mot de passe inconnus sur cet appareil. Vérifiez-les, ou ouvrez votre boutique.' });
    id = trouve;
    afficher({ viser: true });
  } else if (formulaire === 'es-ouverture') validerOuverture();
  else if (formulaire === 'es-article') enregistrerArticle();
  return undefined;
});

function surClic(event) {
  const cible = (selecteur) => event.target.closest(selecteur);
  const dialogue = document.querySelector('#es-dialogue');
  if (cible('[data-demo]')) {
    id = bureau.entrerEnDemo(cible('[data-demo]').dataset.demo);
    window.location.hash = '';
    afficher({ viser: true });
  } else if (cible('[data-siret-fictif]')) {
    ouverture.entreprise = entrepriseFictive();
    afficherOuverture();
    racine.querySelector('#o-entreprise').focus();
  } else if (cible('[data-changer-siret]')) {
    ouverture.entreprise = null;
    afficherOuverture();
    racine.querySelector('#o-siret').focus();
  } else if (cible('[data-retour-etape]')) {
    ouverture.etape -= 1;
    afficherOuverture();
    racine.querySelector('h1').focus();
  } else if (cible('[data-deconnexion]')) {
    bureau.deconnecter();
    id = '';
    window.location.hash = '';
    afficher({ viser: true });
    annoncer('Vous êtes déconnecté.');
  } else if (cible('[data-retirer-affiche]')) {
    const place = cible('[data-retirer-affiche]').dataset.retirerAffiche;
    apresEnregistrement(bureau.modifier(id, (fiche) => { fiche.affiches[place] = null; }));
    majAffiches();
    racine.querySelector(`[data-affiche="${place}"]`).focus();
    annoncer('Affiche retirée.');
  } else if (cible('[data-supprimer]')) demanderSuppression();
  else if (cible('[data-supprimer-sure]')) {
    const ok = bureau.supprimer(id);
    dialogue.close();
    if (!ok) return annoncer('La suppression n’a pas pu se faire. Réessayez.', { erreur: true });
    id = '';
    window.location.hash = '';
    afficher({ viser: true });
    annoncer('Votre boutique est supprimée.');
  } else if (cible('#es-publier')) demanderPublication();
  else if (cible('[data-fermer]')) dialogue.close();
  else if (cible('[data-publier]')) {
    const ok = bureau.publier(id);
    dialogue.close();
    if (!ok) return annoncer(PLUS_DE_PLACE, { erreur: true });
    afficher();
    ouvrirDialogue(`
      <h2 tabindex="-1">C’est en ligne</h2>
      <p>Les visiteurs voient votre boutique à jour. Si le site est déjà ouvert dans un autre onglet, il propose de l’actualiser.</p>
      <div class="es-actions">
        <a class="bk-bouton fonce" href="${SITE}?marque=${id}" target="_blank" rel="noopener" data-fermer>${picto('oeil')}Voir ma boutique sur le site</a>
        <button type="button" class="bk-bouton" data-fermer>Rester ici</button>
      </div>`);
  } else if (cible('[data-abandonner]')) {
    bureau.abandonner(id);
    dialogue.close();
    afficher();
    annoncer('Vos modifications sont annulées. Vous retrouvez ce que voient les visiteurs.');
  } else if (cible('#a-photo-retirer')) {
    travail.photo = '';
    majApercuArticle();
    racine.querySelector('#a-photo').focus();
  } else if (cible('[data-supprimer]')) {
    ouvrirDialogue(`
      <h2 tabindex="-1">Supprimer « ${echapper(travail.nom)} » ?</h2>
      <p>L’article quitte votre brouillon. Les visiteurs ne le verront plus après « Publier ».</p>
      <div class="es-actions">
        <button type="button" class="bk-bouton fonce" data-confirmer-suppression>${picto('corbeille')}Supprimer l’article</button>
        <button type="button" class="bk-bouton" data-fermer>Le garder</button>
      </div>`);
  } else if (cible('[data-confirmer-suppression]')) {
    const { id: idArticle, nom } = travail;
    bureau.modifier(id, (fiche) => { fiche.articles = fiche.articles.filter((a) => a.id !== idArticle); });
    dialogue.close();
    window.location.hash = 'articles';
    annoncer(`« ${nom} » est supprimé de votre brouillon.`);
  } else if (cible('[data-question]')) essayerQuestion(cible('[data-question]').dataset.question);
  else if (cible('[data-etat]')) {
    const bouton = cible('[data-etat]');
    changerEtatCommande(bouton.dataset.commande, id, bouton.dataset.etat);
    ecranCommandes(racine.querySelector('#contenu'));
    annoncer(`La demande est passée à « ${NOMS_ETAT[bouton.dataset.etat]} ».`);
  }
  return undefined;
}
racine.addEventListener('click', surClic);
document.querySelector('#es-dialogue').addEventListener('click', (event) => {
  // Un clic à côté de la fenêtre la ferme.
  const cadre = event.currentTarget.getBoundingClientRect();
  const dedans = event.clientX >= cadre.left && event.clientX <= cadre.right && event.clientY >= cadre.top && event.clientY <= cadre.bottom;
  if (event.target === event.currentTarget && !dedans) event.currentTarget.close();
  else surClic(event);
});

afficher();
