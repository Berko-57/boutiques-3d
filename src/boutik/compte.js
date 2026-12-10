import { icone } from './icones.js';
import { apercuAvatar, decrireAvatar, AVATAR_PAR_DEFAUT, TEINTES, TENUES, MORPHOLOGIES } from './avatar.js';
import { creerBureau } from '../commerce.js';
import { BOUTIQUES_DE_BASE } from '../produits.js';

// Connexion, création de compte et réglage de l'avatar, dans une fenêtre.
// Une seule porte, « Mon compte » : on donne son adresse e-mail, et le site sait la suite.
// - l'adresse a un compte sur l'appareil : il demande le mot de passe (ou en laisse choisir un nouveau) ;
// - elle n'en a pas : il demande un prénom et un mot de passe, et crée le compte.
// Personne n'a donc à choisir entre « se connecter » et « créer un compte ».
// Sur la page d'arrivée, « Mon compte » commence par un choix : Particulier (ce qui précède) ou Professionnel
// (le commerçant se connecte ici à son Espace boutique, ou part ouvrir sa boutique).
// L'avatar se règle sans compte. Après la création d'un compte, on le propose, et « Plus tard » le passe.
// On reste toujours là où l'on était : la fenêtre se ferme, une phrase dit ce qui vient de se passer.
//
// Se déconnecter : l'avatar repart de zéro (les mesures sont à la personne), le panier se vide
// (évènement `boutik:deconnexion`), et le site ramène en haut de la page d'arrivée avec un message.
// Comme le panier se vide, on demande d'abord confirmation quand il contient quelque chose.
//
// L'état est rangé en deux objets, transmis tels quels au monde 3D :
//   userProfile  { prenom, email, invite }
//   avatarConfig { morphologie, age, taille, poids, posture, teinte, tenue }
// `avatarRegle` dit si la personne a donné ses mesures : sans elles, le site ne conseille pas de taille.
//
// DÉMO : il n'y a pas encore de serveur. Les comptes et les avatars restent dans le navigateur (localStorage) :
//   { connecte, user, avatar, regle, comptes: { adresse: { prenom, email, sel, empreinte, avatar, regle } } }
// Le mot de passe n'est jamais gardé en clair, seulement son empreinte (voir plus bas : ce n'est pas une protection).
// Pour brancher un vrai service, remplacer `stockage` et `empreinte` ci-dessous.

const CLE = 'boutik.compte';
const CLE_PANIER = 'boutik.panier'; // le panier de la visite (la même clé que dans src/menu.js)
// Combien d'articles la déconnexion ferait perdre.
function auPanier() {
  try { return (JSON.parse(sessionStorage.getItem(CLE_PANIER)) ?? []).length; } catch { return 0; }
}
const stockage = {
  lire() {
    try { return JSON.parse(localStorage.getItem(CLE)) ?? null; } catch { return null; }
  },
  ecrire(donnees) {
    try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch { /* navigation privée : tant pis */ }
  },
};

