import { icone } from './icones.js';
import { apercuAvatar, decrireAvatar, AVATAR_PAR_DEFAUT, TEINTES, TENUES, MORPHOLOGIES } from './avatar.js';

// Connexion, création de compte et réglage de l'avatar, dans une fenêtre en étapes numérotées.
//
// L'état est rangé en deux objets, transmis tels quels au monde 3D :
//   userProfile  { prenom, email, invite }
//   avatarConfig { morphologie, age, taille, poids, posture, teinte, tenue }
//
// DÉMO : il n'y a pas encore de serveur. Le profil et l'avatar restent dans le navigateur (localStorage).
// Le mot de passe n'est jamais enregistré. Pour brancher un vrai service, remplacer `stockage` ci-dessous.

const CLE = 'boutik.compte';
const stockage = {
  lire() {
    try { return JSON.parse(localStorage.getItem(CLE)) ?? null; } catch { return null; }
  },
  ecrire(donnees) {
    try { localStorage.setItem(CLE, JSON.stringify(donnees)); } catch { /* navigation privée : tant pis */ }
  },
};

const RESUME = '<div class="bk-resume-erreurs" role="alert" hidden></div>';
const ETAPES = ['Vos informations', 'Votre avatar', 'Vérifier'];
const echapper = (texte) => String(texte).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const courriel = (texte) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(texte.trim());

