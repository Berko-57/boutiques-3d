import { BOUTIQUES, prixFormate } from './produits.js';
import { picto } from './pictos.js';
import { rythmeParole } from './sons.js';

// La discussion avec la personne qui tient une boutique.
//
// DÉMO : les réponses sont écrites à l'avance. On choisit une question proposée, ou on écrit la sienne :
// elle est rapprochée d'une réponse connue par ses mots. Pour brancher une vraie IA plus tard,
// il suffit de remplacer `repondre` (elle est déjà asynchrone) : le reste ne change pas.
//
// Son HTML est le bloc « discussion » de index.html, ses styles sont dans style.css (partie « Discussion »).
// `surVoirProduit(id)` emmène devant un article, `surCatalogue(idBoutique)` ouvre le catalogue de la boutique,
// `surParole(idBoutique, texte)` prévient que la personne de la boutique vient de dire quelque chose (sa voix, voir src/sons.js).

const simplifier = (texte) => String(texte ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Les réponses de Boutik, quand le commerçant n'a pas écrit les siennes dans son Espace boutique (`reponses` de la boutique).
export const REPONSES_BOUTIK = {
  taille: 'Ouvrez la fiche d’un article : une taille vous est conseillée d’après votre avatar. C’est une estimation, à prendre comme un repère.',
  commande: 'Avec Boutik, vous choisirez entre la livraison et le retrait en boutique. Dans cette démo, le paiement n’est pas encore ouvert.',
};

// Chaque question : son texte, les débuts de mots qui la font reconnaître, et sa réponse pour une boutique donnée.
// `si` : la question n'est proposée que si la boutique a de quoi y répondre.
const QUESTIONS = [
  {
    id: 'histoire',
    texte: 'Quelle est l’histoire de la marque ?',
    mots: ['histoire', 'marque', 'origine', 'cree', 'creation', 'nee', 'debut', 'qui etes', 'racont'],
    reponse: (b) => ({ texte: b.histoire }),
  },
  {
    id: 'articles',
    texte: 'Que trouve-t-on ici ?',
    mots: ['vend', 'article', 'produit', 'piece', 'collection', 'catalogue', 'trouve', 'montre', 'voir', 'prix', 'combien'],
    reponse: (b) => ({
      texte: `Dans la boutique, vous pouvez voir ${enumerer(b.produits.map((p) => `${p.nom} (${prixFormate(p.prix)})`))}.${
        b.reserve?.length ? ' Le reste de la collection est dans le catalogue.' : ''}`,
      produits: b.produits,
      catalogue: true,
    }),
  },
  {
    id: 'taille',
    texte: 'Comment choisir ma taille ?',
    mots: ['taille', 'mesure', 'mensuration', 'grand', 'petit', 'essay'],
    reponse: (b) => ({ texte: b.reponses?.taille || REPONSES_BOUTIK.taille }),
  },
  {
    id: 'commande',
    texte: 'Comment recevoir ma commande ?',
    mots: ['livr', 'retrait', 'retir', 'commande', 'recevoir', 'recois', 'paiement', 'payer', 'achet'],
    reponse: (b) => ({ texte: b.reponses?.commande || REPONSES_BOUTIK.commande }),
  },
  {
    id: 'horaires',
    texte: 'Quels sont vos horaires ?',
    mots: ['horaire', 'ouvert', 'ouvr', 'ferme', 'heure', 'quand'],
    si: (b) => Boolean(b.reponses?.horaires),
    reponse: (b) => ({ texte: b.reponses.horaires }),
  },
];

/** Les questions proposées pour une boutique. */
export const questionsDe = (boutique) => QUESTIONS.filter((q) => !q.si || q.si(boutique));

const enumerer = (noms) => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`);

// Trouve la question connue la plus proche de ce qui a été écrit, ou rien.
function reconnaitre(message, boutique) {
  const texte = simplifier(message);
  let meilleure = null;
  let score = 0;
  for (const question of questionsDe(boutique)) {
    const points = question.mots.filter((mot) => texte.includes(mot)).length;
    if (points > score) {
      meilleure = question;
      score = points;
    }
  }
  return meilleure;
}

/** La réponse à une question, pour une boutique. Asynchrone : une vraie IA pourra prendre sa place.
    L'Espace boutique s'en sert aussi, pour que le commerçant essaie ses réponses. */
export async function repondre(boutique, { question, message }) {
  const connue = question ?? reconnaitre(message, boutique);
  if (connue) return connue.reponse(boutique);
  if (/\b(bonjour|salut|coucou|bonsoir|hello)\b/.test(simplifier(message))) return { texte: 'Bonjour ! Que puis-je vous dire sur la boutique ?' };
  if (/\b(merci|super|parfait)\b/.test(simplifier(message))) return { texte: 'Avec plaisir. Bonne visite !' };
  return { texte: 'Je n’ai pas encore de réponse à cette question. Essayez l’une de celles proposées juste en dessous.' };
}

export function creerDiscussion({ surVoirProduit, surCatalogue, surParole }) {
  const panneau = document.querySelector('#discussion');
  const fil = panneau.querySelector('#discussion-fil');
  const questions = panneau.querySelector('#discussion-questions');
  const champ = panneau.querySelector('#discussion-champ');
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let boutique = null;
  let tour = 0; // change à chaque ouverture : une réponse en retard n'arrive pas dans une autre discussion
  let finirEcriture = null; // tant qu'une réponse s'écrit : de quoi l'afficher d'un coup

  // La réponse de la personne s'écrit lettre par lettre, au rythme de sa voix (src/sons.js). La bulle prend sa place
  // tout de suite : le texte à venir est déjà là, invisible. Un lecteur d'écran reçoit le texte entier, une seule fois.
  function ecrire(paragraphe, texte, apres) {
    finirEcriture?.();
    const entier = Object.assign(document.createElement('span'), { className: 'bk-masque', textContent: texte });
    const ecrit = document.createElement('span');
    const aVenir = document.createElement('span');
    aVenir.style.visibility = 'hidden';
    ecrit.setAttribute('aria-hidden', 'true');
    aVenir.setAttribute('aria-hidden', 'true');
    aVenir.textContent = texte;
    paragraphe.append(entier, ecrit, aVenir);
    const pas = rythmeParole(texte);
    const depart = performance.now();
    let fini = false;
    const finir = () => {
      if (fini) return;
      fini = true;
      finirEcriture = null;
      paragraphe.textContent = texte;
      apres();
    };
    const avancer = () => {
      if (fini) return;
      const lettres = Math.floor((performance.now() - depart) / pas);
      if (lettres >= texte.length) return finir();
      ecrit.textContent = texte.slice(0, lettres);
      aVenir.textContent = texte.slice(lettres);
      requestAnimationFrame(avancer);
    };
    finirEcriture = finir;
    requestAnimationFrame(avancer);
  }

  function ajouter(auteur, { texte, produits = [], catalogue = false }) {
    const bulle = document.createElement('li');
    bulle.className = `bulle ${auteur}`;
    const paragraphe = document.createElement('p');
    const parle = auteur === 'vendeur' && !reduit; // sans animation demandée : le texte est là d'un coup
    if (!parle) paragraphe.textContent = texte; // jamais de HTML venu de ce qu'on a écrit
    bulle.append(paragraphe);
    let actions = null;
    if (produits.length || catalogue) {
      actions = document.createElement('div');
      actions.hidden = parle; // les boutons arrivent quand la phrase est finie
      actions.className = 'bulle-actions';
      actions.innerHTML = produits.map((p) => `<button type="button" class="bk-lien" data-voir="${p.id}">${picto('oeil', { taille: 20 })}Voir ${p.nom}</button>`).join('')
        + (catalogue ? `<button type="button" class="bk-lien" data-catalogue>${picto('liste', { taille: 20 })}Ouvrir le catalogue de la boutique</button>` : '');
      bulle.append(actions);
    }
    fil.append(bulle);
    if (parle) {
      ecrire(paragraphe, texte, () => {
        if (actions) actions.hidden = false;
        panneau.scrollTo({ top: panneau.scrollHeight, behavior: 'smooth' });
      });
    }
    if (auteur === 'vendeur') surParole?.(boutique.id, texte);
    panneau.scrollTo({ top: panneau.scrollHeight, behavior: reduit ? 'auto' : 'smooth' });
  }

  async function demander({ question, message }) {
    const ceTour = tour;
    ajouter('client', { texte: question ? question.texte : message });
    const reponse = await repondre(boutique, { question, message });
    if (!reduit) await new Promise((r) => setTimeout(r, 450)); // le temps de lire sa propre question
    if (ceTour === tour) ajouter('vendeur', reponse);
  }

  questions.addEventListener('click', (event) => {
    const question = questionsDe(boutique).find((q) => q.id === event.target.closest('[data-question]')?.dataset.question);
    if (question) demander({ question });
  });
  panneau.querySelector('#discussion-saisie').addEventListener('submit', (event) => {
    event.preventDefault();
    const message = champ.value.trim();
    if (!message) return;
    champ.value = '';
    demander({ message });
  });
  fil.addEventListener('click', (event) => {
    const voir = event.target.closest('[data-voir]');
    if (finirEcriture && event.target.closest('.bulle.vendeur')) finirEcriture(); // toucher la bulle : tout le texte, tout de suite
    if (voir) surVoirProduit(voir.dataset.voir);
    else if (event.target.closest('[data-catalogue]')) surCatalogue(boutique.id);
  });

  return {
    panneau,
    /** Prépare la discussion avec la personne qui tient cette boutique. L'ouverture du panneau est faite par interface.js. */
    commencer(idBoutique) {
      boutique = BOUTIQUES.find((b) => b.id === idBoutique);
      tour += 1;
      finirEcriture?.();
      panneau.querySelector('#discussion-boutique').textContent = boutique.nom;
      panneau.querySelector('#discussion-nom').textContent = boutique.vendeur.nom;
      fil.replaceChildren();
      questions.innerHTML = questionsDe(boutique).map((q) => `<button type="button" class="discussion-question" data-question="${q.id}">${q.texte}</button>`).join('');
      champ.value = '';
      ajouter('vendeur', { texte: `Bonjour, bienvenue chez ${boutique.nom}. Posez-moi une question, ou choisissez-en une ci-dessous.` });
    },
  };
}