// Empreinte d'un mot de passe. Ce n'est PAS une protection : sans serveur, il n'y en a pas. Elle évite seulement
// de garder le mot de passe en clair et d'entrer dans le compte d'un autre par erreur pendant la démo.
// (La même que pour les commerçants, dans src/commerce.js.)
function empreinte(motDePasse, sel) {
  let h = 2166136261;
  for (const c of `${sel}:${motDePasse}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h.toString(36);
}
const auHasard = () => Math.random().toString(36).slice(2, 8);
const cle = (email) => String(email ?? '').trim().toLowerCase();

// Les comptes de l'appareil. Un compte créé avant ce registre (un seul, sans empreinte) y est repris :
// son mot de passe sera celui de sa prochaine connexion.
function comptesGardes(donnees) {
  if (donnees?.comptes) return { ...donnees.comptes };
  const ancien = donnees?.user;
  return ancien?.email ? { [cle(ancien.email)]: { prenom: ancien.prenom, email: ancien.email, avatar: donnees.avatar, regle: donnees.regle ?? true } } : {};
}

const RESUME = '<div class="bk-resume-erreurs" role="alert" hidden></div>';
const ESPACE_BOUTIQUE = `${import.meta.env.BASE_URL}espace-boutique/`;
const PAGE_COMMERCANTS = `${import.meta.env.BASE_URL}commercants/`;
const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const courriel = (texte) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(texte.trim());

// Un mot de passe a son bouton « Afficher » : on vérifie ce qu'on a tapé au lieu de le taper deux fois.
// `decritPar` : un autre texte de l'écran à lire avec le champ (l'adresse du compte, par exemple).
function champ({ id, etiquette, type = 'text', valeur = '', aide = '', unite = '', attributs = '', decritPar = '' }) {
  const decrit = [decritPar, aide && `${id}-aide`, `${id}-erreur`].filter(Boolean).join(' ');
  const secret = type === 'password';
  return `<div class="bk-champ">
    <label for="${id}">${etiquette}</label>
    ${aide ? `<p class="bk-aide" id="${id}-aide">${aide}</p>` : ''}
    <div class="${unite ? 'bk-avec-unite' : secret ? 'bk-avec-bouton' : ''}">
      <input id="${id}" name="${id}" type="${type}" value="${echapper(valeur)}" aria-describedby="${decrit}" ${attributs}>
      ${unite ? `<span aria-hidden="true">${unite}</span>` : ''}
      ${secret ? `<button type="button" class="bk-voir" data-action="voir-secret" aria-controls="${id}" aria-pressed="false" aria-label="Afficher le mot de passe">Afficher</button>` : ''}
    </div>
    <p class="bk-erreur-champ" id="${id}-erreur"></p>
  </div>`;
}

// `nuancier` : les choix sont des ronds de couleur seuls ; le nom de celui qui est choisi s'écrit à côté de la légende.
function choix({ nom, legende, aide = '', options, valeur, nuancier = false }) {
  const choisi = options.find((o) => String(o.valeur) === String(valeur));
  return `<fieldset class="bk-groupe" ${aide ? `aria-describedby="${nom}-aide"` : ''}>
    <legend>${legende}${nuancier ? `<span class="bk-choisi" data-choisi="${nom}" aria-hidden="true">${choisi?.texte ?? ''}</span>` : ''}</legend>
    ${aide ? `<p class="bk-aide" id="${nom}-aide">${aide}</p>` : ''}
    <div class="bk-choix ${nuancier ? 'bk-nuancier' : ''}">
      ${options.map((o) => `<label ${nuancier ? `title="${o.texte}"` : ''}>
        <input type="radio" name="${nom}" value="${o.valeur}" ${String(o.valeur) === String(valeur) ? 'checked' : ''}>
        ${o.pastille ? `<span class="bk-pastille" style="background:${o.pastille}" aria-hidden="true"></span>` : ''}
        ${nuancier ? `<span class="bk-masque" data-nom>${o.texte}</span>` : o.texte}
      </label>`).join('')}
    </div>
  </fieldset>`;
}

/**
 * `surChangement(etat)` : le compte ou l'avatar a changé. `annoncer(message)` : une phrase à montrer à la personne
 * (« Vous êtes connecté », « Votre avatar est enregistré »…), là où la page affiche ses messages.
 */
// `porteCommercant` : faux dans le monde (on y est visiteur) et pour un commerçant déjà connecté.
export function creerCompte({ surChangement, annoncer = () => {}, porteCommercant = true }) {
  const enregistre = stockage.lire();
  const comptes = comptesGardes(enregistre);
  const etat = {
    user: enregistre?.connecte ? enregistre.user : null,
    avatar: { ...AVATAR_PAR_DEFAUT, ...(enregistre?.avatar ?? {}) },
    avatarRegle: enregistre?.regle ?? Boolean(enregistre?.connecte),
  };

  // Brouillon pendant qu'on remplit : rien n'est enregistré avant la validation de l'écran.
  let brouillon = null;
  let mode = 'entree'; // 'entree', 'connexion', 'creation', 'oubli', 'compte', 'depart' ou 'avatar'
  let profil = 'particulier'; // au premier écran : 'particulier' (un visiteur) ou 'pro' (un commerçant)
  let bienvenue = false; // l'avatar proposé juste après la création du compte
  let quandFini = null;
  let aDire = ''; // la phrase à dire quand la fenêtre se ferme (un compte vient d'être créé)

  const dialogue = document.createElement('dialog');
  dialogue.className = 'bk bk-dialogue';
  dialogue.setAttribute('aria-labelledby', 'bk-dialogue-titre');
  document.body.append(dialogue);

  dialogue.addEventListener('cancel', () => { quandFini = null; });
  // De quelque façon qu'elle se ferme (bouton, croix, Échap), la fenêtre dit ce qui vient de se passer.
  dialogue.addEventListener('close', () => {
    if (aDire) annoncer(aDire);
    aDire = '';
  });
  dialogue.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-action]');
    const action = bouton?.dataset.action;
    if (!action) return;
    if (action === 'fermer' || action === 'rester') fermer();
    if (action === 'vers-entree') afficher('entree');
    if (action === 'profil' && bouton.dataset.profil !== profil) {
      profil = bouton.dataset.profil;
      afficher('entree');
      requestAnimationFrame(() => dialogue.querySelector('[data-profil][aria-pressed="true"]')?.focus()); // on reste sur son choix
    }
    if (action === 'vers-connexion') afficher('connexion');
    if (action === 'vers-oubli') afficher('oubli');
    if (action === 'vers-avatar') afficher('avatar');
    if (action === 'voir-secret') voirSecret(bouton);
    if (action === 'deconnexion') deconnecter();
    if (action === 'deconnexion-sure') deconnecter({ sur: true });
    if (action === 'plus-tard') terminer();
  });
  dialogue.addEventListener('submit', (e) => {
    e.preventDefault();
    valider();
  });
  dialogue.addEventListener('input', (e) => {
    if (e.target.closest('[aria-invalid="true"]')) effacerErreur(e.target.name);
    if (mode === 'avatar') lireAvatar();
  });
  dialogue.addEventListener('change', () => {
    if (mode === 'avatar') lireAvatar();
  });

  // --- Affichage ---
  function enTete(titre) {
    return `<div class="bk-dialogue-haut">
      <h2 class="bk-dialogue-titre" id="bk-dialogue-titre" tabindex="-1">${titre}</h2>
      <button type="button" class="bk-bouton bk-fermer" data-action="fermer">${icone('fermer')}<span>Fermer</span></button>
    </div>`;
  }

  // Le choix du premier écran : particulier ou professionnel. Deux boutons, celui qui est choisi est enfoncé.
  // Il n'est proposé que sur la page d'arrivée (`porteCommercant`) : dans le monde, on est visiteur.
  const choixProfil = () => {
    const bouton = (id, image, nom, detail) => `<button type="button" data-action="profil" data-profil="${id}" aria-pressed="${profil === id}">
        ${icone(image)}<span><b>${nom}</b><small>${detail}</small></span></button>`;
    return `<div class="bk-profil" role="group" aria-label="Vous êtes">
      ${bouton('particulier', 'utilisateur', 'Particulier', 'Je visite et j’achète')}
      ${bouton('pro', 'boutique', 'Professionnel', 'J’ai une boutique')}
    </div>`;
  };

  // L'adresse donnée au premier écran, rappelée aux suivants. Le champ caché la donne aussi au gestionnaire
  // de mots de passe du navigateur, qui range ainsi le mot de passe avec la bonne adresse.
  const adresse = () => `<p class="bk-adresse" id="bk-adresse"><span>${echapper(brouillon.user.email)}</span>
      <button type="button" class="bk-lien" data-action="vers-entree">Modifier<span class="bk-masque"> l'adresse e-mail</span></button></p>
    <input type="email" name="email" value="${echapper(brouillon.user.email)}" autocomplete="username" hidden>`;

  // Premier écran : l'adresse seule. La suite dépend d'elle (voir `valider`).
  function vueEntree() {
    if (porteCommercant && profil === 'pro') return vueEntreePro();
    return `${enTete('Mon compte')}${porteCommercant ? choixProfil() : ''}${RESUME}
      <p class="bk-dialogue-chapo">Entrez votre adresse e-mail pour vous connecter ou créer un compte.</p>
      <form class="bk-formulaire bk-colonne" novalidate>
        ${champ({ id: 'email', etiquette: 'Adresse e-mail', type: 'email', valeur: brouillon.user.email, attributs: 'autocomplete="username" inputmode="email" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">Continuer${icone('fleche-droite')}</button>
        </div>
        <p class="bk-note">Démo : votre compte reste sur cet appareil. Rien n'est envoyé.</p>
      </form>`;
  }

  // Le même écran pour un professionnel : il se connecte à son Espace boutique, ou part ouvrir sa boutique.
  function vueEntreePro() {
    return `${enTete('Mon compte')}${choixProfil()}${RESUME}
      <p class="bk-dialogue-chapo">Connectez-vous à votre Espace boutique : vos articles, votre aménagement, vos commandes.</p>
      <form class="bk-formulaire bk-colonne" novalidate>
        ${champ({ id: 'email', etiquette: 'Adresse e-mail de la boutique', type: 'email', attributs: 'autocomplete="username" inputmode="email" required' })}
        ${champ({ id: 'motdepasse', etiquette: 'Mot de passe', type: 'password', attributs: 'autocomplete="current-password" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">${icone('connexion')}Ouvrir mon Espace boutique</button>
        </div>
        <p class="bk-pas-encore">Pas encore de boutique ? <a class="bk-lien" href="${PAGE_COMMERCANTS}">Ouvrir ma boutique</a></p>
        <p class="bk-note">Démo : votre boutique reste sur cet appareil. Rien n'est envoyé.</p>
      </form>`;
  }

  // L'adresse a un compte : il ne manque que le mot de passe.
  function vueConnexion() {
    return `${enTete('Se connecter')}${RESUME}
      <form class="bk-formulaire bk-colonne" novalidate>
        ${adresse()}
        ${champ({ id: 'motdepasse', etiquette: 'Mot de passe', type: 'password', decritPar: 'bk-adresse', attributs: 'autocomplete="current-password" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">${icone('connexion')}Me connecter</button>
          <button type="button" class="bk-lien" data-action="vers-oubli">Mot de passe oublié ?</button>
        </div>
      </form>`;
  }

  // L'adresse n'a pas de compte : on le crée, avec un prénom et un mot de passe.
  function vueCreation() {
    return `${enTete('Créer mon compte')}${RESUME}
      <p class="bk-dialogue-chapo">Cette adresse n'a pas encore de compte. Il ne manque que deux choses.</p>
      <form class="bk-formulaire bk-colonne" novalidate>
        ${adresse()}
        ${champ({ id: 'prenom', etiquette: 'Prénom ou pseudo', valeur: brouillon.user.prenom, decritPar: 'bk-adresse', attributs: 'autocomplete="given-name" required' })}
        ${champ({ id: 'motdepasse', etiquette: 'Mot de passe', type: 'password', aide: '8 caractères au minimum.', attributs: 'autocomplete="new-password" minlength="8" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">Créer mon compte${icone('fleche-droite')}</button>
        </div>
      </form>`;
  }

  // Mot de passe oublié. Sans serveur, pas d'e-mail de confirmation : on le dit, et on laisse en choisir un nouveau.
  function vueOubli() {
    return `${enTete('Nouveau mot de passe')}${RESUME}
      <p class="bk-dialogue-chapo">Démo : sur le vrai site, vous recevriez un e-mail pour confirmer. Ici, vous choisissez directement un nouveau mot de passe, sur cet appareil.</p>
      <form class="bk-formulaire bk-colonne" novalidate>
        ${adresse()}
        ${champ({ id: 'motdepasse', etiquette: 'Nouveau mot de passe', type: 'password', aide: '8 caractères au minimum.', decritPar: 'bk-adresse', attributs: 'autocomplete="new-password" minlength="8" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">${icone('valide')}Enregistrer et me connecter</button>
          <button type="button" class="bk-lien" data-action="vers-connexion">Revenir à la connexion</button>
        </div>
      </form>`;
  }

  // Avant de se déconnecter avec un panier plein : il se viderait, alors on le dit et on laisse choisir.
  function vueDepart() {
    const n = auPanier();
    return `${enTete('Se déconnecter ?')}
      <p class="bk-dialogue-chapo">Votre panier contient ${n} ${n > 1 ? 'articles' : 'article'}. En vous déconnectant, il se vide.</p>
      <div class="bk-actions">
        <button type="button" class="bk-bouton" data-action="rester">Rester connecté</button>
        <button type="button" class="bk-bouton" data-action="deconnexion-sure">${icone('deconnexion')}Me déconnecter et vider le panier</button>
      </div>`;
  }

  // Mon compte, quand on est connecté : qui je suis, mon avatar, me déconnecter.
  function vueCompte() {
    return `${enTete(`Bonjour ${echapper(etat.user?.prenom ?? '')}`)}
      <dl class="bk-recap">
        <div><dt>Adresse e-mail</dt><dd>${echapper(etat.user?.email ?? '')}</dd></div>
        <div><dt>Avatar</dt><dd>${etat.avatarRegle ? decrireAvatar(etat.avatar) : 'Pas encore réglé : sans vos mesures, le site ne conseille pas de taille.'}</dd></div>
      </dl>
      <div class="bk-actions">
        <button type="button" class="bk-bouton" data-action="vers-avatar">${icone('crayon')}Régler mon avatar</button>
        <button type="button" class="bk-bouton" data-action="deconnexion">${icone('deconnexion')}Se déconnecter</button>
      </div>
      <p class="bk-note">Démo : votre compte reste sur cet appareil.</p>`;
  }

  function vueAvatar() {
    const a = brouillon.avatar;
    const titre = bienvenue ? `Bienvenue ${echapper(etat.user?.prenom ?? '')}. Réglez votre avatar` : 'Votre avatar';
    return `${enTete(titre)}${RESUME}
      ${bienvenue ? '<p class="bk-dialogue-chapo">Avec vos mesures, chaque article vous conseille une taille. Vous pouvez aussi le faire plus tard.</p>' : ''}
      <form class="bk-formulaire bk-avatar-reglages" novalidate>
        <div class="bk-apercu" aria-live="polite">
          <div class="bk-apercu-dessin">${apercuAvatar(a)}</div>
          <p class="bk-apercu-legende">${decrireAvatar(a)}</p>
        </div>
        <div class="bk-colonne">
          ${choix({
            nom: 'morphologie', legende: 'Morphologie', aide: 'Elle choisit la silhouette de votre personnage.',
            valeur: a.morphologie, options: Object.entries(MORPHOLOGIES).map(([valeur, m]) => ({ valeur, texte: m.nom })),
          })}
          <div class="bk-trois">
            ${champ({ id: 'age', etiquette: 'Âge', type: 'number', valeur: a.age, unite: 'ans', attributs: 'inputmode="numeric" min="13" max="110" required' })}
            ${champ({ id: 'taille', etiquette: 'Taille', type: 'number', valeur: a.taille, unite: 'cm', attributs: 'inputmode="numeric" min="100" max="230" required' })}
            ${champ({ id: 'poids', etiquette: 'Poids', type: 'number', valeur: a.poids, unite: 'kg', attributs: 'inputmode="numeric" min="25" max="250" required' })}
          </div>
          ${choix({
            nom: 'posture', legende: 'Comment vous déplacez-vous ?', aide: 'Debout ou en fauteuil, vous gardez les mêmes vêtements et le même style.',
            valeur: a.posture, options: [{ valeur: 'debout', texte: 'Debout' }, { valeur: 'fauteuil', texte: 'En fauteuil roulant' }],
          })}
          ${choix({
            nom: 'teinte', legende: 'Teinte de peau', valeur: a.teinte, nuancier: true,
            options: TEINTES.map((t, i) => ({ valeur: i, texte: t.nom, pastille: t.couleur })),
          })}
          ${choix({
            nom: 'tenue', legende: 'Couleurs de la tenue', valeur: a.tenue, nuancier: true,
            // La pastille montre le haut et le bas, côte à côte.
            options: Object.entries(TENUES).map(([valeur, t]) => ({ valeur, texte: t.nom, pastille: `linear-gradient(90deg, ${t.haut} 50%, ${t.bas} 50%)` })),
          })}
          <div class="bk-actions">
            <button type="submit" class="bk-bouton principal">${icone('valide')}Enregistrer mon avatar</button>
            ${bienvenue ? '<button type="button" class="bk-bouton" data-action="plus-tard">Plus tard</button>' : ''}
          </div>
        </div>
      </form>`;
  }

  function afficher(nouveauMode, { accueil = false } = {}) {
    mode = nouveauMode;
    bienvenue = accueil;
    dialogue.innerHTML = { entree: vueEntree, connexion: vueConnexion, creation: vueCreation, oubli: vueOubli, compte: vueCompte, depart: vueDepart, avatar: vueAvatar }[mode]();
    dialogue.dataset.mode = mode;
    dialogue.scrollTop = 0;
    if (mode === 'avatar') montrerApercu(brouillon.avatar);
    // On annonce le nouvel écran en plaçant le focus sur son titre. Aux écrans qui suivent l'adresse, la personne
    // est en train d'écrire : le focus va droit au champ à remplir, qui se lit avec l'adresse du compte.
    const suite = ['connexion', 'creation', 'oubli'].includes(mode);
    requestAnimationFrame(() => dialogue.querySelector(suite ? '.bk-champ input' : '#bk-dialogue-titre')?.focus());
  }

  // « Afficher » montre le mot de passe en clair, « Masquer » le recache.
  function voirSecret(bouton) {
    const entree = dialogue.querySelector(`#${bouton.getAttribute('aria-controls')}`);
    if (!entree) return;
    const clair = entree.type === 'password';
    entree.type = clair ? 'text' : 'password';
    bouton.textContent = clair ? 'Masquer' : 'Afficher';
    bouton.setAttribute('aria-pressed', String(clair));
    bouton.setAttribute('aria-label', clair ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  }

  // L'aperçu de l'avatar. Par défaut, un dessin schématique. On annonce aussi le cadre et l'avatar par l'évènement
  // `boutik:apercu-avatar` : le monde 3D y met le vrai personnage de la rue quand il le peut (voir src/avatar-3d.js),
  // et marque alors le cadre `data-vivant` pour qu'on ne le redessine plus par-dessus.
  function montrerApercu(a) {
    const cadre = dialogue.querySelector('.bk-apercu-dessin');
    if (!cadre) return;
    if (!cadre.dataset.vivant) cadre.innerHTML = apercuAvatar(a);
    window.dispatchEvent(new CustomEvent('boutik:apercu-avatar', { detail: { cadre, avatar: { ...a } } }));
  }

  // --- Lecture et vérification des champs ---
  const valeurDe = (nom) => dialogue.querySelector(`[name="${nom}"]`)?.value ?? '';
  const choixDe = (nom) => dialogue.querySelector(`[name="${nom}"]:checked`)?.value;

  function lireAvatar() {
    const a = brouillon.avatar;
    a.morphologie = choixDe('morphologie') ?? a.morphologie;
    a.posture = choixDe('posture') ?? a.posture;
    a.teinte = Number(choixDe('teinte') ?? a.teinte);
    a.tenue = choixDe('tenue') ?? a.tenue;
    for (const nom of ['age', 'taille', 'poids']) {
      const n = Number(valeurDe(nom));
      a[nom] = Number.isFinite(n) && valeurDe(nom) !== '' ? n : a[nom];
    }
    montrerApercu(a);
    for (const nom of ['teinte', 'tenue']) {
      const choisi = dialogue.querySelector(`[data-choisi="${nom}"]`);
      if (choisi) choisi.textContent = dialogue.querySelector(`[name="${nom}"]:checked ~ [data-nom]`)?.textContent ?? '';
    }
    const legende = dialogue.querySelector('.bk-apercu-legende');
    if (legende) legende.textContent = decrireAvatar(a);
  }

  function signaler(erreurs) {
    for (const [nom, message] of Object.entries(erreurs)) {
      const entree = dialogue.querySelector(`[name="${nom}"]`);
      entree?.setAttribute('aria-invalid', 'true');
      const zone = dialogue.querySelector(`#${nom}-erreur`);
      if (zone) zone.innerHTML = `${icone('alerte', { taille: 20 })}<span>${message}</span>`;
    }
    const resume = dialogue.querySelector('.bk-resume-erreurs');
    const nombre = Object.keys(erreurs).length;
    if (resume) {
      resume.hidden = nombre === 0;
      resume.innerHTML = nombre === 0 ? '' : `${icone('alerte')}<p>${nombre === 1 ? 'Un champ est à corriger.' : `${nombre} champs sont à corriger.`} Le détail est indiqué sous chaque champ.</p>`;
    }
    if (nombre > 0) dialogue.querySelector('[aria-invalid="true"]')?.focus();
    return nombre === 0;
  }

  function effacerErreur(nom) {
    dialogue.querySelector(`[name="${nom}"]`)?.removeAttribute('aria-invalid');
    const zone = dialogue.querySelector(`#${nom}-erreur`);
    if (zone) zone.innerHTML = '';
    // Plus rien à corriger : le résumé du haut s'en va aussi.
    const resume = dialogue.querySelector('.bk-resume-erreurs');
    if (resume && !dialogue.querySelector('[aria-invalid="true"]')) resume.hidden = true;
  }

  function erreursNombres() {
    const erreurs = {};
    const borne = (nom, min, max, message) => {
      const brut = valeurDe(nom).trim();
      const n = Number(brut);
      if (brut === '' || !Number.isFinite(n) || n < min || n > max) erreurs[nom] = message;
    };
    borne('age', 13, 110, 'Indiquez un âge entre 13 et 110 ans, en chiffres.');
    borne('taille', 100, 230, 'Indiquez une taille entre 100 et 230 cm. Pour 1,68 m, écrivez 168.');
    borne('poids', 25, 250, 'Indiquez un poids entre 25 et 250 kg, en chiffres.');
    return erreurs;
  }

  // Ouvre la session d'un compte de l'appareil : on retrouve son avatar.
  function ouvrirSession(compte) {
    etat.user = { prenom: compte.prenom, email: compte.email, invite: false };
    etat.avatar = { ...AVATAR_PAR_DEFAUT, ...(compte.avatar ?? {}) };
    etat.avatarRegle = Boolean(compte.regle);
    sauver();
    annoncer(`Bonjour ${compte.prenom}. Vous êtes connecté.`);
  }

  function valider() {
    const ADRESSE = 'Vérifiez l\'adresse e-mail. Elle ressemble à nom@exemple.fr.';
    if (mode === 'entree' && porteCommercant && profil === 'pro') {
      // Un professionnel : son compte est celui de l'Espace boutique (src/commerce.js). Connecté, il y est conduit.
      const email = valeurDe('email').trim();
      const erreurs = {};
      if (!courriel(email)) erreurs.email = ADRESSE;
      if (valeurDe('motdepasse').length === 0) erreurs.motdepasse = 'Indiquez votre mot de passe.';
      if (!signaler(erreurs)) return;
      const bureau = creerBureau(BOUTIQUES_DE_BASE);
      if (!bureau.connecter(email, valeurDe('motdepasse'))) {
        signaler({ email: 'Adresse ou mot de passe inconnus sur cet appareil. Vérifiez-les, ou ouvrez votre boutique.' });
        return;
      }
      window.location.href = ESPACE_BOUTIQUE;
      return;
    }
    if (mode === 'entree') {
      const email = valeurDe('email').trim();
      if (!signaler(courriel(email) ? {} : { email: ADRESSE })) return;
      const connu = comptes[cle(email)];
      brouillon.user.email = connu?.email ?? email; // l'adresse telle que le compte l'a gardée
      afficher(connu ? 'connexion' : 'creation');
      return;
    }

    // Les écrans suivants connaissent déjà l'adresse : elle a été vérifiée au premier.
    const email = brouillon.user.email;
    const motDePasse = valeurDe('motdepasse');
    const compte = comptes[cle(email)];

    if (mode === 'connexion') {
      const erreurs = {};
      if (motDePasse.length === 0) erreurs.motdepasse = 'Indiquez votre mot de passe.';
      else if (compte.empreinte && compte.empreinte !== empreinte(motDePasse, compte.sel)) {
        erreurs.motdepasse = 'Ce mot de passe ne correspond pas à ce compte. Réessayez, ou choisissez « Mot de passe oublié ».';
      }
      if (!signaler(erreurs)) return;
      // Un compte d'avant le registre n'a pas d'empreinte : ce mot de passe devient le sien.
      if (!compte.empreinte) { compte.sel = auHasard(); compte.empreinte = empreinte(motDePasse, compte.sel); }
      ouvrirSession(compte);
      terminer();
      return;
    }

    if (mode === 'oubli') {
      if (!signaler(motDePasse.length < 8 ? { motdepasse: 'Choisissez un mot de passe d\'au moins 8 caractères.' } : {})) return;
      compte.sel = auHasard();
      compte.empreinte = empreinte(motDePasse, compte.sel);
      ouvrirSession(compte);
      terminer();
      return;
    }

    if (mode === 'creation') {
      const erreurs = {};
      const prenom = valeurDe('prenom').trim();
      if (!prenom) erreurs.prenom = 'Indiquez un prénom ou un pseudo.';
      if (motDePasse.length < 8) erreurs.motdepasse = 'Choisissez un mot de passe d\'au moins 8 caractères.';
      if (!signaler(erreurs)) return;
      // Le compte existe dès maintenant, avec l'avatar du moment. On propose ensuite de le régler.
      const sel = auHasard();
      comptes[cle(email)] = { prenom, email, sel, empreinte: empreinte(motDePasse, sel) };
      etat.user = { prenom, email, invite: false };
      sauver();
      aDire = `Bienvenue ${prenom}. Votre compte est créé.`;
      brouillon.avatar = { ...etat.avatar };
      afficher('avatar', { accueil: true });
      return;
    }

    // L'avatar
    if (!signaler(erreursNombres())) return;
    lireAvatar();
    etat.avatar = { ...brouillon.avatar };
    etat.avatarRegle = true;
    sauver();
    if (bienvenue) aDire = `Bienvenue ${etat.user?.prenom ?? ''}. Votre compte et votre avatar sont enregistrés.`;
    else annoncer('Votre avatar est enregistré.');
    terminer();
  }

  // Sans compte, l'avatar est gardé quand même. Connecté, il est aussi rangé dans le compte, pour le retrouver.
  function sauver() {
    const connecte = Boolean(etat.user && !etat.user.invite);
    if (connecte) Object.assign(comptes[cle(etat.user.email)] ??= { prenom: etat.user.prenom, email: etat.user.email }, { avatar: etat.avatar, regle: etat.avatarRegle });
    stockage.ecrire({ connecte, user: connecte ? etat.user : null, avatar: etat.avatar, regle: etat.avatarRegle, comptes });
    surChangement?.(etat);
  }

  // Se déconnecter : l'avatar reste rangé dans le compte ; celui du visiteur repart de zéro.
  // L'évènement `boutik:deconnexion` prévient le reste du site (panier vidé, retour à la page d'arrivée).
  // `sur` : la personne a déjà confirmé. Sinon, avec un panier plein, on lui pose d'abord la question.
  function deconnecter({ sur = false } = {}) {
    if (!etat.user || etat.user.invite) return;
    if (!sur && auPanier() > 0) {
      brouillon ??= { user: { prenom: etat.user.prenom, email: etat.user.email }, avatar: { ...etat.avatar } };
      afficher('depart');
      if (!dialogue.open) dialogue.showModal();
      return;
    }
    if (dialogue.open) fermer();
    const prenom = etat.user.prenom;
    sauver();
    etat.user = null;
    etat.avatar = { ...AVATAR_PAR_DEFAUT };
    etat.avatarRegle = false;
    sauver();
    window.dispatchEvent(new CustomEvent('boutik:deconnexion', { detail: { prenom } }));
  }

  function terminer() {
    const suite = quandFini;
    quandFini = null;
    dialogue.close();
    suite?.(instantane());
  }

  function fermer() {
    quandFini = null;
    dialogue.close();
  }

  const instantane = () => ({ user: etat.user ? { ...etat.user } : null, avatar: { ...etat.avatar }, avatarRegle: etat.avatarRegle });

  return {
    get etat() { return instantane(); },
    /** Relit ce qui est enregistré : l'autre fenêtre de compte (page d'arrivée ou rue) a pu le changer entre-temps. */
    relire() {
      const garde = stockage.lire();
      for (const adresse of Object.keys(comptes)) delete comptes[adresse];
      Object.assign(comptes, comptesGardes(garde));
      etat.user = garde?.connecte ? garde.user : null;
      etat.avatar = { ...AVATAR_PAR_DEFAUT, ...(garde?.avatar ?? {}) };
      etat.avatarRegle = garde?.regle ?? Boolean(garde?.connecte);
    },
    /**
     * Ouvre la fenêtre sur 'compte' ou 'avatar'. `apres({ user, avatar, avatarRegle })` est appelé quand la personne a fini.
     * 'compte' (comme les anciens 'connexion' et 'creation') : le panneau du compte si on est connecté, sinon l'adresse à donner.
     */
    ouvrir(nouveauMode = 'compte', apres = null) {
      brouillon = {
        user: { prenom: etat.user?.prenom ?? '', email: etat.user?.email ?? '' },
        avatar: { ...etat.avatar },
      };
      quandFini = apres;
      profil = 'particulier';
      const connecte = Boolean(etat.user && !etat.user.invite);
      afficher(nouveauMode === 'avatar' ? 'avatar' : connecte ? 'compte' : 'entree');
      if (!dialogue.open) dialogue.showModal();
    },
    /** Réglage rapide depuis l'écran titre (par exemple debout ou en fauteuil). */
    modifierAvatar(partiel) {
      etat.avatar = { ...etat.avatar, ...partiel };
      sauver();
    },
    /** Déconnecte. Avec un panier plein, la fenêtre demande d'abord confirmation. */
    deconnecter: () => deconnecter(),
  };
}