function champ({ id, etiquette, type = 'text', valeur = '', aide = '', unite = '', attributs = '' }) {
  const decrit = [aide && `${id}-aide`, `${id}-erreur`].filter(Boolean).join(' ');
  return `<div class="bk-champ">
    <label for="${id}">${etiquette}</label>
    ${aide ? `<p class="bk-aide" id="${id}-aide">${aide}</p>` : ''}
    <div class="${unite ? 'bk-avec-unite' : ''}">
      <input id="${id}" name="${id}" type="${type}" value="${echapper(valeur)}" aria-describedby="${decrit}" ${attributs}>
      ${unite ? `<span aria-hidden="true">${unite}</span>` : ''}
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

export function creerCompte({ surChangement }) {
  const enregistre = stockage.lire();
  const etat = {
    user: enregistre?.connecte ? enregistre.user : null,
    avatar: { ...AVATAR_PAR_DEFAUT, ...(enregistre?.avatar ?? {}) },
  };

  // Brouillon pendant la création : rien n'est enregistré avant la dernière étape.
  let brouillon = null;
  let mode = 'creation';
  let etape = 1;
  let quandFini = null;

  const dialogue = document.createElement('dialog');
  dialogue.className = 'bk bk-dialogue';
  dialogue.setAttribute('aria-labelledby', 'bk-dialogue-titre');
  document.body.append(dialogue);

  dialogue.addEventListener('cancel', () => { quandFini = null; });
  dialogue.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action === 'fermer') fermer();
    if (action === 'onglet-connexion') afficher('connexion');
    if (action === 'onglet-creation') afficher('creation', 1);
    if (action === 'retour') afficher(mode, etape - 1);
    if (action === 'invite') entrerEnInvite();
  });
  dialogue.addEventListener('submit', (e) => {
    e.preventDefault();
    valider();
  });
  dialogue.addEventListener('input', (e) => {
    if (e.target.closest('[aria-invalid="true"]')) effacerErreur(e.target.name);
    if (mode !== 'connexion' && etape === 2) lireAvatar();
  });
  dialogue.addEventListener('change', () => {
    if (mode !== 'connexion' && etape === 2) lireAvatar();
  });

  // --- Affichage ---
  function enTete(titre) {
    // Passer de « créer » à « se connecter » n'a de sens qu'au début.
    const onglets = mode === 'avatar' || (mode === 'creation' && etape > 1) ? '' : `<div class="bk-onglets" role="group" aria-label="Compte">
      <button type="button" class="bk-onglet" data-action="onglet-connexion" aria-pressed="${mode === 'connexion'}">Se connecter</button>
      <button type="button" class="bk-onglet" data-action="onglet-creation" aria-pressed="${mode === 'creation'}">Créer un compte</button>
    </div>`;
    return `<div class="bk-dialogue-haut">
      ${onglets}
      ${onglets ? '' : suivi()}
      <button type="button" class="bk-bouton bk-fermer" data-action="fermer">${icone('fermer')}<span>Fermer</span></button>
    </div>
    ${onglets ? suivi() : ''}
    <h2 class="bk-dialogue-titre" id="bk-dialogue-titre" tabindex="-1">${mode === 'creation' ? `<span class="bk-masque">Étape ${etape} sur 3 : </span>` : ''}${titre}</h2>`;
  }

  function suivi() {
    if (mode !== 'creation') return '';
    return `<ol class="bk-etapes" aria-label="Étapes">
      ${ETAPES.map((nom, i) => {
        const n = i + 1;
        const statut = n < etape ? 'fait' : n === etape ? 'actuelle' : 'a-venir';
        return `<li data-statut="${statut}" ${n === etape ? 'aria-current="step"' : ''}>
          <span class="bk-etape-numero" aria-hidden="true">${n < etape ? icone('valide', { taille: 18 }) : n}</span>
          <span>${nom}${n < etape ? '<span class="bk-masque"> (terminée)</span>' : ''}</span>
        </li>`;
      }).join('')}
    </ol>`;
  }

  function vueConnexion() {
    return `${enTete('Bon retour parmi nous')}${RESUME}
      <form class="bk-formulaire bk-colonne" novalidate>
        ${champ({ id: 'email', etiquette: 'Adresse e-mail', type: 'email', valeur: stockage.lire()?.user?.email ?? '', attributs: 'autocomplete="email" inputmode="email" required' })}
        ${champ({ id: 'motdepasse', etiquette: 'Mot de passe', type: 'password', attributs: 'autocomplete="current-password" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">${icone('connexion')}Me connecter</button>
        </div>
      </form>
      <div class="bk-invite">
        <h3>Juste pour voir ?</h3>
        <p>Entrez sans compte, avec un avatar prêt à l'emploi. Vous pourrez créer le vôtre ensuite.</p>
        <button type="button" class="bk-bouton" data-action="invite">${icone('fleche-droite')}Entrer sans compte</button>
      </div>`;
  }

  function vueInformations() {
    const b = brouillon.user;
    return `${enTete('Créez votre compte')}${RESUME}
      <form class="bk-formulaire bk-colonne" novalidate>
        ${champ({ id: 'prenom', etiquette: 'Prénom ou pseudo', valeur: b.prenom, aide: 'Il s\'affiche sur l\'accueil, rien de plus.', attributs: 'autocomplete="given-name" required' })}
        ${champ({ id: 'email', etiquette: 'Adresse e-mail', type: 'email', valeur: b.email, attributs: 'autocomplete="email" inputmode="email" required' })}
        ${champ({ id: 'motdepasse', etiquette: 'Mot de passe', type: 'password', aide: '8 caractères au minimum.', attributs: 'autocomplete="new-password" minlength="8" required' })}
        <div class="bk-actions">
          <button type="submit" class="bk-bouton principal">Continuer${icone('fleche-droite')}</button>
        </div>
      </form>`;
  }

  function vueAvatar() {
    const a = brouillon.avatar;
    return `${enTete(mode === 'avatar' ? 'Votre avatar' : 'Réglez votre avatar')}${RESUME}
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
            ${mode === 'creation' ? `<button type="button" class="bk-bouton" data-action="retour">${icone('fleche-gauche')}Retour</button>` : ''}
            <button type="submit" class="bk-bouton principal">${mode === 'avatar' ? `${icone('valide')}Enregistrer mon avatar` : `Continuer${icone('fleche-droite')}`}</button>
          </div>
        </div>
      </form>`;
  }

  function vueVerification() {
    const { user, avatar } = brouillon;
    const ligne = (terme, valeur) => `<div><dt>${terme}</dt><dd>${echapper(valeur)}</dd></div>`;
    return `${enTete('Tout est bon ?')}${RESUME}
      <form class="bk-formulaire bk-avatar-reglages" novalidate>
        <div class="bk-apercu"><div class="bk-apercu-dessin">${apercuAvatar(avatar)}</div></div>
        <div class="bk-colonne">
          <dl class="bk-recap">
            ${ligne('Prénom ou pseudo', user.prenom)}
            ${ligne('Adresse e-mail', user.email)}
            ${ligne('Morphologie', MORPHOLOGIES[avatar.morphologie].nom)}
            ${ligne('Âge', `${avatar.age} ans`)}
            ${ligne('Taille et poids', `${avatar.taille} cm, ${avatar.poids} kg`)}
            ${ligne('Déplacement', avatar.posture === 'fauteuil' ? 'En fauteuil roulant' : 'Debout')}
            ${ligne('Teinte de peau', TEINTES[avatar.teinte]?.nom ?? '')}
            ${ligne('Tenue', TENUES[avatar.tenue].nom)}
          </dl>
          <p class="bk-note">Démo : votre compte reste sur cet appareil. Le mot de passe n'est ni envoyé ni enregistré.</p>
          <div class="bk-actions">
            <button type="button" class="bk-bouton" data-action="retour">${icone('fleche-gauche')}Modifier</button>
            <button type="submit" class="bk-bouton principal">Créer mon compte et entrer${icone('fleche-droite')}</button>
          </div>
        </div>
      </form>`;
  }

  function afficher(nouveauMode, nouvelleEtape = 1) {
    mode = nouveauMode;
    etape = Math.max(1, nouvelleEtape);
    if (mode === 'connexion') dialogue.innerHTML = vueConnexion();
    else if (mode === 'avatar') dialogue.innerHTML = vueAvatar();
    else dialogue.innerHTML = [vueInformations, vueAvatar, vueVerification][etape - 1]();
    dialogue.dataset.mode = mode;
    dialogue.scrollTop = 0;
    if (brouillon) montrerApercu(brouillon.avatar);
    // On annonce la nouvelle étape en plaçant le focus sur son titre.
    requestAnimationFrame(() => dialogue.querySelector('#bk-dialogue-titre')?.focus());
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

  function valider() {
    if (mode === 'connexion') {
      const email = valeurDe('email').trim();
      const erreurs = {};
      if (!courriel(email)) erreurs.email = 'Vérifiez l\'adresse e-mail. Elle ressemble à nom@exemple.fr.';
      if (valeurDe('motdepasse').length === 0) erreurs.motdepasse = 'Indiquez votre mot de passe.';
      else if (!erreurs.email && stockage.lire()?.user?.email?.toLowerCase() !== email.toLowerCase()) {
        erreurs.email = 'Nous ne trouvons pas de compte avec cette adresse sur cet appareil. Vérifiez l\'adresse, ou créez un compte.';
      }
      if (!signaler(erreurs)) return;
      const compte = stockage.lire();
      etat.user = { ...compte.user, invite: false };
      etat.avatar = { ...AVATAR_PAR_DEFAUT, ...compte.avatar };
      sauver();
      terminer({ entrer: false });
      return;
    }

    if (mode === 'creation' && etape === 1) {
      const erreurs = {};
      const prenom = valeurDe('prenom').trim();
      const email = valeurDe('email').trim();
      if (!prenom) erreurs.prenom = 'Indiquez un prénom ou un pseudo.';
      if (!courriel(email)) erreurs.email = 'Vérifiez l\'adresse e-mail. Elle ressemble à nom@exemple.fr.';
      if (valeurDe('motdepasse').length < 8) erreurs.motdepasse = 'Choisissez un mot de passe d\'au moins 8 caractères.';
      if (!signaler(erreurs)) return;
      brouillon.user = { prenom, email, invite: false };
      afficher('creation', 2);
      return;
    }

    if (etape === 2 || mode === 'avatar') {
      if (!signaler(erreursNombres())) return;
      lireAvatar();
      if (mode === 'avatar') {
        etat.avatar = { ...brouillon.avatar };
        sauver();
        terminer({ entrer: false });
      } else {
        afficher('creation', 3);
      }
      return;
    }

    // Étape 3 : on crée le compte et on entre.
    etat.user = { ...brouillon.user };
    etat.avatar = { ...brouillon.avatar };
    sauver();
    terminer({ entrer: true });
  }

  function entrerEnInvite() {
    etat.user = { prenom: '', email: '', invite: true };
    surChangement?.(etat);
    terminer({ entrer: true });
  }

  function sauver() {
    stockage.ecrire({ connecte: true, user: etat.user, avatar: etat.avatar });
    surChangement?.(etat);
  }

  function terminer({ entrer }) {
    const suite = quandFini;
    quandFini = null;
    dialogue.close();
    suite?.({ entrer, ...instantane() });
  }

  function fermer() {
    quandFini = null;
    dialogue.close();
  }

  const instantane = () => ({ user: etat.user ? { ...etat.user } : null, avatar: { ...etat.avatar } });

  return {
    get etat() { return instantane(); },
    /** Ouvre la fenêtre. `apres({ entrer, user, avatar })` est appelé quand la personne a fini. */
    ouvrir(nouveauMode = 'creation', apres = null) {
      brouillon = {
        user: { prenom: etat.user?.prenom ?? '', email: etat.user?.email ?? '' },
        avatar: { ...etat.avatar },
      };
      quandFini = apres;
      afficher(nouveauMode, 1);
      if (!dialogue.open) dialogue.showModal();
    },
    /** Réglage rapide depuis l'écran titre (par exemple debout ou en fauteuil). */
    modifierAvatar(partiel) {
      etat.avatar = { ...etat.avatar, ...partiel };
      if (etat.user && !etat.user.invite) stockage.ecrire({ connecte: true, user: etat.user, avatar: etat.avatar });
      surChangement?.(etat);
    },
    deconnecter() {
      etat.user = null;
      const donnees = stockage.lire();
      if (donnees) stockage.ecrire({ ...donnees, connecte: false });
      surChangement?.(etat);
    },
  };
}
